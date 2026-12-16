const driveRepository = require("../repositories/driveRepository");
const companyRepository = require("../repositories/companyRepository");
const eligibilityRepository = require("../repositories/eligibilityRepository");
const driveExpirationService = require("./driveExpirationService");
const { nextSequentialId } = require("../utils/idGenerator");
const { httpError } = require("../utils/httpError");

const DEFAULT_ALLOWED_BRANCHES = "CSE,CSE(AI),ISE,ECE,EE(VD&T),EEE,Mech,Civil,Biotech,AR,AI&ML,DS";

function buildCriteriaPayload(criteriaData, withDefaults = false) {
    const payload = {};
    if (criteriaData.sem !== undefined || withDefaults) {
        payload.sem = Number(criteriaData.sem) || 7;
    }
    if (criteriaData.allowed_branch !== undefined || withDefaults) {
        const rawBranches = Array.isArray(criteriaData.allowed_branch)
            ? criteriaData.allowed_branch.map(b => String(b || "").trim()).filter(Boolean)
            : String(criteriaData.allowed_branch || "")
                .split(/[,;]+/)
                .map(b => b.trim())
                .filter(Boolean);
        payload.allowed_branch = rawBranches.length > 0
            ? [...new Set(rawBranches)].join(",")
            : (withDefaults ? DEFAULT_ALLOWED_BRANCHES : "All");
    }
    if (criteriaData.min_cgpa !== undefined || withDefaults) {
        payload.min_cgpa = Number(criteriaData.min_cgpa) || 0;
    }
    if (criteriaData.max_backlog !== undefined || withDefaults) {
        payload.max_backlog = Number(criteriaData.max_backlog) || 0;
    }
    const minSslc = criteriaData.min_sslc ?? criteriaData.minSslc;
    if (minSslc !== undefined || withDefaults) {
        payload.min_sslc = Number(minSslc ?? 60);
    }
    const minPuc = criteriaData.min_puc ?? criteriaData.minPuc;
    if (minPuc !== undefined || withDefaults) {
        payload.min_puc = Number(minPuc ?? 60);
    }
    return payload;
}

const driveService = {
    async getAllDrives() {
        await driveExpirationService.checkAndCloseExpiredDrives().catch(() => {});

        const [drives, companies, criteriaList] = await Promise.all([
            driveRepository.getAll(),
            companyRepository.getAll(),
            eligibilityRepository.getAll()
        ]);

        const companyMap = new Map(companies.map((c) => [c.company_id, c]));
        const criteriaMap = new Map(criteriaList.map((cr) => [cr.drive_id, cr]));

        return drives.map((drive) => {
            const company = companyMap.get(drive.company_id);
            const criteria = criteriaMap.get(drive.drive_id);
            const schedule = driveExpirationService.getDriveSchedule(drive.drive_id);
            const deadline = drive.application_deadline || drive.deadline || schedule.deadline || null;
            const arrivalDate = drive.arrival_date || schedule.arrival_date || null;
            const isClosed = drive.status === "Closed" || driveExpirationService.isDeadlineReached(deadline);

            return {
                ...drive,
                status: isClosed ? "Closed" : (drive.status || "Active"),
                application_deadline: deadline,
                deadline,
                arrival_date: arrivalDate,
                arrivalDate,
                company_name: company?.name || drive.company_id,
                company_email: company?.email || "",
                company_type: company?.type || "",
                criteria: criteria || null
            };
        });
    },

    async getDriveById(driveId) {
        const drive = await driveRepository.findById(driveId);
        if (!drive) {
            throw httpError(404, "Placement drive not found.");
        }

        const [company, criteria] = await Promise.all([
            companyRepository.findById(drive.company_id),
            eligibilityRepository.findByDriveId(driveId)
        ]);

        const schedule = driveExpirationService.getDriveSchedule(driveId);
        const deadline = drive.application_deadline || drive.deadline || schedule.deadline || null;
        const arrivalDate = drive.arrival_date || schedule.arrival_date || null;

        return {
            ...drive,
            application_deadline: deadline,
            deadline,
            arrival_date: arrivalDate,
            arrivalDate,
            company_name: company?.name || drive.company_id,
            company_email: company?.email || "",
            company_type: company?.type || "",
            criteria: criteria || null
        };
    },

    async createDrive(driveData, criteriaData = {}) {
        const company = await companyRepository.findById(driveData.company_id);
        if (!company) {
            throw httpError(404, `Referenced company '${driveData.company_id}' does not exist.`);
        }

        const existingDrives = await driveRepository.getAll();
        const newDriveId = driveData.drive_id || nextSequentialId(existingDrives, "drive_id", "DRV", 3);

        const deadline = driveData.application_deadline || driveData.deadline || null;
        const arrivalDate = driveData.arrival_date || driveData.arrivalDate || null;
        const isExpired = deadline && driveExpirationService.isDeadlineReached(deadline);

        const createdDrive = await driveRepository.create({
            drive_id: newDriveId,
            company_id: driveData.company_id,
            name: driveData.name?.trim(),
            sal_lpa: Number(driveData.sal_lpa) || 0,
            role_for: driveData.role_for?.trim() || "",
            is_internship: Boolean(driveData.is_internship),
            status: isExpired ? "Closed" : (driveData.status || "Active")
        });

        driveExpirationService.setDriveSchedule(newDriveId, deadline, arrivalDate);

        const existingCriteria = await eligibilityRepository.getAll();
        const newElgId = nextSequentialId(existingCriteria, "elg_id", "ELG", 3);
        const createdCriteria = await eligibilityRepository.create({
            elg_id: newElgId,
            drive_id: newDriveId,
            ...buildCriteriaPayload(criteriaData, true)
        });

        return {
            ...createdDrive,
            application_deadline: deadline,
            deadline,
            arrival_date: arrivalDate,
            arrivalDate,
            company_name: company.name,
            criteria: createdCriteria
        };
    },

    async updateDrive(driveId, updates, criteriaUpdates) {
        await this.getDriveById(driveId);

        const updatedDeadline = updates.application_deadline !== undefined ? updates.application_deadline : updates.deadline;
        const updatedArrival = updates.arrival_date !== undefined ? updates.arrival_date : updates.arrivalDate;

        const drivePayload = {};
        if (updates.name !== undefined) drivePayload.name = updates.name?.trim();
        if (updates.sal_lpa !== undefined) drivePayload.sal_lpa = Number(updates.sal_lpa);
        if (updates.role_for !== undefined) drivePayload.role_for = updates.role_for?.trim();
        if (updates.is_internship !== undefined) drivePayload.is_internship = Boolean(updates.is_internship);
        if (updates.status !== undefined) drivePayload.status = updates.status;

        if (updatedDeadline && driveExpirationService.isDeadlineReached(updatedDeadline)) {
            drivePayload.status = "Closed";
        }

        const updatedDrive = Object.keys(drivePayload).length > 0
            ? await driveRepository.update(driveId, drivePayload)
            : await driveRepository.findById(driveId);

        driveExpirationService.setDriveSchedule(driveId, updatedDeadline, updatedArrival);

        let updatedCriteria = null;
        if (criteriaUpdates) {
            const criteriaPayload = buildCriteriaPayload(criteriaUpdates, false);
            if (Object.keys(criteriaPayload).length > 0) {
                const existing = await eligibilityRepository.findByDriveId(driveId);
                if (existing) {
                    updatedCriteria = await eligibilityRepository.updateByDriveId(driveId, criteriaPayload);
                } else {
                    const allCriteria = await eligibilityRepository.getAll();
                    updatedCriteria = await eligibilityRepository.create({
                        elg_id: nextSequentialId(allCriteria, "elg_id", "ELG", 3),
                        drive_id: driveId,
                        ...buildCriteriaPayload(criteriaUpdates, true)
                    });
                }
            }
        }

        const schedule = driveExpirationService.getDriveSchedule(driveId);

        return {
            ...updatedDrive,
            application_deadline: schedule.deadline || updatedDrive.application_deadline,
            deadline: schedule.deadline || updatedDrive.application_deadline,
            arrival_date: schedule.arrival_date,
            arrivalDate: schedule.arrival_date,
            criteria: updatedCriteria
        };
    },

    async deleteDrive(driveId) {
        await eligibilityRepository.deleteByDriveId(driveId).catch(() => {});
        return await driveRepository.delete(driveId);
    }
};

module.exports = driveService;
