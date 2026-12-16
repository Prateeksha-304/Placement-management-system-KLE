import { APPLICATION_STATUS } from './constants';

export const formatDate = (dateStr) => {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

export const isDeadlinePassed = (dateValue) => {
  if (!dateValue) return false;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(dateValue));
  // Date-only registration deadlines remain open through 23:59:59 local time on that date
  const deadline = new Date(dateOnly ? `${dateValue}T23:59:59` : dateValue);
  return !Number.isNaN(deadline.getTime()) && deadline.getTime() < Date.now();
};

export const formatCurrency = (amount) => {
  if (amount === undefined || amount === null) return '';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(amount);
};

export const getStatusColor = (status) => {
  switch (status) {
    case APPLICATION_STATUS.APPLIED:
      return 'bg-blue-100 text-blue-800';
    case APPLICATION_STATUS.SELECTED:
      return 'bg-emerald-100 text-emerald-800';
    case APPLICATION_STATUS.REJECTED:
      return 'bg-red-100 text-red-800';
    case APPLICATION_STATUS.WITHDRAWN:
      return 'bg-gray-100 text-gray-800';
    default:
      return 'bg-gray-100 text-gray-800';
  }
};

const BRANCH_ALIASES = {
  cs: 'cse',
  'computer science': 'cse',
  'computer science & engineering': 'cse',
  'computer science and engineering': 'cse',
  'cse(ai)': 'cse(ai)',
  'cse-ai': 'cse(ai)',
  'ai&ml': 'ai&ml',
  aiml: 'ai&ml',
  'ai and ml': 'ai&ml',
  'data science': 'ds',
  'information science': 'ise',
  'information technology': 'ise',
  me: 'mech',
  mechanical: 'mech',
  'mechanical engineering': 'mech',
  'civil engineering': 'civil',
  bt: 'biotech',
  biotechnology: 'biotech',
  'automation & robotics': 'ar',
  'automation and robotics': 'ar'
};

export const normalizeBranch = (branch) => {
  const cleaned = String(branch || '')
    .trim()
    .toLowerCase()
    .replace(/\s*([()&/,-])\s*/g, '$1')
    .replace(/\s+/g, ' ');
  return BRANCH_ALIASES[cleaned] || cleaned;
};

export const isBranchEligible = (studentBranch, eligibleBranches) => {
  const list = Array.isArray(eligibleBranches)
    ? eligibleBranches.map(b => String(b || '').trim()).filter(Boolean)
    : String(eligibleBranches || '').split(/[,;]+/).map(b => b.trim()).filter(Boolean);
  if (list.length === 0) return true;
  const normalizedList = list.map(normalizeBranch);
  if (normalizedList.some(b => b === 'all' || b === 'all branches' || b === '*')) {
    return true;
  }
  const normalizedStudent = normalizeBranch(studentBranch);
  if (!normalizedStudent) return false;
  return normalizedList.includes(normalizedStudent);
};

export const checkEligibility = (student, job) => {
  if (!student || !job) return false;

  const criteria = job.requirements || job;
  const minCgpa = criteria.minCGPA ?? criteria.minCgpa ?? 0;
  const maxBacklogs = criteria.maxBacklogs ?? 0;
  const eligibleBranches = criteria.eligibleBranches || criteria.branches || [];
  const hasMinCgpa = Number(student.cgpa) >= Number(minCgpa);
  const inEligibleBranch = isBranchEligible(student.branch, eligibleBranches);
  const underMaxBacklogs = Number(student.backlogs || 0) <= Number(maxBacklogs);

  if (!hasMinCgpa || !inEligibleBranch || !underMaxBacklogs) {
    return false;
  }

  const minSslc = criteria.min_sslc ?? criteria.minSslc ?? 0;
  const minPuc = criteria.min_puc ?? criteria.minPuc ?? 0;
  const sslc = Number(student.sslcPercentage ?? student.sslc_percentage ?? 0);
  const puc = Number(student.pucPercentage ?? student.puc_percentage ?? 0);

  if (Number(minSslc) > 0 && sslc < Number(minSslc)) return false;
  if (Number(minPuc) > 0 && puc < Number(minPuc)) return false;

  const otherText = String(criteria.otherCriteria || criteria.other || criteria.description || '');
  if (otherText) {
    const jointMatch = otherText.match(/10th\/12th\s*>=\s*(\d+(?:\.\d+)?)\s*%/i);
    if (jointMatch) {
      const required = parseFloat(jointMatch[1]);
      if (sslc < required || puc < required) return false;
    }

    const tenthMatch = otherText.match(/10th\s*>=\s*(\d+(?:\.\d+)?)\s*%/i);
    if (tenthMatch && sslc < parseFloat(tenthMatch[1])) return false;

    const twelfthMatch = otherText.match(/12th(?:\/Diploma)?\s*>=\s*(\d+(?:\.\d+)?)\s*%/i);
    if (twelfthMatch && puc < parseFloat(twelfthMatch[1])) return false;
  }

  return true;
};

export const generateId = () => {
  return Math.random().toString(36).substring(2, 10).toUpperCase();
};

export const getDaysUntilDeadline = (dateValue) => {
  if (!dateValue) return null;
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(String(dateValue));
  const deadline = new Date(dateOnly ? `${dateValue}T23:59:59` : dateValue);
  if (Number.isNaN(deadline.getTime())) return null;
  const diffMs = deadline.getTime() - Date.now();
  if (diffMs < 0) return -1;
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
};

export const exportToCsv = (filename, headers, rows) => {
  const escape = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
  const csv = [headers, ...rows].map(line => line.map(escape).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};
