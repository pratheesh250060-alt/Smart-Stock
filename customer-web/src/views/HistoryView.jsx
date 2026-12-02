import { useEffect, useState } from 'react';
import {
  ChevronLeft, ReceiptText, Loader2, AlertTriangle, PackageOpen, RefreshCw
} from 'lucide-react';
import { api, formatMoney, formatDateTime } from '../api';

const STATUS_STYLES = {
  PENDING: 'bg-amber-100 text-amber-800',
  VERIFIED: 'bg-sky-100 text-sky-800',
  PAID: 'bg-brand-100 text-brand-800',
  COMPLETED: 'bg-brand-100 text-brand-800',
  REJECTED: 'bg-rose-100 text-rose-800',
  CANCELLED: 'bg-rose-100 text-rose-800',
  EXPIRED: 'bg-slate-200 text-slate-700'
};

export default function HistoryView({ sessionToken, onBack }) {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await api('/self-scan/history', { sessionToken });
      setOrders(data.orders || []);
    } catch (err) {
      if (err.status === 401) { onBack(); return; }
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [sessionToken]);

  return (
    <div className="min-h-full bg-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center gap-2 px-4 py-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100"
            aria-label="Back"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">Purchase history</p>
            <p className="text-xs text-slate-500">Your recent self-scan orders</p>
          </div>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100 disabled:opacity-50"
            aria-label="Refresh"
          >
            {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <RefreshCw className="h-5 w-5" />}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-3 px-4 py-4">
        {error && (
          <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {error}
          </p>
        )}

        {loading && orders.length === 0 && (
          <div className="flex flex-col items-center gap-3 py-16 text-slate-500">
            <Loader2 className="h-8 w-8 animate-spin" />
            <p className="text-sm">Loading your orders…</p>
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div className="flex flex-col items-center gap-2 rounded-2xl bg-white py-14 text-center shadow-sm ring-1 ring-slate-200">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <PackageOpen className="h-7 w-7" />
            </div>
            <p className="text-sm font-semibold text-slate-700">No orders yet</p>
            <p className="max-w-[16rem] text-xs text-slate-400">
              Completed self-scan orders will appear here.
            </p>
          </div>
        )}

        {orders.map((order) => {
          const badge = STATUS_STYLES[order.status] || 'bg-slate-200 text-slate-700';
          return (
            <article
              key={order.id}
              className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-mono text-sm font-bold text-slate-900">{order.order_no}</p>
                  <p className="text-[11px] text-slate-500">{formatDateTime(order.created_at)}</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ${badge}`}>
                  {order.status}
                </span>
              </div>

              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="text-xs text-slate-500">
                  <p className="flex items-center gap-1">
                    <ReceiptText className="h-3.5 w-3.5" />
                    {order.invoice_no ? `Invoice ${order.invoice_no}` : 'No invoice'}
                  </p>
                  <p className="mt-0.5">{order.item_count || 0} line item(s)</p>
                </div>
                <p className="text-lg font-bold text-slate-900">
                  {formatMoney(order.grand_total, order.currency)}
                </p>
              </div>

              {order.rejected_reason && (
                <p className="mt-2 rounded-lg bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
                  {order.rejected_reason}
                </p>
              )}
            </article>
          );
        })}
      </main>
    </div>
  );
}
