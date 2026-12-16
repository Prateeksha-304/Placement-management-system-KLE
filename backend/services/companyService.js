const companyRepository = require("../repositories/companyRepository");
const driveRepository = require("../repositories/driveRepository");
const eligibilityRepository = require("../repositories/eligibilityRepository");
const placementHistoryRepository = require("../repositories/placementHistoryRepository");
const { getNextSequenceNumber, formatSequentialId, nextSequentialId } = require("../utils/idGenerator");
const { httpError } = require("../utils/httpError");

const companyService = {
    async getAllCompanies() {
        return companyRepository.getAll();
    },

    async getCompanyById(companyId) {
        const company = await companyRepository.findById(companyId);
        if (!company) {
            throw httpError(404, "Company not found.");
        }
        return company;
    },

    // Adding a company automatically provisions one placement drive and linked eligibility record per role offered
    async createCompany(data) {
        const existingCompanies = await companyRepository.getAll();
        const newId = data.company_id || nextSequentialId(existingCompanies, "company_id", "CMP", 3);

        const companyPayload = {
            company_id: newId,
            name: data.name?.trim(),
            email: data.email?.trim() || null,
            roles_offered: data.roles_offered?.trim() || null,
            type: data.type?.trim() || null
        };

        const createdCompany = await companyRepository.create(companyPayload);

        const rawRoles = Array.isArray(data.roles_offered)
            ? data.roles_offered
            : String(data.roles_offered || "")
                .split(",")
                .map((r) => r.trim())
                .filter(Boolean);

        const rolesToCreate = rawRoles.length > 0 ? rawRoles : [`${companyPayload.name} Graduate Role`];

        const [existingDrives, existingCriteria] = await Promise.all([
            driveRepository.getAll(),
            eligibilityRepository.getAll()
        ]);

        let nextDriveNum = getNextSequenceNumber(existingDrives, "drive_id", "DRV");
        let nextElgNum = getNextSequenceNumber(existingCriteria, "elg_id", "ELG");
        const createdDrives = [];

        for (const role of rolesToCreate) {
            const driveId = formatSequentialId("DRV", nextDriveNum++, 3);
            const elgId = formatSequentialId("ELG", nextElgNum++, 3);

            const drive = await driveRepository.create({
                drive_id: driveId,
                company_id: newId,
                name: `${companyPayload.name} - ${role}`,
                sal_lpa: Number(data.sal_lpa || data.package_lpa || 6.5),
                role_for: role,
                is_internship: Boolean(data.is_internship || /intern/i.test(role))
            });

            const criteria = await eligibilityRepository.create({
                elg_id: elgId,
                drive_id: driveId,
                sem: Number(data.sem || 7),
                allowed_branch: data.allowed_branch || "CSE,CSE(AI),ECE,EE(VD&T),EEE,Mech",
                min_cgpa: Number(data.min_cgpa || 7.0),
                max_backlog: Number(data.max_backlog || 0),
                min_sslc: Number(data.min_sslc ?? data.sslc_percentage ?? 60),
                min_puc: Number(data.min_puc ?? data.puc_percentage ?? 60)
            });

            createdDrives.push({ ...drive, criteria });
        }

        return { ...createdCompany, drives: createdDrives };
    },

    async updateCompany(companyId, updates) {
        await this.getCompanyById(companyId);

        const payload = {};
        if (updates.name !== undefined) payload.name = updates.name?.trim();
        if (updates.email !== undefined) payload.email = updates.email?.trim();
        if (updates.roles_offered !== undefined) payload.roles_offered = updates.roles_offered?.trim();
        if (updates.type !== undefined) payload.type = updates.type?.trim();

        return companyRepository.update(companyId, payload);
    },

    async deleteCompany(companyId) {
        await this.getCompanyById(companyId);

        const drives = await driveRepository.findByCompanyId(companyId);
        if (drives && drives.length > 0) {
            throw httpError(
                409,
                `Cannot delete company '${companyId}': it is referenced by ${drives.length} placement drive(s). Remove or reassign the drives first.`
            );
        }

        const history = await placementHistoryRepository.getAll();
        const referencedInHistory = history.filter((h) => h.company_id === companyId);
        if (referencedInHistory.length > 0) {
            throw httpError(
                409,
                `Cannot delete company '${companyId}': it is referenced by ${referencedInHistory.length} placement history record(s).`
            );
        }

        return companyRepository.delete(companyId);
    }
};

module.exports = companyService;
