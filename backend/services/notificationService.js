const notificationRepository = require("../repositories/notificationRepository");
const studentRepository = require("../repositories/studentRepository");
const applicationRepository = require("../repositories/applicationRepository");
const eligibilityService = require("./eligibilityService");
const { getNextSequenceNumber, formatSequentialId } = require("../utils/idGenerator");
const { httpError } = require("../utils/httpError");

const notificationService = {
    async getMyNotifications(studentUsn) {
        return notificationRepository.findByUsn(studentUsn);
    },

    async markAsRead(nId, studentUsn) {
        const notif = await notificationRepository.findById(nId);
        if (!notif) {
            throw httpError(404, "Notification not found.");
        }
        if (studentUsn && notif.usn !== studentUsn) {
            throw httpError(403, "Unauthorized access to notification.");
        }
        return notificationRepository.markRead(nId);
    },

    async markAllAsRead(studentUsn) {
        return notificationRepository.markAllReadForUsn(studentUsn);
    },

    async broadcastNotice({ title, message, audience, driveId }) {
        let targetUsns = [];

        if (audience === "applied" && driveId) {
            const apps = await applicationRepository.getAll({ drive_id: driveId });
            targetUsns = [...new Set(apps.map((a) => a.usn))];
        } else if (audience === "eligible" && driveId) {
            const allStudents = await studentRepository.getAll();
            const checks = await Promise.all(
                allStudents.map(async (s) => ((await eligibilityService.isStudentEligibleForDrive(s, driveId)) ? s.usn : null))
            );
            targetUsns = checks.filter(Boolean);
        } else {
            const allStudents = await studentRepository.getAll();
            targetUsns = allStudents.map((s) => s.usn);
        }

        const allNotifications = await notificationRepository.getAll();
        let nextNotifNum = getNextSequenceNumber(allNotifications, "n_id", "NOTIF");
        const now = new Date().toISOString();

        for (const usn of targetUsns) {
            await notificationRepository.create({
                n_id: formatSequentialId("NOTIF", nextNotifNum++, 4),
                aid: null,
                usn,
                title,
                message,
                read_status: "Unread",
                sent_at: now
            });
        }

        return { total_sent: targetUsns.length, audience };
    }
};

module.exports = notificationService;
