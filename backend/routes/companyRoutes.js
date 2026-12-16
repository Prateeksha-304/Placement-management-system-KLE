const express = require("express");
const router = express.Router();
const companyController = require("../controllers/companyController");
const authenticateToken = require("../middleware/authenticateToken");
const authorizeRole = require("../middleware/authorizeRole");
const validateRequest = require("../middleware/validateRequest");
const { validateCompany } = require("../validators/companyValidator");
const asyncHandler = require("../utils/asyncHandler");

router.get("/", asyncHandler(companyController.getAll));

router.get("/:id", asyncHandler(companyController.getById));

router.post(
    "/",
    authenticateToken,
    authorizeRole("placement_officer"),
    validateRequest(validateCompany),
    asyncHandler(companyController.create)
);

router.patch(
    "/:id",
    authenticateToken,
    authorizeRole("placement_officer"),
    asyncHandler(companyController.update)
);

router.delete(
    "/:id",
    authenticateToken,
    authorizeRole("placement_officer"),
    asyncHandler(companyController.delete)
);

module.exports = router;
