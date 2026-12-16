const eligibilityService = require("../services/eligibilityService");
const { errorResponse } = require("../utils/apiResponse");

const eligibilityController = {
    async getEligibleDrives(req, res) {
        const usn = req.params.usn?.trim();

        if (req.user && req.user.role === "student" && req.user.usn && req.user.usn.toLowerCase() !== usn.toLowerCase()) {
            return errorResponse(
                res,
                "Forbidden. Students can only view their own eligible placement drives.",
                "USN mismatch",
                403
            );
        }

        const result = await eligibilityService.getEligibleDrivesForStudent(usn);
        return res.status(200).json(result);
    }
};

module.exports = eligibilityController;
