import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Printer } from 'lucide-react';
import api from '../api/axios';
import VerifiedBadge from '../components/VerifiedBadge';
import { useAuth } from '../context/AuthContext';
import { getHomePathForRole } from '../components/ProtectedRoute';
import { Booking, Transaction } from '../types';

interface ReceiptPayload {
  booking: Booking & {
    customerEmail?: string;
    providerSpecialty?: string;
  };
  transaction: Transaction | null;
}

export default function BookingReceipt() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const { user } = useAuth();
  const [data, setData] = useState<ReceiptPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!bookingId) return;
    api
      .get<{ receipt: ReceiptPayload }>(`/wallet/receipt/${bookingId}`)
      .then((res) => setData(res.data.receipt))
      .catch((err: unknown) => {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Receipt could not be loaded.';
        setError(msg);
      })
      .finally(() => setLoading(false));
  }, [bookingId]);

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
          <div className="h-6 w-1/2 rounded skeleton-line" />
          <div className="h-4 w-full rounded skeleton-line" />
          <div className="h-4 w-2/3 rounded skeleton-line" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
          <p className="text-sm font-semibold text-rose-700">{error || 'Receipt not found.'}</p>
          <Link
            to={user ? getHomePathForRole(user.role) : '/'}
            className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  const { booking, transaction } = data;

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 animate-page-enter">
      <div className="mb-4 flex items-center justify-between no-print">
        <Link
          to={user ? getHomePathForRole(user.role) : '/'}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Print Receipt</span>
        </button>
      </div>

      <article className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="font-display text-xl font-extrabold text-slate-900">Sahulat Services</p>
            <p className="mt-1 text-xs text-slate-500">
              Official Service & Wallet Payment Receipt
            </p>
          </div>
          <div className="sm:text-right">
            <p className="font-mono tabular-nums text-sm font-bold text-indigo-700">
              {transaction ? transaction.receiptNumber : 'UNPAID-DRAFT'}
            </p>
            <p className="mt-0.5 font-mono tabular-nums text-xs text-slate-500">
              Tracking: {booking.trackingNumber}
            </p>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div>
              <span className="text-slate-500 block mb-1">Customer</span>
              <p className="font-semibold text-slate-900">{booking.customerName}</p>
              {booking.customerEmail && <p className="text-slate-600">{booking.customerEmail}</p>}
              <p className="text-slate-600 mt-1">
                {booking.address}, {booking.area}
              </p>
            </div>

            <div>
              <span className="text-slate-500 block mb-1">Service Provider</span>
              {booking.providerName ? (
                <>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">{booking.providerName}</span>
                    {Boolean(booking.providerVerified) && <VerifiedBadge compact />}
                  </div>
                  <p className="text-slate-600">{booking.providerSpecialty || booking.category}</p>
                </>
              ) : (
                <p className="text-slate-600">Open dispatch queue</p>
              )}
              <p className="text-slate-500 font-mono tabular-nums mt-1">
                Scheduled: {new Date(booking.scheduledAt).toLocaleString()}
              </p>
            </div>
          </div>

          {/* Line Item */}
          <div className="border-t border-b border-slate-200 py-4">
            <div className="flex items-center justify-between text-sm">
              <div>
                <p className="font-semibold text-slate-900">{booking.serviceTitle}</p>
                <p className="text-xs text-slate-500">
                  {booking.category} · Status: {booking.status}
                </p>
              </div>
              <p className="font-mono tabular-nums font-bold text-slate-900">
                PKR {booking.amount.toLocaleString()}
              </p>
            </div>
          </div>

          {/* Payment Summary */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="text-xs space-y-1">
              {transaction ? (
                <>
                  <p className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>Paid via Simulated Sahulat Wallet</span>
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">
                    Idempotency Key: {transaction.idempotencyKey}
                  </p>
                  <p className="font-mono tabular-nums text-[11px] text-slate-500">
                    Settled: {new Date(transaction.createdAt).toLocaleString()}
                  </p>
                </>
              ) : (
                <p className="font-semibold text-amber-700">
                  Payment Status: Unpaid (pay from Customer Dashboard)
                </p>
              )}
            </div>

            <div className="sm:text-right">
              <span className="text-xs text-slate-500 block">Total Amount</span>
              <span className="font-mono tabular-nums text-2xl font-extrabold text-slate-900">
                PKR {booking.amount.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Immutable Status Audit Trail */}
          {booking.statusHistory && booking.statusHistory.length > 0 && (
            <div className="pt-4 border-t border-slate-200">
              <h2 className="text-xs font-semibold text-slate-700 mb-2">
                Immutable Status Audit Log
              </h2>
              <ul className="space-y-1.5 text-xs">
                {booking.statusHistory.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-2 text-slate-600">
                    <span>
                      <strong className="text-slate-900">{h.status}</strong> · {h.updatedByName} ({h.updatedByRole})
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500">
                      {new Date(h.timestamp).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </article>
    </div>
  );
}
