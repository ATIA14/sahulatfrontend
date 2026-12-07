import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Wallet,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import api from '../api/axios';
import StatusTimeline from '../components/StatusTimeline';
import VerifiedBadge from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';
import { Booking, ServiceItem, Transaction, VerifiedProvider } from '../types';

const STATUS_FILTERS = [
  'All',
  'Requested',
  'Accepted',
  'On the way',
  'In Progress',
  'Completed',
  'Cancelled',
];

export default function CustomerDashboard() {
  const { user, updateWalletBalance, fetchNotifications } = useAuth();

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [areas, setAreas] = useState<string[]>([]);
  const [providers, setProviders] = useState<VerifiedProvider[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Booking form state
  const [serviceId, setServiceId] = useState('');
  const [area, setArea] = useState(user?.area || 'Gulberg III');
  const [providerId, setProviderId] = useState('');
  const [address, setAddress] = useState('');
  const [scheduledAt, setScheduledAt] = useState(() => {
    const dt = new Date(Date.now() + 2 * 3600 * 1000);
    return dt.toISOString().slice(0, 16);
  });
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);

  // Filters & feedback
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedBookingId, setExpandedBookingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Wallet top-up & idempotent payment keys per booking
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('5000');
  const [topUpBusy, setTopUpBusy] = useState(false);
  const [payingBookingId, setPayingBookingId] = useState<string | null>(null);
  const paymentKeysRef = useRef<Record<string, string>>({});

  const loadAll = useCallback(async () => {
    try {
      const [svcRes, provRes, bookRes, txRes] = await Promise.all([
        api.get<{ services: ServiceItem[]; areas: string[] }>('/bookings/services'),
        api.get<{ providers: VerifiedProvider[] }>('/providers/verified'),
        api.get<{ bookings: Booking[] }>('/bookings'),
        api.get<{ transactions: Transaction[] }>('/wallet/transactions'),
      ]);
      setServices(svcRes.data.services);
      setAreas(svcRes.data.areas);
      setProviders(provRes.data.providers);
      setBookings(bookRes.data.bookings);
      setTransactions(txRes.data.transactions);
      if (svcRes.data.services.length > 0 && !serviceId) {
        setServiceId(svcRes.data.services[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [serviceId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadAll(), fetchNotifications()]);
    setRefreshing(false);
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setCreating(true);
    try {
      const { data } = await api.post<{ booking: Booking }>('/bookings', {
        serviceId,
        area,
        providerId: providerId || undefined,
        address,
        scheduledAt,
        notes,
      });
      setBookings((prev) => [data.booking, ...prev]);
      setAddress('');
      setNotes('');
      setExpandedBookingId(data.booking.id);
      setFeedback({
        type: 'success',
        text: `Booking ${data.booking.trackingNumber} created. Pay using your Sahulat Wallet below.`,
      });
      await fetchNotifications();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Could not create booking.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setCreating(false);
    }
  };

  const handlePayWithWallet = async (booking: Booking) => {
    setFeedback(null);
    setPayingBookingId(booking.id);

    if (!paymentKeysRef.current[booking.id]) {
      paymentKeysRef.current[booking.id] = uuidv4();
    }
    const idempotencyKey = paymentKeysRef.current[booking.id];

    try {
      const { data } = await api.post<{
        idempotentReplay: boolean;
        walletBalance: number;
        transaction: Transaction;
      }>('/wallet/pay', {
        bookingId: booking.id,
        idempotencyKey,
      });

      updateWalletBalance(data.walletBalance);
      await Promise.all([loadAll(), fetchNotifications()]);
      setFeedback({
        type: 'success',
        text: data.idempotentReplay
          ? `Idempotent check: Receipt ${data.transaction.receiptNumber} already settled — no duplicate charge.`
          : `Payment confirmed for ${booking.trackingNumber}. Receipt ${data.transaction.receiptNumber} generated.`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Wallet payment failed.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setPayingBookingId(null);
    }
  };

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setTopUpBusy(true);
    try {
      const { data } = await api.post<{ walletBalance: number }>('/wallet/topup', {
        amount: Number(topUpAmount),
        idempotencyKey: uuidv4(),
      });
      updateWalletBalance(data.walletBalance);
      setTopUpOpen(false);
      await loadAll();
      setFeedback({
        type: 'success',
        text: `Added PKR ${Number(topUpAmount).toLocaleString()} to your simulated Sahulat Wallet.`,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Top-up failed.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setTopUpBusy(false);
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    setFeedback(null);
    try {
      await api.patch(`/bookings/${bookingId}/status`, {
        status: 'Cancelled',
        note: 'Cancelled by customer',
      });
      await Promise.all([loadAll(), fetchNotifications()]);
      setFeedback({ type: 'success', text: 'Booking cancelled and recorded in history.' });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        'Unable to cancel booking.';
      setFeedback({ type: 'error', text: msg });
    }
  };

  const filteredBookings = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'All' || b.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.trackingNumber.toLowerCase().includes(q) ||
      b.serviceTitle.toLowerCase().includes(q) ||
      b.area.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  const activeCount = bookings.filter((b) => !['Completed', 'Cancelled'].includes(b.status)).length;
  const completedCount = bookings.filter((b) => b.status === 'Completed').length;
  const totalSpent = bookings
    .filter((b) => b.paymentStatus === 'paid')
    .reduce((sum, b) => sum + b.amount, 0);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 space-y-8 animate-page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Customer Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user?.name} · {user?.area} · Book verified pros and track service progress
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setTopUpOpen(!topUpOpen)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 transition-colors whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add Wallet Funds</span>
          </button>
          <button
            type="button"
            onClick={handleManualRefresh}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* 4-Column KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Wallet Balance</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-emerald-700">
            PKR {(user?.walletBalance ?? 0).toLocaleString()}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Active Bookings</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {activeCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Completed Jobs</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-slate-900">
            {completedCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <span className="text-xs font-medium text-slate-500">Total Paid</span>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-indigo-700">
            PKR {totalSpent.toLocaleString()}
          </p>
        </div>
      </div>

      {topUpOpen && (
        <form
          onSubmit={handleTopUp}
          className="bg-white border border-indigo-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-end gap-4"
        >
          <div className="flex-1">
            <label htmlFor="topup-amt" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Simulated Wallet Top-Up Amount (PKR 100 – 50,000)
            </label>
            <input
              id="topup-amt"
              type="number"
              min={100}
              max={50000}
              required
              value={topUpAmount}
              onChange={(e) => setTopUpAmount(e.target.value)}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={topUpBusy}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-60 whitespace-nowrap"
            >
              {topUpBusy ? 'Processing...' : 'Confirm Top-Up'}
            </button>
            <button
              type="button"
              onClick={() => setTopUpOpen(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 whitespace-nowrap"
            >
              Cancel
            </button>
          </div>
        </form>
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

      {/* Main Split: Booking Composer + Bookings Tracker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: New Booking Form */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Plus className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <span>Request a Service</span>
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Generates an automatic tracking number and immutable timeline.
          </p>

          <form onSubmit={handleCreateBooking} className="mt-5 space-y-4">
            <div>
              <label htmlFor="bk-service" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Service
              </label>
              <select
                id="bk-service"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} — PKR {s.basePrice.toLocaleString()}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              <div>
                <label htmlFor="bk-area" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Neighborhood Zone
                </label>
                <select
                  id="bk-area"
                  value={area}
                  onChange={(e) => setArea(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {areas.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="bk-provider" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Verified Provider (Optional)
                </label>
                <select
                  id="bk-provider"
                  value={providerId}
                  onChange={(e) => setProviderId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="">Open Dispatch (First Verified Pro)</option>
                  {providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.specialty} ({p.area})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="bk-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Street Address
              </label>
              <input
                id="bk-address"
                type="text"
                required
                minLength={5}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House 42-B, Street 7, Block K"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="bk-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Preferred Date & Time
              </label>
              <input
                id="bk-date"
                type="datetime-local"
                required
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label htmlFor="bk-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Issue Notes (Optional)
              </label>
              <textarea
                id="bk-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Gate instructions or symptom details..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <button
              type="submit"
              disabled={creating || services.length === 0}
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
            >
              {creating ? 'Dispatching...' : 'Confirm Service Booking'}
            </button>
          </form>
        </section>

        {/* Right: Bookings List */}
        <section className="lg:col-span-8 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by tracking # (SH-2026-...) or service..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:bg-white"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {STATUS_FILTERS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                  <div className="h-4 w-1/3 rounded skeleton-line" />
                  <div className="h-3 w-2/3 rounded skeleton-line" />
                  <div className="h-2 w-full rounded skeleton-line" />
                </div>
              ))}
            </div>
          ) : filteredBookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">No bookings match this view</p>
              <p className="mt-1 text-xs text-slate-600">
                Use the Request a Service form to book your first home technician.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredBookings.map((booking) => {
                const isExpanded = expandedBookingId === booking.id;
                return (
                  <article
                    key={booking.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-semibold text-indigo-700">
                            {booking.trackingNumber}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{booking.category}</span>
                          <span aria-hidden="true">·</span>
                          <span>{booking.area}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {new Date(booking.scheduledAt).toLocaleString()}
                          </span>
                        </div>

                        <h3 className="mt-1 font-display text-lg font-bold text-slate-900">
                          {booking.serviceTitle}
                        </h3>

                        <p className="mt-1 text-xs text-slate-600">
                          Address: {booking.address}
                          {booking.providerName && (
                            <>
                              {' · '}Provider: <strong className="text-slate-900">{booking.providerName}</strong>{' '}
                              {Boolean(booking.providerVerified) && <VerifiedBadge compact />}
                            </>
                          )}
                        </p>
                      </div>

                      <div className="sm:text-right shrink-0">
                        <p className="font-mono tabular-nums text-lg font-bold text-slate-900">
                          PKR {booking.amount.toLocaleString()}
                        </p>
                        <span
                          className={`text-xs font-semibold ${
                            booking.paymentStatus === 'paid' ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {booking.paymentStatus === 'paid' ? 'Paid via Wallet' : 'Payment Pending'}
                        </span>
                      </div>
                    </div>

                    <StatusTimeline
                      currentStatus={booking.status}
                      history={booking.statusHistory}
                      compact={!isExpanded}
                    />

                    <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setExpandedBookingId(isExpanded ? null : booking.id)}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Hide Audit Log</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>View Audit Log ({booking.statusHistory.length})</span>
                          </>
                        )}
                      </button>

                      <div className="flex flex-wrap items-center gap-2">
                        {booking.paymentStatus === 'unpaid' && booking.status !== 'Cancelled' && (
                          <button
                            type="button"
                            disabled={payingBookingId === booking.id}
                            onClick={() => handlePayWithWallet(booking)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                          >
                            <CreditCard className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {payingBookingId === booking.id ? 'Processing...' : 'Pay with Wallet'}
                            </span>
                          </button>
                        )}

                        <Link
                          to={`/receipt/${booking.id}`}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
                        >
                          <Receipt className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Receipt</span>
                        </Link>

                        {['Requested', 'Accepted'].includes(booking.status) && (
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(booking.id)}
                            className="px-3 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 rounded-lg hover:bg-rose-100 transition-colors"
                          >
                            Cancel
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

      {/* Wallet Transactions Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-slate-900">
            Wallet Ledger & Idempotency Records
          </h2>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {transactions.length} entries
          </span>
        </div>

        {transactions.length === 0 ? (
          <p className="px-6 py-8 text-xs text-slate-500 text-center">
            No wallet transactions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">Receipt #</th>
                  <th className="py-3 px-4 font-semibold">Type</th>
                  <th className="py-3 px-4 font-semibold">Booking</th>
                  <th className="py-3 px-4 font-semibold">Idempotency Key</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                  <th className="py-3 px-4 font-semibold text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono tabular-nums font-semibold text-slate-900">
                      {tx.receiptNumber}
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-700">{tx.type}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-indigo-700">
                      {tx.trackingNumber || 'Wallet Top-up'}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500 truncate max-w-[180px]">
                      {tx.idempotencyKey}
                    </td>
                    <td
                      className={`py-3 px-4 font-mono tabular-nums font-semibold text-right ${
                        tx.type === 'topup' ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {tx.type === 'topup' ? '+' : '-'}PKR {tx.amount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-500 text-right">
                      {new Date(tx.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
