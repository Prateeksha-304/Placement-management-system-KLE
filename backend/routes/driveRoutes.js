const express = require("express");
const router = express.Router();
const driveController = require("../controllers/driveController");
const authenticateToken = require("../middleware/authenticateToken");
const authorizeRole = require("../middleware/authorizeRole");
const validateRequest = require("../middleware/validateRequest");
const { validateDrive } = require("../validators/driveValidator");
const asyncHandler = require("../utils/asyncHandler");

router.get("/", asyncHandler(driveController.getAll));

router.get("/:id", asyncHandler(driveController.getById));

router.post(
    "/",
    authenticateToken,
    authorizeRole("placement_officer"),
    validateRequest(validateDrive),
    asyncHandler(driveController.create)
);

router.patch(
    "/:id",
    authenticateToken,
    authorizeRole("placement_officer"),
    asyncHandler(driveController.update)
);

router.delete(
    "/:id",
    authenticateToken,
    authorizeRole("placement_officer"),
    asyncHandler(driveController.delete)
);

module.exports = router;
