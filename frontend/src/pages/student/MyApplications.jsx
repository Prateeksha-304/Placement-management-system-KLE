import React, { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useData } from '../../hooks/useData';
import { formatDate, getStatusColor, isDeadlinePassed } from '../../utils/helpers';
import Badge from '../../components/common/Badge';
import EmptyState from '../../components/common/EmptyState';

const MyApplications = () => {
  const { currentUser } = useAuth();
  const { applications, jobs, withdrawApplication } = useData();
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [withdrawingId, setWithdrawingId] = useState(null);

  const handleWithdraw = async (appId, companyName) => {
    if (!window.confirm(`Withdraw your application for ${companyName || 'this drive'}?`)) return;
    try {
      setWithdrawingId(appId);
      await withdrawApplication(appId);
    } finally {
      setWithdrawingId(null);
    }
  };

  const myApplications = useMemo(() => {
    return applications
      .filter((app) => app.studentId === currentUser?.id || app.usn === currentUser?.usn || app.studentId === currentUser?.usn)
      .map(app => {
        const job = jobs.find(j => j.id === (app.jobId || app.driveId));
        return { ...app, job };
      })
      .filter(app => statusFilter === 'All' || app.status === statusFilter)
      .filter(app => {
        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        const company = app.job?.companyName || app.job?.company || app.companyName || '';
        const role = app.job?.title || app.jobTitle || '';
        return `${company} ${role}`.toLowerCase().includes(q);
      })
      .sort((a, b) => new Date(b.appliedDate) - new Date(a.appliedDate));
  }, [applications, jobs, currentUser, statusFilter, searchTerm]);

  const allMyApps = applications.filter((app) => app.studentId === currentUser?.id || app.usn === currentUser?.usn || app.studentId === currentUser?.usn);
  const stats = {
    total: allMyApps.length,
    applied: allMyApps.filter(a => a.status === 'Applied').length,
    selected: allMyApps.filter(a => a.status === 'Selected').length,
    rejected: allMyApps.filter(a => a.status === 'Rejected').length,
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">My Applications</h1>
        <p className="text-gray-500 mt-1">Track the status of your job applications.</p>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4 grid grid-cols-2 md:grid-cols-4 divide-x divide-gray-100 text-center">
        <div className="px-4 py-2">
          <p className="text-sm text-gray-500 font-medium">Total</p>
          <p className="text-2xl font-bold text-gray-900">{stats.total}</p>
        </div>
        <div className="px-4 py-2">
          <p className="text-sm text-gray-500 font-medium">Applied</p>
          <p className="text-2xl font-bold text-indigo-600">{stats.applied}</p>
        </div>
        <div className="px-4 py-2">
          <p className="text-sm text-gray-500 font-medium">Selected</p>
          <p className="text-2xl font-bold text-green-600">{stats.selected}</p>
        </div>
        <div className="px-4 py-2">
          <p className="text-sm text-gray-500 font-medium">Rejected</p>
          <p className="text-2xl font-bold text-red-500">{stats.rejected}</p>
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by company or role..."
          className="input-field sm:max-w-xs"
        />
        <div className="relative inline-block text-left">
          <select 
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="block w-48 pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md border bg-white"
          >
            <option value="All">All Statuses</option>
            <option value="Applied">Applied</option>
            <option value="Selected">Selected</option>
            <option value="Rejected">Rejected</option>
            <option value="Withdrawn">Withdrawn</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
        {myApplications.length === 0 ? (
          <div className="p-12">
            <EmptyState message="No applications found matching the filter." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Company & Role</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Applied Date</th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {myApplications.map((app) => {
                  const appId = app.app_id || app.id;
                  const companyLabel = app.job?.companyName || app.job?.company || app.companyName || 'Unknown Company';
                  const canWithdraw = app.status === 'Applied' && !(app.job?.status === 'Closed' || isDeadlinePassed(app.job?.deadline));
                  return (
                  <tr key={appId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="ml-4">
                          <div className="text-sm font-medium text-gray-900">{companyLabel}</div>
                          <div className="text-sm text-gray-500">{app.job?.title || app.jobTitle || 'Unknown Role'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm text-gray-900 flex items-center">
                        {formatDate(app.appliedDate)}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <Badge text={app.status} color={getStatusColor(app.status)} />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                      {canWithdraw ? (
                        <button
                          type="button"
                          disabled={withdrawingId === appId}
                          onClick={() => handleWithdraw(appId, companyLabel)}
                          className="rounded-lg border border-red-200 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          {withdrawingId === appId ? 'Withdrawing…' : 'Withdraw'}
                        </button>
                      ) : (
                        <span className="text-xs text-gray-400">—</span>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default MyApplications;
