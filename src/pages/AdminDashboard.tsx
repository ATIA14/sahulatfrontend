import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  Receipt,
  RefreshCw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import api from '../api/axios';
import StatusTimeline from '../components/StatusTimeline';
import VerifiedBadge from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';
import { AdminAnalytics, Booking, User } from '../types';

export default function AdminDashboard() {
  const { fetchNotifications } = useAuth();

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [providers, setProviders] = useState<User[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [areaFilter, setAreaFilter] = useState('All');
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [rejectReasons, setRejectReasons] = useState<Record<string, string>>({});
  const [docPreview, setDocPreview] = useState<{
    providerName: string;
    fileName: string;
    url: string;
    mime: string;
  } | null>(null);

  const loadAdminData = useCallback(async () => {
    try {
      const [anaRes, provRes, bookRes] = await Promise.all([
        api.get<{ analytics: AdminAnalytics }>('/admin/analytics'),
        api.get<{ providers: User[] }>('/providers/admin/list'),
        api.get<{ bookings: Booking[] }>('/bookings', {
          params: {
            status: statusFilter,
            category: categoryFilter,
            area: areaFilter,
            search,
          },
        }),
      ]);
      setAnalytics(anaRes.data.analytics);
      setProviders(provRes.data.providers);
      setBookings(bookRes.data.bookings);
    } finally {
      setLoading(false);
    }
  }, [areaFilter, categoryFilter, search, statusFilter]);

  useEffect(() => {
    loadAdminData();
  }, [loadAdminData]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadAdminData(), fetchNotifications()]);
    setRefreshing(false);
  };

  const handleReviewProvider = async (providerId: string, decision: 'approved' | 'rejected') => {
    setFeedback(null);
    try {
      await api.patch(`/providers/admin/${providerId}/review`, {
        decision,
        reason: decision === 'rejected' ? rejectReasons[providerId] || '' : '',
      });
      await Promise.all([loadAdminData(), fetchNotifications()]);
      setFeedback({
        type: 'success',
        text: decision === 'approved' ? 'Provider verified and approved.' : 'Provider application rejected.',
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Review action failed.';
      setFeedback({ type: 'error', text: msg });
    }
  };

  const handleViewDocument = async (prov: User) => {
    try {
      const res = await api.get(`/providers/document/${prov.id}`, {
        responseType: 'blob',
      });
      const blob = res.data as Blob;
      const url = URL.createObjectURL(blob);
      setDocPreview({
        providerName: prov.name,
        fileName: prov.documentOriginalName,
        url,
        mime: blob.type || '',
      });
    } catch {
      setFeedback({ type: 'error', text: 'Unable to load provider verification document.' });
    }
  };

  const closePreview = () => {
    if (docPreview?.url) {
      URL.revokeObjectURL(docPreview.url);
    }
    setDocPreview(null);
  };

  const totalMaxCategory = Math.max(
    1,
    ...(analytics?.byCategory.map((c) => c.count) || [1])
  );
  const totalMaxArea = Math.max(1, ...(analytics?.byArea.map((a) => a.count) || [1]));

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8 animate-page-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Admin Operations Console
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Platform analytics, provider document verification, and booking oversight.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>Refresh Data</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* 4-Column KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Total Bookings</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {analytics?.totals.totalBookings ?? 0}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Simulated Paid Revenue</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-emerald-700">
            PKR {(analytics?.totals.paidRevenue ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Active Dispatch Jobs</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-indigo-700">
            {analytics?.totals.activeBookings ?? 0}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Pending Provider Reviews</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-amber-700">
            {analytics?.providerStats.pending ?? 0}
          </p>
        </div>
      </div>

      {/* Analytics Breakdown: Status, Category, Area */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Bookings by Status</h2>
          {!analytics || analytics.byStatus.length === 0 ? (
            <p className="text-xs text-slate-500">No bookings recorded yet.</p>
          ) : (
            <ul className="space-y-2.5">
              {analytics.byStatus.map((row) => (
                <li key={row.status} className="flex items-center justify-between text-xs">
                  <span className="text-slate-700 font-medium">{row.status}</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {row.count}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Bookings by Category</h2>
          {!analytics || analytics.byCategory.length === 0 ? (
            <p className="text-xs text-slate-500">No category activity yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.byCategory.map((row) => (
                <div key={row.category}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{row.category}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {row.count} · PKR {row.revenue.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${Math.round((row.count / totalMaxCategory) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-slate-900">Bookings by Area</h2>
          {!analytics || analytics.byArea.length === 0 ? (
            <p className="text-xs text-slate-500">No area metrics yet.</p>
          ) : (
            <div className="space-y-3">
              {analytics.byArea.map((row) => (
                <div key={row.area}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-700">{row.area}</span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {row.count} · PKR {row.revenue.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full"
                      style={{ width: `${Math.round((row.count / totalMaxArea) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Provider Verification Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Provider Verification Queue
            </h2>
            <p className="text-xs text-slate-500">
              Inspect submitted documents and approve or decline specialists.
            </p>
          </div>
          <span className="font-mono tabular-nums text-xs text-slate-600">
            {providers.length} total providers
          </span>
        </div>

        {providers.length === 0 ? (
          <p className="px-6 py-8 text-xs text-slate-500 text-center">
            No providers have registered yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Provider</th>
                  <th className="py-3 px-4 font-semibold">Trade & Zone</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold">Document</th>
                  <th className="py-3 px-4 font-semibold text-right">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {providers.map((prov) => (
                  <tr key={prov.id} className="hover:bg-slate-50">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-900">{prov.name}</span>
                        {prov.isVerified && <VerifiedBadge compact />}
                      </div>
                      <span className="text-slate-500">{prov.email}</span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-700">
                      {prov.specialty || 'Not set'} · {prov.area}
                    </td>
                    <td className="py-3.5 px-4 font-semibold capitalize">
                      <span
                        className={
                          prov.verificationStatus === 'approved'
                            ? 'text-emerald-700'
                            : prov.verificationStatus === 'pending'
                            ? 'text-amber-700'
                            : prov.verificationStatus === 'rejected'
                            ? 'text-rose-700'
                            : 'text-slate-500'
                        }
                      >
                        {prov.verificationStatus}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      {prov.documentOriginalName ? (
                        <button
                          type="button"
                          onClick={() => handleViewDocument(prov)}
                          className="inline-flex items-center gap-1 text-indigo-700 font-semibold hover:text-indigo-800"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="truncate max-w-[140px]">{prov.documentOriginalName}</span>
                        </button>
                      ) : (
                        <span className="text-slate-400">None uploaded</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex flex-wrap items-center justify-end gap-2">
                        <input
                          type="text"
                          placeholder="Rejection note..."
                          value={rejectReasons[prov.id] || ''}
                          onChange={(e) =>
                            setRejectReasons((prev) => ({ ...prev, [prov.id]: e.target.value }))
                          }
                          className="w-32 px-2 py-1 text-xs border border-slate-200 rounded bg-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleReviewProvider(prov.id, 'approved')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-emerald-600 rounded hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewProvider(prov.id, 'rejected')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded hover:bg-rose-100"
                        >
                          <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Reject</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Searchable & Filterable Bookings Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            All Platform Bookings ({bookings.length})
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SH-2026 or customer..."
                className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by status"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {['All', 'Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'].map(
                (st) => (
                  <option key={st} value={st}>
                    Status: {st}
                  </option>
                )
              )}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {['All', 'Electrical', 'HVAC & Cooling', 'Plumbing', 'Carpentry', 'Deep Cleaning', 'Painting'].map(
                (cat) => (
                  <option key={cat} value={cat}>
                    Category: {cat}
                  </option>
                )
              )}
            </select>

            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              aria-label="Filter by area"
              className="px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg"
            >
              {['All', 'Gulberg III', 'DHA Phase 5', 'Model Town', 'Johar Town', 'Bahria Town', 'Clifton Block 4'].map(
                (a) => (
                  <option key={a} value={a}>
                    Area: {a}
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="p-6 space-y-3">
            <div className="h-4 w-full rounded skeleton-line" />
            <div className="h-4 w-full rounded skeleton-line" />
          </div>
        ) : bookings.length === 0 ? (
          <p className="px-6 py-8 text-xs text-slate-500 text-center">
            No bookings match the selected filters.
          </p>
        ) : (
          <div className="divide-y divide-slate-100">
            {bookings.map((b) => {
              const isExpanded = expandedBookingId === b.id;
              return (
                <div key={b.id} className="p-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-semibold text-indigo-700">
                          {b.trackingNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{b.category}</span>
                        <span aria-hidden="true">·</span>
                        <span>{b.area}</span>
                        <span aria-hidden="true">·</span>
                        <span>Customer: {b.customerName}</span>
                        {b.providerName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Pro: {b.providerName}</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1 font-display text-sm font-bold text-slate-900">
                        {b.serviceTitle}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                        PKR {b.amount.toLocaleString()}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        {b.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => setExpandedBookingId(isExpanded ? null : b.id)}
                        className="px-3 py-1 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-100"
                      >
                        {isExpanded ? 'Hide History' : 'Timeline'}
                      </button>
                      <Link
                        to={`/receipt/${b.id}`}
                        className="inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 rounded hover:bg-indigo-100"
                      >
                        <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Receipt</span>
                      </Link>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="mt-4 pt-4 border-t border-slate-200">
                      <StatusTimeline currentStatus={b.status} history={b.statusHistory} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Document Preview Modal */}
      {docPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900">
                  {docPreview.providerName} — Verification Document
                </h3>
                <p className="text-xs text-slate-500">{docPreview.fileName}</p>
              </div>
              <button
                type="button"
                onClick={closePreview}
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Close document preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 max-h-[75vh] overflow-auto flex items-center justify-center">
              {docPreview.mime.includes('pdf') ? (
                <iframe
                  src={docPreview.url}
                  title={docPreview.fileName}
                  className="w-full h-[65vh] border border-slate-200 rounded"
                />
              ) : (
                <img
                  src={docPreview.url}
                  alt={docPreview.fileName}
                  className="max-w-full max-h-[65vh] rounded border border-slate-200 object-contain"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
