function httpError(statusCode, message, details) {
    const err = new Error(message);
    err.statusCode = statusCode;
    if (details !== undefined) {
        err.details = details;
    }
    return err;
}

function requireStudentUsn(req) {
    const usn = req.user?.usn;
    if (!usn) {
        throw httpError(400, "No USN associated with this student account.");
    }
    return usn;
}

module.exports = {
    httpError,
    requireStudentUsn
};
