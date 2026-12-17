const studentService = require("../services/studentService");
const { successResponse } = require("../utils/apiResponse");
const { httpError, requireStudentUsn } = require("../utils/httpError");

const studentController = {
    async getMyProfile(req, res) {
        const profile = await studentService.getProfile(requireStudentUsn(req));
        return successResponse(res, "Student profile retrieved", profile, 200);
    },

    async updateMyProfile(req, res) {
        const updated = await studentService.updateProfile(requireStudentUsn(req), req.body || {});
        return successResponse(res, "Student profile updated", updated, 200);
    },

    async getStudentByUsn(req, res) {
        const profile = await studentService.getProfile(req.params.usn);
        return successResponse(res, "Student details retrieved", profile, 200);
    },

    async getAllStudents(req, res) {
        const students = await studentService.getAllStudents();
        return successResponse(res, "Students list retrieved", students, 200);
    },

    async getPlacementStatus(req, res) {
        const usn = req.params.usn || req.user.usn;
        if (!usn) {
            throw httpError(400, "No USN specified or associated with this account.");
        }
        const statusInfo = await studentService.getPlacementStatus(usn);
        return successResponse(res, "Student placement status retrieved", statusInfo, 200);
    }
};

module.exports = studentController;
