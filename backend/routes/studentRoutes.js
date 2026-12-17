const express = require("express");
const router = express.Router();
const studentController = require("../controllers/studentController");
const authenticateToken = require("../middleware/authenticateToken");
const authorizeRole = require("../middleware/authorizeRole");
const asyncHandler = require("../utils/asyncHandler");

router.get("/me/placement-status", authenticateToken, authorizeRole("student"), asyncHandler(studentController.getPlacementStatus));
router.get("/me", authenticateToken, authorizeRole("student"), asyncHandler(studentController.getMyProfile));
router.patch("/me", authenticateToken, authorizeRole("student"), asyncHandler(studentController.updateMyProfile));

router.get(
    "/:usn/placement-status",
    authenticateToken,
    authorizeRole("placement_officer", "placement_coordinator"),
    asyncHandler(studentController.getPlacementStatus)
);

router.get(
    "/",
    authenticateToken,
    authorizeRole("placement_officer", "placement_coordinator"),
    asyncHandler(studentController.getAllStudents)
);

router.get(
    "/:usn",
    authenticateToken,
    authorizeRole("placement_officer", "placement_coordinator", "student"),
    asyncHandler(studentController.getStudentByUsn)
);

module.exports = router;
