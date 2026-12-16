const BRANCH_ALIASES = {
    cs: "cse",
    "computer science": "cse",
    "computer science & engineering": "cse",
    "computer science and engineering": "cse",
    "cse(ai)": "cse(ai)",
    "cse-ai": "cse(ai)",
    "ai&ml": "ai&ml",
    aiml: "ai&ml",
    "ai and ml": "ai&ml",
    "data science": "ds",
    "information science": "ise",
    "information technology": "ise",
    me: "mech",
    mechanical: "mech",
    "mechanical engineering": "mech",
    "civil engineering": "civil",
    bt: "biotech",
    biotechnology: "biotech",
    "automation & robotics": "ar",
    "automation and robotics": "ar"
};

function normalizeBranch(branch) {
    const cleaned = String(branch || "")
        .trim()
        .toLowerCase()
        .replace(/\s*([()&/,-])\s*/g, "$1")
        .replace(/\s+/g, " ");
    return BRANCH_ALIASES[cleaned] || cleaned;
}

function parseAllowedBranches(allowedBranchValue) {
    if (Array.isArray(allowedBranchValue)) {
        return allowedBranchValue.map(b => String(b || "").trim()).filter(Boolean);
    }
    return String(allowedBranchValue || "")
        .split(/[,;]+/)
        .map(b => b.trim())
        .filter(Boolean);
}

function isBranchEligible(studentBranch, allowedBranchValue) {
    const branches = parseAllowedBranches(allowedBranchValue);
    if (branches.length === 0) return true;

    const normalizedAllowed = branches.map(normalizeBranch);
    if (normalizedAllowed.some(b => b === "all" || b === "all branches" || b === "*")) {
        return true;
    }

    const normalizedStudent = normalizeBranch(studentBranch);
    if (!normalizedStudent) return false;

    return normalizedAllowed.includes(normalizedStudent);
}

module.exports = {
    normalizeBranch,
    parseAllowedBranches,
    isBranchEligible
};
