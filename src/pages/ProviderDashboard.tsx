import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, CheckCircle2, Receipt, RefreshCw, ShieldAlert } from 'lucide-react';
import api from '../api/axios';
import StatusTimeline from '../components/StatusTimeline';
import VerifiedBadge from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';
import { Booking, BookingStatus } from '../types';

const NEXT_STATUS: Partial<Record<BookingStatus, BookingStatus>> = {
  Accepted: 'On the way',
  'On the way': 'In Progress',
  'In Progress': 'Completed',
};

export default function ProviderDashboard() {
  const { user, refreshUser, fetchNotifications } = useAuth();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadBookings = useCallback(async () => {
    try {
      const { data } = await api.get<{ bookings: Booking[] }>('/bookings');
      setBookings(data.bookings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.all([refreshUser(), loadBookings(), fetchNotifications()]);
    setRefreshing(false);
  };

  const handleStatusChange = async (bookingId: string, nextStatus: BookingStatus) => {
    setFeedback(null);
    setUpdatingId(bookingId);
    try {
      const { data } = await api.patch<{ booking: Booking }>(`/bookings/${bookingId}/status`, {
        status: nextStatus,
      });
      await Promise.all([loadBookings(), fetchNotifications()]);
      setFeedback({
        type: 'success',
        text: `Booking ${data.booking.trackingNumber} updated to "${nextStatus}".`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not update booking status.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setUpdatingId(null);
    }
  };

  const openJobs = bookings.filter((b) => b.status === 'Requested' && !b.providerId);
  const myJobs = bookings.filter((b) => b.providerId === user?.id);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8 animate-page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              Provider Dispatch
            </h1>
            {user?.isVerified && <VerifiedBadge />}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {user?.name} · {user?.specialty || 'Trade Specialist'} · {user?.area}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Link
            to="/provider/apply"
            className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            Verification Docs
          </Link>
          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Verification Gate Banner */}
      {!user?.isVerified && (
        <div className="bg-white border border-amber-300 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            {user?.verificationStatus === 'pending' ? (
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900">
                {user?.verificationStatus === 'pending'
                  ? 'Verification Pending Admin Review'
                  : user?.verificationStatus === 'rejected'
                  ? 'Verification Application Declined'
                  : 'Complete Verification to Accept Customer Bookings'}
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {user?.verificationStatus === 'pending'
                  ? `Your document (${user.documentOriginalName}) is in the Admin review queue. Once approved, open customer requests will unlock automatically.`
                  : user?.verificationStatus === 'rejected'
                  ? user.rejectionReason || 'Please upload updated credentials for review.'
                  : 'Upload your CNIC or trade license to receive your Verified Pro badge.'}
              </p>
            </div>
          </div>

          <Link
            to="/provider/apply"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 whitespace-nowrap shrink-0"
          >
            <span>{user?.verificationStatus === 'pending' ? 'Update Document' : 'Upload Documents'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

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

      {/* Open Dispatch Pool */}
      {user?.isVerified && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-slate-900">
              Open Dispatch Requests ({openJobs.length})
            </h2>
            <span className="text-xs text-slate-500">Available for Verified Pros</span>
          </div>

          {openJobs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-600">
              No unassigned customer requests right now. Click Refresh to poll for new jobs.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {openJobs.map((job) => (
                <div
                  key={job.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-mono tabular-nums font-semibold text-indigo-700">
                        {job.trackingNumber}
                      </span>
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        PKR {job.amount.toLocaleString()}
                      </span>
                    </div>
                    <h3 className="mt-1 font-display text-base font-bold text-slate-900">
                      {job.serviceTitle}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600">
                      {job.category} · {job.area} · {job.address}
                    </p>
                    <p className="mt-1 font-mono tabular-nums text-[11px] text-slate-500">
                      Scheduled: {new Date(job.scheduledAt).toLocaleString()}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={updatingId === job.id}
                    onClick={() => handleStatusChange(job.id, 'Accepted')}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-4 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{updatingId === job.id ? 'Accepting...' : 'Accept Job'}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* My Assigned Jobs */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-bold text-slate-900">
          Assigned Jobs ({myJobs.length})
        </h2>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="h-4 w-1/3 rounded skeleton-line" />
            <div className="h-3 w-full rounded skeleton-line" />
          </div>
        ) : myJobs.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600">
            No assigned jobs yet. Accept an open request above or wait for direct customer dispatch.
          </div>
        ) : (
          <div className="space-y-4">
            {myJobs.map((job) => {
              const nextStep = NEXT_STATUS[job.status];
              return (
                <article
                  key={job.id}
                  className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono tabular-nums font-semibold text-indigo-700">
                          {job.trackingNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{job.area}</span>
                        <span aria-hidden="true">·</span>
                        <span>Customer: {job.customerName}</span>
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                        {job.serviceTitle}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        Address: {job.address}
                        {job.customerPhone ? ` · Phone: ${job.customerPhone}` : ''}
                      </p>
                      {job.notes && (
                        <p className="mt-1 text-xs text-slate-500">Note: {job.notes}</p>
                      )}
                    </div>

                    <div className="sm:text-right shrink-0">
                      <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                        PKR {job.amount.toLocaleString()}
                      </p>
                      <span
                        className={`text-xs font-semibold ${
                          job.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {job.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'}
                      </span>
                    </div>
                  </div>

                  <StatusTimeline currentStatus={job.status} history={job.statusHistory} />

                  <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                    <Link
                      to={`/receipt/${job.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
                    >
                      <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>View Receipt</span>
                    </Link>

                    <div className="flex flex-wrap items-center gap-2">
                      {job.status === 'Requested' && user?.isVerified && (
                        <button
                          type="button"
                          disabled={updatingId === job.id}
                          onClick={() => handleStatusChange(job.id, 'Accepted')}
                          className="px-4 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60"
                        >
                          Accept Assigned Job
                        </button>
                      )}

                      {nextStep && (
                        <button
                          type="button"
                          disabled={updatingId === job.id}
                          onClick={() => handleStatusChange(job.id, nextStep)}
                          className="px-4 py-1.5 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
                        >
                          {updatingId === job.id ? 'Updating...' : `Mark "${nextStep}"`}
                        </button>
                      )}

                      {['Requested', 'Accepted', 'On the way'].includes(job.status) && (
                        <button
                          type="button"
                          disabled={updatingId === job.id}
                          onClick={() => handleStatusChange(job.id, 'Cancelled')}
                          className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg hover:bg-rose-100"
                        >
                          Cancel Job
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
