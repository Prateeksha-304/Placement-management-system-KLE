const fs = require("fs");
const path = require("path");

const LOG_FILE = path.join(__dirname, "../data/activity_log.json");
const MAX_ENTRIES = 200;

function loadLogs() {
    try {
        if (fs.existsSync(LOG_FILE)) {
            const parsed = JSON.parse(fs.readFileSync(LOG_FILE, "utf-8"));
            if (Array.isArray(parsed)) return parsed;
        }
    } catch {}
    return [];
}

function saveLogs(entries) {
    try {
        const dir = path.dirname(LOG_FILE);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(LOG_FILE, JSON.stringify(entries, null, 2), "utf-8");
    } catch (err) {
        console.warn("[ActivityLog] Could not persist activity log:", err.message);
    }
}

let logCache = loadLogs();

const activityLogService = {
    logActivity({ action, actor = "System", target = "", details = "" }) {
        const entry = {
            id: `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
            action: String(action || "ACTION"),
            actor: String(actor || "System"),
            target: String(target || ""),
            details: String(details || ""),
            timestamp: new Date().toISOString()
        };
        logCache = [entry, ...logCache].slice(0, MAX_ENTRIES);
        saveLogs(logCache);
        return entry;
    },

    getRecentActivities(limit = 30) {
        const cap = Math.max(1, Math.min(Number(limit) || 30, MAX_ENTRIES));
        return logCache.slice(0, cap);
    }
};

module.exports = activityLogService;
