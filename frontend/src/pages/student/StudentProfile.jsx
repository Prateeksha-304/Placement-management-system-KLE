import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useData } from '../../hooks/useData';
import { checkEligibility, isDeadlinePassed } from '../../utils/helpers';

const Row = ({ label, value }) => (
  <div className="grid grid-cols-[minmax(8rem,0.7fr)_1fr] gap-3 border-b border-gray-100 py-3 last:border-0">
    <dt className="text-sm text-gray-500">{label}</dt>
    <dd className="break-words text-sm font-medium text-gray-900">{value || '—'}</dd>
  </div>
);

export default function StudentProfile() {
  const { currentUser } = useAuth();
  const { students = [], jobs = [], updateStudentProfile } = useData();
  const student = students.find(
    item => item.id === currentUser?.id || item.usn === currentUser?.usn || item.email === currentUser?.email
  ) || {};

  const activeJobs = jobs.filter(job => job.status !== 'Closed' && !isDeadlinePassed(job.deadline));
  const eligibleDriveCount = student.usn ? activeJobs.filter(job => checkEligibility(student, job)).length : 0;
  const ineligibleDriveCount = Math.max(0, activeJobs.length - eligibleDriveCount);

  const [editing, setEditing] = useState(false);
  const [phone, setPhone] = useState('');
  const [resume, setResume] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    setPhone(student.phone || '');
    setResume(student.resume || '');
  }, [student.phone, student.resume]);

  const handleSave = async event => {
    event.preventDefault();
    try {
      setSaving(true);
      await updateStudentProfile({ phone, resume });
      setEditing(false);
      setFeedback('Contact and resume details updated.');
      window.setTimeout(() => setFeedback(''), 3500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Profile</h1>
          <p className="mt-1 text-sm text-gray-500">Your student and academic details from the placement records.</p>
        </div>
        {!editing && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
          >
            Edit contact &amp; resume
          </button>
        )}
      </header>

      {feedback && (
        <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {feedback}
        </div>
      )}

      {editing && (
        <form onSubmit={handleSave} className="animate-slide-down space-y-4 rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-gray-900">Update contact &amp; default resume</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium text-gray-700">
              Phone number
              <input
                type="tel"
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="input-field mt-1"
              />
            </label>
            <label className="text-sm font-medium text-gray-700">
              Default resume URL / path
              <input
                type="text"
                value={resume}
                onChange={e => setResume(e.target.value)}
                placeholder="https://drive.google.com/... or resumes/cv.pdf"
                className="input-field mt-1"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 border-t border-gray-100 pt-3">
            <button type="button" onClick={() => setEditing(false)} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      )}

      <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-7">
        <div className="mb-5 border-b border-gray-100 pb-4">
          <h2 className="text-lg font-semibold text-gray-900">{student.name || currentUser?.name || 'Student'}</h2>
          <p className="mt-1 text-sm text-gray-500">{student.usn || '—'}</p>
        </div>
        <dl>
          <Row label="Roll number" value={student.rollNo} />
          <Row label="Email" value={student.email} />
          <Row label="Phone" value={student.phone} />
          <Row label="Branch" value={student.branch} />
          <Row label="Semester" value={student.semester} />
          <Row label="CGPA" value={student.cgpa} />
          <Row label="Active backlogs" value={student.backlogs} />
          <Row label="SSLC (10th)" value={student.sslcPercentage || student.sslc_percentage ? `${student.sslcPercentage || student.sslc_percentage}%` : '—'} />
          <Row label="PUC (12th)" value={student.pucPercentage || student.puc_percentage ? `${student.pucPercentage || student.puc_percentage}%` : '—'} />
          <Row label="Eligibility record" value={student.isEligible ? 'Eligible' : 'Not marked eligible'} />
          <Row label="Placement status" value={student.placementStatus} />
          <Row label="Resume" value={student.resume || (student.resumeUploaded ? 'Uploaded' : '—')} />
        </dl>
      </section>

      <section className="rounded-xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Active Drive Eligibility Summary</h2>
            <p className="text-xs text-gray-500">Live academic match across currently open placement drives.</p>
          </div>
          <Link to="/student/jobs" className="text-xs font-semibold text-red-800 hover:underline">
            Browse eligible drives
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="rounded-lg bg-gray-50 p-3">
            <p className="text-lg font-bold text-gray-900">{activeJobs.length}</p>
            <p className="text-xs text-gray-500">Open Drives</p>
          </div>
          <div className="rounded-lg bg-emerald-50 p-3">
            <p className="text-lg font-bold text-emerald-700">{eligibleDriveCount}</p>
            <p className="text-xs text-emerald-800">Eligible</p>
          </div>
          <div className="rounded-lg bg-gray-50 p-3">
            <p className="text-lg font-bold text-gray-700">{ineligibleDriveCount}</p>
            <p className="text-xs text-gray-500">Not Eligible</p>
          </div>
        </div>
      </section>
    </div>
  );
}
