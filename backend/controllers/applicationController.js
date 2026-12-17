const applicationService = require("../services/applicationService");
const { successResponse } = require("../utils/apiResponse");
const { requireStudentUsn } = require("../utils/httpError");

const applicationController = {
    async apply(req, res) {
        const studentUsn = requireStudentUsn(req);
        const { drive_id, resume } = req.body;
        const application = await applicationService.apply(studentUsn, drive_id, resume);
        return successResponse(res, "Application submitted successfully", application, 201);
    },

    async getMyApplications(req, res) {
        const studentUsn = requireStudentUsn(req);
        const applications = await applicationService.getMyApplications(studentUsn);
        return successResponse(res, "Applications retrieved", applications, 200);
    },

    async getAll(req, res) {
        const filters = {
            status: req.query.status,
            usn: req.query.usn,
            drive_id: req.query.drive_id
        };
        const applications = await applicationService.getAllApplications(filters);
        return successResponse(res, "All applications retrieved", applications, 200);
    },

    async getById(req, res) {
        const application = await applicationService.getApplicationById(req.params.id);
        return successResponse(res, "Application details retrieved", application, 200);
    },

    async updateStatus(req, res) {
        const appId = req.params.id;
        const { status } = req.body;
        const changedBy = req.user.name || "Placement Officer";
        const updated = await applicationService.updateStatus(appId, status, changedBy);
        return successResponse(res, `Application status updated to ${status}`, updated, 200);
    },

    async withdraw(req, res) {
        const studentUsn = requireStudentUsn(req);
        const updated = await applicationService.withdrawApplication(req.params.id, studentUsn);
        return successResponse(res, "Application withdrawn successfully", updated, 200);
    }
};

module.exports = applicationController;
