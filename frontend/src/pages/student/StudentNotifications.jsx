import React, { useMemo, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useData } from '../../hooks/useData';

export default function StudentNotifications() {
  const { currentUser } = useAuth();
  const { notifications = [], markNotificationRead, refreshData } = useData();
  const [filter, setFilter] = useState('All');
  const mine = useMemo(() => notifications.filter(item => item.userId === currentUser?.id || item.userId === currentUser?.usn || item.userId === 'all')
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)), [notifications, currentUser?.id, currentUser?.usn]);
  const isRead = item => item.userId === 'all' ? (item.readBy || []).includes(currentUser?.id) : item.read;
  const getCategory = item => {
    const text = `${item.title || ''} ${item.message || ''}`.toLowerCase();
    if (text.includes('selected') || text.includes('rejected') || text.includes('offer') || text.includes('result')) return 'Results';
    if (text.includes('drive') || text.includes('registration') || text.includes('application') || text.includes('deadline')) return 'Drives';
    return 'Notices';
  };
  const shown = mine.filter(item => {
    if (filter === 'All') return true;
    if (filter === 'Unread') return !isRead(item);
    return getCategory(item) === filter;
  });
  const markAllRead = async () => {
    try {
      const { notificationApi } = await import('../../api/notificationApi');
      await notificationApi.markAllRead();
      if (refreshData) refreshData();
    } catch (e) {
      console.warn('Failed to mark all as read:', e);
    }
  };

  const tabs = [
    { key: 'All', count: mine.length },
    { key: 'Unread', count: mine.filter(item => !isRead(item)).length },
    { key: 'Drives', count: mine.filter(item => getCategory(item) === 'Drives').length },
    { key: 'Results', count: mine.filter(item => getCategory(item) === 'Results').length },
    { key: 'Notices', count: mine.filter(item => getCategory(item) === 'Notices').length }
  ];

  return <div className="mx-auto max-w-4xl space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold text-gray-900">Notifications</h1><p className="mt-1 text-sm text-gray-500">Placement deadlines and updates for you.</p></div><button type="button" onClick={markAllRead} className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:border-red-700">Mark all read</button></header>
    <div className="flex flex-wrap gap-2">{tabs.map(tab => <button key={tab.key} type="button" onClick={() => setFilter(tab.key)} aria-pressed={filter === tab.key} className={`rounded-full px-4 py-2 text-sm font-medium transition-colors ${filter === tab.key ? 'bg-red-800 text-white' : 'bg-white text-gray-700 border border-gray-200 hover:bg-gray-50'}`}>{tab.key} ({tab.count})</button>)}</div>
    <section className="space-y-3" aria-label="Placement notifications">{shown.length ? shown.map(item => <article key={item.id} onClick={() => !isRead(item) && markNotificationRead(item.id, currentUser?.id)} className={`cursor-pointer rounded-xl border bg-white p-4 ${isRead(item) ? 'border-gray-200' : 'border-red-300'}`}><div className="flex items-start gap-3"><div className="min-w-0 flex-1"><div className="flex items-start justify-between gap-3"><h2 className="font-semibold text-gray-900">{item.title}</h2>{!isRead(item) && <span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-red-700" aria-label="Unread" />}</div><p className="mt-1 text-sm text-gray-600">{item.message}</p><time className="mt-2 block text-xs text-gray-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}</time></div></div></article>) : <div className="rounded-xl border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-600">No {filter === 'Unread' ? 'unread ' : ''}placement notifications.</div>}</section>
  </div>;
}
