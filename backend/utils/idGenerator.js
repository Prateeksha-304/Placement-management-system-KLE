function getNextSequenceNumber(records, field, prefix) {
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`^${escapedPrefix}(\\d+)$`, "i");

    const maxNum = (records || []).reduce((highest, record) => {
        const match = String(record?.[field] || "").match(regex);
        if (!match) return highest;
        const parsed = parseInt(match[1], 10);
        return !isNaN(parsed) && parsed > highest ? parsed : highest;
    }, 0);

    return maxNum + 1;
}

function formatSequentialId(prefix, number, padLength = 3) {
    return `${prefix}${String(number).padStart(padLength, "0")}`;
}

function nextSequentialId(records, field, prefix, padLength = 3) {
    const nextNum = getNextSequenceNumber(records, field, prefix);
    return formatSequentialId(prefix, nextNum, padLength);
}

module.exports = {
    getNextSequenceNumber,
    formatSequentialId,
    nextSequentialId
};
