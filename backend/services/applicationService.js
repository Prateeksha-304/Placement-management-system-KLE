const applicationRepository = require("../repositories/applicationRepository");
const studentRepository = require("../repositories/studentRepository");
const driveRepository = require("../repositories/driveRepository");
const companyRepository = require("../repositories/companyRepository");
const notificationRepository = require("../repositories/notificationRepository");
const placementHistoryRepository = require("../repositories/placementHistoryRepository");
const eligibilityService = require("./eligibilityService");
const driveExpirationService = require("./driveExpirationService");
const activityLogService = require("./activityLogService");
const { APPLICATION_STATUS } = require("../utils/statusConstants");
const { nextSequentialId } = require("../utils/idGenerator");
const { httpError } = require("../utils/httpError");

function formatStudentName(student, fallback) {
    return student ? [student.fname, student.mname, student.lname].filter(Boolean).join(" ") : fallback;
}

function deriveAcademicYear(student) {
    if (student.academic_year) return student.academic_year;
    const now = new Date();
    const startYear = now.getMonth() >= 5 ? now.getFullYear() : now.getFullYear() - 1;
    return `${startYear}-${startYear + 1}`;
}

function parsePackageLpa(rawValue) {
    if (rawValue === undefined || rawValue === null || rawValue === "") return null;
    const num = Number(rawValue);
    return !isNaN(num) ? Number(num.toFixed(2)) : null;
}

function formatEnrichedApplication(app, student, drive, company) {
    return {
        app_id: app.app_id,
        date: app.date,
        status: app.status,
        elg_status: app.elg_status || "Eligible",
        status_changed_by: app.status_changed_by || null,
        status_date: app.status_date || app.date,

        usn: app.usn,
        student_name: formatStudentName(student, app.usn),
        roll_no: student?.roll_no || "—",
        branch: student?.branch || "—",
        semester: student?.sem ?? "—",
        cgpa: student?.cgpa ?? "—",
        active_backlog: student?.active_backlog ?? 0,
        email: student?.email || "—",
        phone: student?.phone || "—",
        dob: student?.dob || null,
        sslc_percentage: student?.sslc_percentage ?? null,
        puc_percentage: student?.puc_percentage ?? null,
        resume: app.resume || student?.resume || null,
        application_resume: app.resume || null,
        student_resume: student?.resume || null,

        drive_id: app.drive_id,
        drive_name: drive?.name || app.drive_id,
        company_id: drive?.company_id || "",
        company_name: company?.name || "Unknown Company",
        role: drive?.role_for || "",
        sal_lpa: drive?.sal_lpa || 0,
        is_internship: Boolean(drive?.is_internship)
    };
}

async function notifyStudent(appId, usn, title, message) {
    const allNotifications = await notificationRepository.getAll();
    const newNotifId = nextSequentialId(allNotifications, "n_id", "NOTIF", 4);

    await notificationRepository.create({
        n_id: newNotifId,
        aid: appId,
        usn,
        title,
        message,
        read_status: "Unread",
        sent_at: new Date().toISOString()
    });
}

const applicationService = {
    async apply(studentUsn, driveId, customResume = null) {
        const [student, drive] = await Promise.all([
            studentRepository.findByUsn(studentUsn),
            driveRepository.findById(driveId)
        ]);

        if (!student) throw httpError(404, "Student record not found.");
        if (!drive) throw httpError(404, "Placement drive not found.");

        const isClosed = drive.status === "Closed" || driveExpirationService.isDeadlineReached(drive.application_deadline || drive.deadline);
        if (isClosed) {
            if (drive.status !== "Closed") {
                await driveRepository.update(driveId, { status: "Closed" }).catch(() => {});
            }
            throw httpError(400, "Registration for this placement drive is closed. Applications are no longer accepted.");
        }

        const existingApp = await applicationRepository.findByUsnAndDrive(studentUsn, driveId);
        if (existingApp) {
            throw httpError(409, `You have already applied for ${drive.name || "this drive"}.`);
        }

        const isEligible = await eligibilityService.isStudentEligibleForDrive(student, driveId);
        if (!isEligible) {
            throw httpError(400, "You do not meet the eligibility criteria for this placement drive.");
        }

        // Placed students may only apply to new drives offering at least a 40% package increase over their highest selected offer
        const isStudentPlaced = student.status === "Placed";
        const myApps = await applicationRepository.findByUsn(studentUsn);
        const selectedApps = myApps.filter((a) => a.status === APPLICATION_STATUS.SELECTED);

        if (isStudentPlaced || selectedApps.length > 0) {
            const allDrives = await driveRepository.getAll();
            const driveMap = new Map(allDrives.map((d) => [d.drive_id, d]));

            const selectedPackages = selectedApps
                .map((a) => Number(driveMap.get(a.drive_id)?.sal_lpa || 0))
                .filter((p) => p > 0);

            if (selectedPackages.length === 0) {
                throw httpError(
                    400,
                    "Your student record is marked as 'Placed', but your current placement package could not be verified reliably. Please contact the Placement Cell before applying."
                );
            }

            const currentPlacedPackage = Math.max(...selectedPackages);
            const currentDrivePackage = Number(drive.sal_lpa || 0);
            const minRequiredPackage = Math.round(currentPlacedPackage * 1.40 * 100) / 100;

            if (currentDrivePackage < minRequiredPackage) {
                throw httpError(
                    400,
                    `As an already-placed student (${currentPlacedPackage} LPA), any new application must offer at least a 40% package increase (>= ${minRequiredPackage.toFixed(2)} LPA). This drive offers ${currentDrivePackage.toFixed(2)} LPA.`
                );
            }
        }

        const allApplications = await applicationRepository.getAll();
        const newAppId = nextSequentialId(allApplications, "app_id", "APP", 4);
        const today = new Date().toISOString().split("T")[0];

        const createdApplication = await applicationRepository.create({
            app_id: newAppId,
            usn: studentUsn,
            drive_id: driveId,
            date: today,
            status: APPLICATION_STATUS.APPLIED,
            elg_status: "Eligible",
            status_changed_by: "Student",
            status_date: today,
            resume: (customResume && typeof customResume === "string" && customResume.trim())
                ? customResume.trim()
                : (student.resume || null)
        });

        try {
            const company = await companyRepository.findById(drive.company_id);
            await notifyStudent(
                newAppId,
                studentUsn,
                `Application Submitted - ${company?.name || drive.name}`,
                `Your application for ${drive.role_for || drive.name} at ${company?.name || "the company"} has been submitted successfully.`
            );
        } catch (notifErr) {
            console.warn("Failed to generate initial application notification:", notifErr.message);
        }

        return createdApplication;
    },

    async getMyApplications(studentUsn) {
        const [myApps, drives, companies] = await Promise.all([
            applicationRepository.findByUsn(studentUsn),
            driveRepository.getAll(),
            companyRepository.getAll()
        ]);

        const driveMap = new Map(drives.map((d) => [d.drive_id, d]));
        const companyMap = new Map(companies.map((c) => [c.company_id, c]));

        return myApps.map((app) => {
            const drive = driveMap.get(app.drive_id);
            const company = drive ? companyMap.get(drive.company_id) : null;

            return {
                ...app,
                drive_name: drive?.name || app.drive_id,
                company_id: drive?.company_id || "",
                company_name: company?.name || "Unknown Company",
                role: drive?.role_for || "",
                sal_lpa: drive?.sal_lpa || 0,
                is_internship: drive?.is_internship || false
            };
        });
    },

    async getAllApplications(filters = {}) {
        const [applications, students, drives, companies] = await Promise.all([
            applicationRepository.getAll(filters),
            studentRepository.getAll(),
            driveRepository.getAll(),
            companyRepository.getAll()
        ]);

        const studentMap = new Map(students.map((s) => [s.usn, s]));
        const driveMap = new Map(drives.map((d) => [d.drive_id, d]));
        const companyMap = new Map(companies.map((c) => [c.company_id, c]));

        return applications.map((app) => {
            const student = studentMap.get(app.usn);
            const drive = driveMap.get(app.drive_id);
            const company = drive ? companyMap.get(drive.company_id) : null;
            return formatEnrichedApplication(app, student, drive, company);
        });
    },

    async getApplicationById(appId) {
        const app = await applicationRepository.findById(appId);
        if (!app) throw httpError(404, "Application not found.");

        const [student, drive] = await Promise.all([
            studentRepository.findByUsn(app.usn),
            driveRepository.findById(app.drive_id)
        ]);
        const company = drive ? await companyRepository.findById(drive.company_id) : null;

        return formatEnrichedApplication(app, student, drive, company);
    },

    // Updates application status and atomically cascades placement_history & student status with rollback on failure
    async updateStatus(appId, newStatus, changedBy = "Placement Officer") {
        const allowedStatuses = [
            APPLICATION_STATUS.APPLIED,
            APPLICATION_STATUS.SELECTED,
            APPLICATION_STATUS.REJECTED
        ];
        if (!allowedStatuses.includes(newStatus)) {
            throw httpError(400, `Invalid status '${newStatus}'. Must be one of: ${allowedStatuses.join(", ")}`);
        }

        const app = await applicationRepository.findById(appId);
        if (!app) throw httpError(404, "Application not found.");

        if (app.status === newStatus) {
            return this.getApplicationById(appId);
        }

        const previousStatus = app.status;
        const today = new Date().toISOString().split("T")[0];

        const [drive, student] = await Promise.all([
            driveRepository.findById(app.drive_id),
            studentRepository.findByUsn(app.usn)
        ]);

        if (!drive) throw httpError(404, "Associated placement drive not found.");
        if (!student) throw httpError(404, "Associated student record not found.");

        const company = await companyRepository.findById(drive.company_id);

        await applicationRepository.updateStatus(appId, newStatus, changedBy, today);

        let createdPlacId = null;

        try {
            if (newStatus === APPLICATION_STATUS.SELECTED) {
                // Always pull package_lpa from placement_drives in Supabase rather than trusting client payloads
                const packageLpa = parsePackageLpa(drive.sal_lpa);
                const existingHistory = await placementHistoryRepository.findByUsnAndCompany(app.usn, drive.company_id);

                if (existingHistory) {
                    // Upsert existing history record rather than inserting a duplicate row
                    await placementHistoryRepository.update(existingHistory.plac_id, {
                        roles: drive.role_for || drive.name || existingHistory.roles,
                        package_lpa: packageLpa
                    });
                } else {
                    const newPlacId = await placementHistoryRepository.getNextPlacId();
                    await placementHistoryRepository.create({
                        plac_id: newPlacId,
                        usn: app.usn,
                        company_id: drive.company_id,
                        academic_year: deriveAcademicYear(student),
                        roles: drive.role_for || drive.name,
                        package_lpa: packageLpa
                    });
                    createdPlacId = newPlacId;
                }

                await studentRepository.updateStatus(app.usn, "Placed");
            } else if (previousStatus === APPLICATION_STATUS.SELECTED && newStatus !== APPLICATION_STATUS.SELECTED) {
                // Revoking a Selected status deletes the corresponding history entry and reverts student to Not_Placed if no other offers remain
                await placementHistoryRepository.deleteByUsnAndCompany(app.usn, drive.company_id);

                const allMyApps = await applicationRepository.findByUsn(app.usn);
                const hasOtherSelected = allMyApps.some(
                    (a) => a.app_id !== appId && a.status === APPLICATION_STATUS.SELECTED
                );
                if (!hasOtherSelected) {
                    await studentRepository.updateStatus(app.usn, "Not_Placed");
                }
            }
        } catch (cascadeError) {
            console.error("Cascade update failed. Rolling back application status:", cascadeError.message);
            if (createdPlacId) {
                await placementHistoryRepository.delete(createdPlacId).catch((delErr) => {
                    console.warn("Rollback cleanup warning:", delErr.message);
                });
            }
            await applicationRepository.updateStatus(appId, previousStatus, app.status_changed_by, app.status_date);
            throw httpError(500, `Failed to update placement records: ${cascadeError.message}`);
        }

        try {
            const companyName = company?.name || drive?.name || "Company";
            const roleName = drive?.role_for || "the position";
            let notifTitle = `Application Status Update - ${companyName}`;
            let notifMsg = `Your application for ${drive?.role_for || "placement drive"} at ${companyName} has been updated to: ${newStatus}.`;

            if (newStatus === APPLICATION_STATUS.SELECTED) {
                notifTitle = `Offer Selected - ${companyName}`;
                notifMsg = `Congratulations! You have been selected for ${roleName} at ${companyName} (${drive?.sal_lpa || 0} LPA). Your student status is now Placed.`;
            } else if (newStatus === APPLICATION_STATUS.REJECTED) {
                notifTitle = `Application Update - ${companyName}`;
                notifMsg = `Your application for ${roleName} at ${companyName} has been marked as Rejected.`;
            }

            await notifyStudent(appId, app.usn, notifTitle, notifMsg);
        } catch (notifErr) {
            console.warn("Failed to create status update notification:", notifErr.message);
        }

        activityLogService.logActivity({
            action: "APPLICATION_STATUS_UPDATED",
            actor: changedBy,
            target: appId,
            details: `${app.usn} marked as ${newStatus}`
        });

        return this.getApplicationById(appId);
    },

    async withdrawApplication(appId, studentUsn) {
        const app = await applicationRepository.findById(appId);
        if (!app) {
            throw httpError(404, "Application not found.");
        }
        if (String(app.usn).toUpperCase() !== String(studentUsn).toUpperCase()) {
            throw httpError(403, "You can only withdraw your own application.");
        }
        if (app.status !== APPLICATION_STATUS.APPLIED) {
            throw httpError(400, `Cannot withdraw an application that is already ${app.status}.`);
        }

        const drive = await driveRepository.findById(app.drive_id);
        if (drive && (drive.status === "Closed" || driveExpirationService.isDeadlineReached(drive.application_deadline || drive.deadline))) {
            throw httpError(400, "Cannot withdraw after the placement drive registration deadline has closed.");
        }

        const today = new Date().toISOString().split("T")[0];
        await applicationRepository.updateStatus(appId, APPLICATION_STATUS.WITHDRAWN, "Student", today);
        activityLogService.logActivity({
            action: "APPLICATION_WITHDRAWN",
            actor: studentUsn,
            target: appId,
            details: `Withdrew from drive ${app.drive_id}`
        });
        return this.getApplicationById(appId);
    }
};

module.exports = applicationService;
