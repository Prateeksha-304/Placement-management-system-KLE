const studentRepository = require("../repositories/studentRepository");
const companyRepository = require("../repositories/companyRepository");
const driveRepository = require("../repositories/driveRepository");
const applicationRepository = require("../repositories/applicationRepository");
const placementHistoryRepository = require("../repositories/placementHistoryRepository");
const { APPLICATION_STATUS } = require("../utils/statusConstants");
const { httpError } = require("../utils/httpError");

const SALARY_BANDS = [
    { label: "0–5 LPA", min: 0, max: 5 },
    { label: "5–10 LPA", min: 5, max: 10 },
    { label: "10–15 LPA", min: 10, max: 15 },
    { label: "15–20 LPA", min: 15, max: 20 },
    { label: "20–25 LPA", min: 20, max: 25 },
    { label: "25–30 LPA", min: 25, max: 30 },
    { label: "30+ LPA", min: 30, max: Infinity }
];

function parsePackageLpa(rawValue) {
    if (rawValue === null || rawValue === undefined || rawValue === "") return null;
    const num = Number(rawValue);
    return !isNaN(num) ? Number(num.toFixed(2)) : null;
}

function getPlacedUsnSet(students, history, applications) {
    return new Set([
        ...students.filter((s) => s.status === "Placed").map((s) => s.usn),
        ...history.map((h) => h.usn),
        ...applications.filter((a) => a.status === APPLICATION_STATUS.SELECTED).map((a) => a.usn)
    ]);
}

const reportService = {
    async getOfficerDashboardStats() {
        const [students, companies, drives, applications] = await Promise.all([
            studentRepository.getAll(),
            companyRepository.getAll(),
            driveRepository.getAll(),
            applicationRepository.getAll()
        ]);

        return {
            total_students: students.length,
            total_companies: companies.length,
            total_drives: drives.length,
            total_applications: applications.length,
            total_shortlisted: applications.filter((a) => a.status === APPLICATION_STATUS.SHORTLISTED).length,
            total_selected: applications.filter((a) => a.status === APPLICATION_STATUS.SELECTED).length,
            total_rejected: applications.filter((a) => a.status === APPLICATION_STATUS.REJECTED).length
        };
    },

    async getCoordinatorDashboardStats() {
        const [students, companies, drives, applications, history] = await Promise.all([
            studentRepository.getAll(),
            companyRepository.getAll(),
            driveRepository.getAll(),
            applicationRepository.getAll(),
            placementHistoryRepository.getAll()
        ]);

        const totalStudents = students.length;
        const placedCount = getPlacedUsnSet(students, history, applications).size;
        const placementPercentage = totalStudents > 0
            ? Number(((placedCount / totalStudents) * 100).toFixed(1))
            : 0;

        const driveMap = new Map(drives.map((d) => [d.drive_id, d]));
        const selectedPackages = applications
            .filter((a) => a.status === APPLICATION_STATUS.SELECTED)
            .map((a) => Number(driveMap.get(a.drive_id)?.sal_lpa || 0))
            .filter((p) => p > 0);

        const avgPackage = selectedPackages.length > 0
            ? Number((selectedPackages.reduce((sum, p) => sum + p, 0) / selectedPackages.length).toFixed(2))
            : 0;
        const highestPackage = selectedPackages.length > 0 ? Math.max(...selectedPackages) : 0;

        return {
            total_students: totalStudents,
            total_placed_students: placedCount,
            placement_percentage: placementPercentage,
            total_companies: companies.length,
            total_drives: drives.length,
            total_applications: applications.length,
            total_selected_applications: applications.filter((a) => a.status === APPLICATION_STATUS.SELECTED).length,
            average_package_lpa: avgPackage,
            highest_package_lpa: highestPackage
        };
    },

    async getCoordinatorReports() {
        const [students, applications, history, companies] = await Promise.all([
            studentRepository.getAll(),
            applicationRepository.getAll(),
            placementHistoryRepository.getAll(),
            companyRepository.getAll()
        ]);

        const placedUsnSet = getPlacedUsnSet(students, history, applications);

        const branchGroups = {};
        for (const s of students) {
            const branch = s.branch || "Other";
            if (!branchGroups[branch]) {
                branchGroups[branch] = { branch, total: 0, placed: 0, unplaced: 0 };
            }
            branchGroups[branch].total += 1;
            if (placedUsnSet.has(s.usn)) {
                branchGroups[branch].placed += 1;
            } else {
                branchGroups[branch].unplaced += 1;
            }
        }
        const branchStatistics = Object.values(branchGroups).map((bg) => ({
            ...bg,
            placement_percentage: bg.total > 0 ? Number(((bg.placed / bg.total) * 100).toFixed(1)) : 0
        }));

        // Aggregate academic-year stats and salary bands; records with NULL package_lpa are excluded from bands and counted separately
        const yearGroups = {};
        for (const h of history) {
            const yr = h.academic_year || "Unknown";
            if (!yearGroups[yr]) {
                const salaryRanges = {};
                for (const band of SALARY_BANDS) {
                    salaryRanges[band.label] = new Set();
                }
                yearGroups[yr] = {
                    academic_year: yr,
                    placed_students: new Set(),
                    total_offers: 0,
                    missing_package_count: 0,
                    salary_ranges: salaryRanges
                };
            }

            yearGroups[yr].placed_students.add(h.usn);
            yearGroups[yr].total_offers += 1;

            const pkg = parsePackageLpa(h.package_lpa);
            if (pkg === null) {
                yearGroups[yr].missing_package_count += 1;
            } else {
                const matchedBand = SALARY_BANDS.find((band) => pkg >= band.min && pkg < band.max);
                if (matchedBand) {
                    yearGroups[yr].salary_ranges[matchedBand.label].add(h.usn);
                }
            }
        }

        const yearStatistics = Object.values(yearGroups)
            .map((yg) => ({
                academic_year: yg.academic_year,
                placed_count: yg.placed_students.size,
                total_offers: yg.total_offers,
                missing_package_count: yg.missing_package_count,
                salary_ranges: SALARY_BANDS.map((band) => ({
                    range: band.label,
                    count: yg.salary_ranges[band.label].size
                }))
            }))
            .sort((a, b) => b.academic_year.localeCompare(a.academic_year));

        const companyMap = new Map(companies.map((c) => [c.company_id, c]));
        const companyPlacements = {};
        for (const h of history) {
            const cName = companyMap.get(h.company_id)?.name || h.company_id;
            companyPlacements[cName] = (companyPlacements[cName] || 0) + 1;
        }

        return {
            branch_statistics: branchStatistics,
            year_statistics: yearStatistics,
            company_distribution: companyPlacements
        };
    },

    async getCoordinatorPlacements() {
        const [history, students, companies, drives, applications] = await Promise.all([
            placementHistoryRepository.getAll(),
            studentRepository.getAll(),
            companyRepository.getAll(),
            driveRepository.getAll(),
            applicationRepository.getAll({ status: APPLICATION_STATUS.SELECTED })
        ]);

        const studentMap = new Map(students.map((s) => [s.usn, s]));
        const companyMap = new Map(companies.map((c) => [c.company_id, c]));
        const driveMap = new Map(drives.map((d) => [d.drive_id, d]));

        const placementList = [];
        const seen = new Set();

        for (const h of history) {
            seen.add(`${h.usn}-${h.company_id}`);
            const student = studentMap.get(h.usn);
            const company = companyMap.get(h.company_id);

            // Preserve NULL package_lpa for unverified historical records rather than guessing from drive data
            const pkgLpa = parsePackageLpa(h.package_lpa);

            placementList.push({
                placement_id: h.plac_id,
                usn: h.usn,
                student_name: student ? [student.fname, student.mname, student.lname].filter(Boolean).join(" ") : h.usn,
                branch: student?.branch || "N/A",
                cgpa: student?.cgpa || 0,
                company_id: h.company_id,
                company_name: company?.name || h.company_id,
                role: h.roles || "Selected Role",
                package_lpa: pkgLpa,
                sal_lpa: pkgLpa,
                package: pkgLpa !== null ? Math.round(pkgLpa * 100000) : null,
                academic_year: h.academic_year
            });
        }

        for (const app of applications) {
            const drive = driveMap.get(app.drive_id);
            if (!drive) continue;
            const key = `${app.usn}-${drive.company_id}`;
            if (seen.has(key)) continue;

            seen.add(key);
            const student = studentMap.get(app.usn);
            const company = companyMap.get(drive.company_id);
            const appDate = new Date(app.date || Date.now());
            const yr = appDate.getMonth() >= 6 ? appDate.getFullYear() : appDate.getFullYear() - 1;
            const pkgLpa = parsePackageLpa(drive.sal_lpa);

            placementList.push({
                placement_id: `APP-RECORD-${app.app_id}`,
                usn: app.usn,
                student_name: student ? [student.fname, student.mname, student.lname].filter(Boolean).join(" ") : app.usn,
                branch: student?.branch || "N/A",
                cgpa: student?.cgpa || 0,
                company_id: drive.company_id,
                company_name: company?.name || drive.company_id,
                role: drive.role_for || drive.name,
                package_lpa: pkgLpa,
                sal_lpa: pkgLpa,
                package: pkgLpa !== null ? Math.round(pkgLpa * 100000) : null,
                academic_year: `${yr}-${yr + 1}`
            });
        }

        return placementList;
    },

    async updatePlacementPackage(placId, packageLpa) {
        const validPackage = parsePackageLpa(packageLpa);
        if (validPackage !== null && validPackage < 0) {
            throw httpError(400, "Package LPA must be a non-negative number.");
        }

        const existing = await placementHistoryRepository.findById(placId);
        if (!existing) {
            throw httpError(404, `Placement history record ${placId} not found.`);
        }

        return placementHistoryRepository.updatePackageLpa(placId, validPackage);
    }
};

module.exports = reportService;
