const studentRepository = require("../repositories/studentRepository");
const driveRepository = require("../repositories/driveRepository");
const companyRepository = require("../repositories/companyRepository");
const eligibilityRepository = require("../repositories/eligibilityRepository");
const driveExpirationService = require("./driveExpirationService");
const { httpError } = require("../utils/httpError");

// Validates 10th (SSLC) and 12th/Diploma (PUC) thresholds from explicit fields and free-text 'other' rules
function checkPercentageEligibility(student, criteria) {
    if (!criteria) return true;

    const studentSslc = Number(student.sslc_percentage ?? student.sslcPercentage ?? 0);
    const studentPuc = Number(student.puc_percentage ?? student.pucPercentage ?? 0);

    if (typeof criteria === "object") {
        if (criteria.min_sslc !== undefined && criteria.min_sslc !== null && criteria.min_sslc !== "") {
            if (studentSslc < Number(criteria.min_sslc)) return false;
        }
        if (criteria.min_puc !== undefined && criteria.min_puc !== null && criteria.min_puc !== "") {
            if (studentPuc < Number(criteria.min_puc)) return false;
        }
    }

    const otherText = typeof criteria === "string" ? criteria : criteria.other;
    if (otherText && typeof otherText === "string") {
        const jointMatch = otherText.match(/10th\/12th\s*>=\s*(\d+(?:\.\d+)?)\s*%/i);
        if (jointMatch) {
            const required = parseFloat(jointMatch[1]);
            if (studentSslc < required || studentPuc < required) return false;
        }

        const tenthMatch = otherText.match(/10th\s*>=\s*(\d+(?:\.\d+)?)\s*%/i);
        if (tenthMatch && studentSslc < parseFloat(tenthMatch[1])) return false;

        const twelfthMatch = otherText.match(/12th(?:\/Diploma)?\s*>=\s*(\d+(?:\.\d+)?)\s*%/i);
        if (twelfthMatch && studentPuc < parseFloat(twelfthMatch[1])) return false;
    }

    return true;
}

// Core PMS academic eligibility check: exact semester, allowed branch, minimum CGPA, max active backlogs, and SSLC/PUC %
function matchesDriveCriteria(student, criteria) {
    const semesterMatch = Number(student.sem) === Number(criteria.sem);
    const allowedBranches = String(criteria.allowed_branch || "")
        .split(",")
        .map((b) => b.trim().toLowerCase());
    const branchMatch = allowedBranches.includes(String(student.branch || "").trim().toLowerCase());
    const cgpaMatch = Number(student.cgpa) >= Number(criteria.min_cgpa);
    const backlogMatch = Number(student.active_backlog) <= Number(criteria.max_backlog);

    return semesterMatch && branchMatch && cgpaMatch && backlogMatch && checkPercentageEligibility(student, criteria);
}

function isDriveClosed(drive) {
    return drive.status === "Closed" || driveExpirationService.isDeadlineReached(drive.application_deadline || drive.deadline);
}

const eligibilityService = {
    checkPercentageEligibility,

    async getEligibleDrivesForStudent(usn) {
        const student = await studentRepository.findByUsn(usn);
        if (!student) {
            throw httpError(404, "Student not found", { searched_usn: usn });
        }

        const [criteriaList, drives, companies] = await Promise.all([
            eligibilityRepository.getAll(),
            driveRepository.getAll(),
            companyRepository.getAll()
        ]);

        const driveMap = new Map(drives.map((d) => [d.drive_id, d]));
        const companyMap = new Map(companies.map((c) => [c.company_id, c]));

        const eligibleDrives = criteriaList
            .filter((criteria) => matchesDriveCriteria(student, criteria))
            .map((criteria) => {
                const drive = driveMap.get(criteria.drive_id);
                if (!drive || isDriveClosed(drive)) return null;

                const company = companyMap.get(drive.company_id);

                return {
                    drive_id: drive.drive_id,
                    drive_name: drive.name,
                    company_id: drive.company_id,
                    company_name: company ? company.name : "Unknown Company",
                    role: drive.role_for,
                    package_lpa: drive.sal_lpa,
                    internship: drive.is_internship,
                    min_sslc: criteria.min_sslc ?? 0,
                    min_puc: criteria.min_puc ?? 0,
                    eligibility: {
                        semester: true,
                        branch: true,
                        cgpa: true,
                        backlogs: true,
                        sslc_percentage: true,
                        puc_percentage: true
                    },
                    additional_criteria: criteria.other || `Min SSLC: ${criteria.min_sslc ?? 0}%, Min PUC: ${criteria.min_puc ?? 0}%`,
                    requires_additional_verification: false
                };
            })
            .filter(Boolean);

        return {
            student: {
                usn: student.usn,
                name: `${student.fname || ""} ${student.lname || ""}`.trim(),
                branch: student.branch,
                cgpa: student.cgpa,
                semester: student.sem,
                active_backlogs: student.active_backlog,
                sslc_percentage: student.sslc_percentage,
                puc_percentage: student.puc_percentage,
                dob: student.dob || null
            },
            total_core_eligible_drives: eligibleDrives.length,
            drives: eligibleDrives
        };
    },

    async isStudentEligibleForDrive(student, driveId) {
        const [criteria, drive] = await Promise.all([
            eligibilityRepository.findByDriveId(driveId),
            driveRepository.findById(driveId)
        ]);
        if (!criteria || !drive || isDriveClosed(drive)) return false;

        return matchesDriveCriteria(student, criteria);
    }
};

module.exports = eligibilityService;
