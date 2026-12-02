import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ChevronLeft, History, Clock, ShieldCheck, CreditCard, CheckCircle2,
  Ban, Loader2, RefreshCw, Printer, ArrowRight, ReceiptText, AlertTriangle,
  Sparkles
} from 'lucide-react';
import { api, formatMoney, formatDateTime, TERMINAL_STATUSES } from '../api';

const STATUS_META = {
  PENDING: {
    label: 'Awaiting staff verification',
    className: 'bg-amber-100 text-amber-800 ring-amber-200',
    Icon: Clock
  },
  VERIFIED: {
    label: 'Verified — proceed to payment',
    className: 'bg-sky-100 text-sky-800 ring-sky-200',
    Icon: ShieldCheck
  },
  PAID: {
    label: 'Paid — awaiting completion',
    className: 'bg-brand-100 text-brand-800 ring-brand-200',
    Icon: CreditCard
  },
  COMPLETED: {
    label: 'Completed',
    className: 'bg-brand-100 text-brand-800 ring-brand-200',
    Icon: CheckCircle2
  },
  REJECTED: {
    label: 'Rejected',
    className: 'bg-rose-100 text-rose-800 ring-rose-200',
    Icon: Ban
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'bg-rose-100 text-rose-800 ring-rose-200',
    Icon: Ban
  },
  EXPIRED: {
    label: 'Reservation expired',
    className: 'bg-slate-200 text-slate-700 ring-slate-300',
    Icon: Clock
  }
};

export default function OrderView({ order, sessionToken, onUpdate, onBack, onHistory, onNewSession }) {
  const [refreshing, setRefreshing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState(null);

  const isTerminal = TERMINAL_STATUSES.includes(order.status);
  const isCompleted = order.status === 'COMPLETED';
  const isRejected = ['REJECTED', 'CANCELLED', 'EXPIRED'].includes(order.status);
  const currency = order.currency || order.shop?.currency || 'INR';
  const meta = STATUS_META[order.status] || STATUS_META.PENDING;
  const items = order.items || [];

  useEffect(() => {
    if (isTerminal) return undefined;
    const timer = setInterval(async () => {
      try {
        const data = await api(`/self-scan/orders/${order.id}`, { sessionToken });
        onUpdate(data.order);
      } catch (err) {
        // Polling errors are non-fatal; the next tick retries.
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [order.id, order.status, isTerminal, sessionToken]);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      const data = await api(`/self-scan/orders/${order.id}`, { sessionToken });
      onUpdate(data.order);
    } catch (err) {
      if (err.status === 401) { onNewSession(); return; }
      setError(err.message);
    } finally {
      setRefreshing(false);
    }
  }

  async function payMock() {
    setPaying(true);
    setError(null);
    try {
      const data = await api(`/self-scan/orders/${order.id}/pay/mock`, {
        method: 'POST',
        sessionToken
      });
      onUpdate(data.order);
    } catch (err) {
      if (err.status === 401) { onNewSession(); return; }
      setError(err.message);
    } finally {
      setPaying(false);
    }
  }

  return (
    <div className="min-h-full bg-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center gap-2 px-4 py-3">
          <button
            type="button"
            onClick={onBack}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100"
            aria-label="Back to shopping"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-slate-900">Order {order.order_no}</p>
            <p className="truncate text-xs text-slate-500">
              {order.branch?.name || order.shop?.name || 'Store'} · {formatDateTime(order.created_at)}
            </p>
          </div>
          <button
            type="button"
            onClick={refresh}
            disabled={refreshing}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100 disabled:opacity-50"
            aria-label="Refresh order"
          >
            {refreshing ? <Loader2 className="h-5 w-5 animate-spin" /> : <RefreshCw className="h-5 w-5" />}
          </button>
          <button
            type="button"
            onClick={onHistory}
            className="rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100"
            aria-label="Purchase history"
          >
            <History className="h-5 w-5" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-md space-y-4 px-4 py-4">
        <div className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold ring-1 ${meta.className}`}>
          <meta.Icon className="h-5 w-5" />
          <span className="flex-1">{meta.label}</span>
          {!isTerminal && <span className="h-2 w-2 animate-pulse rounded-full bg-current" />}
        </div>

        {error && (
          <p className="flex items-start gap-2 rounded-xl bg-rose-50 px-3 py-2.5 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {error}
          </p>
        )}

        {!isTerminal && (
          <section className="rounded-2xl bg-white p-5 text-center shadow-sm ring-1 ring-slate-200">
            <p className="text-sm font-semibold text-slate-800">Show this QR code at the billing counter</p>
            <p className="mt-0.5 text-xs text-slate-500">
              A staff member will scan it to verify and complete your order.
            </p>
            <div className="mx-auto mt-4 w-fit rounded-2xl border border-slate-200 bg-white p-3">
              {order.qrPayload ? (
                <QRCodeSVG value={order.qrPayload} size={208} level="M" includeMargin />
              ) : (
                <div className="flex h-52 w-52 items-center justify-center text-xs text-slate-400">
                  QR unavailable
                </div>
              )}
            </div>
            <p className="mt-3 font-mono text-lg font-bold tracking-wide text-slate-900">{order.order_no}</p>
            <p className="text-xs text-slate-500">Order total</p>
            <p className="text-2xl font-bold text-brand-700">{formatMoney(order.grand_total, currency)}</p>

            {order.verificationSample?.length > 0 && (
              <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-left text-[11px] text-slate-600">
                <p className="font-semibold text-slate-700">Staff may check these items:</p>
                <ul className="mt-1 space-y-0.5">
                  {order.verificationSample.map((sample) => (
                    <li key={sample.productId} className="flex justify-between gap-2">
                      <span className="truncate">{sample.name}</span>
                      <span className="font-mono">× {sample.quantity}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {order.expires_at && (
              <p className="mt-3 text-[11px] text-slate-500">
                Stock reserved until {formatDateTime(order.expires_at)}
              </p>
            )}

            {order.allowMockPayment && order.payment_status !== 'PAID' && (
              <button
                type="button"
                onClick={payMock}
                disabled={paying}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand-400 bg-brand-50 px-4 py-2.5 text-xs font-semibold text-brand-800 disabled:opacity-50"
              >
                {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                Simulate payment (development)
              </button>
            )}
          </section>
        )}

        {isCompleted && (
          <section id="receipt" className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-200">
            <div className="flex items-center gap-2 text-brand-700">
              <ReceiptText className="h-5 w-5" />
              <h2 className="text-base font-bold">Receipt</h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Invoice {order.invoice?.invoice_no || order.invoice_no || '—'}
              {order.invoice?.created_at ? ` · ${formatDateTime(order.invoice.created_at)}` : ''}
            </p>
            <div className="mt-2 text-xs text-slate-500">
              {order.shop?.name}{order.branch?.name ? ` · ${order.branch.name}` : ''}
            </div>

            <ul className="mt-3 divide-y divide-slate-100">
              {items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">{item.product_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatMoney(item.unit_price, currency)} × {item.quantity}
                    </p>
                  </div>
                  <span className="whitespace-nowrap font-semibold text-slate-900">
                    {formatMoney(item.line_total, currency)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatMoney(order.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Tax</span>
                <span>{formatMoney(order.tax_total, currency)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900">
                <span>Total paid</span>
                <span>{formatMoney(order.grand_total, currency)}</span>
              </div>
            </div>

            <p className="mt-3 text-center text-[11px] text-slate-400">Thank you for shopping with us!</p>
          </section>
        )}

        {isRejected && (
          <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
            <div className="flex items-center gap-2 text-rose-700">
              <Ban className="h-5 w-5" />
              <h2 className="text-base font-bold">This order could not be completed</h2>
            </div>
            {order.rejected_reason && (
              <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {order.rejected_reason}
              </p>
            )}
            <p className="mt-2 text-sm text-slate-500">
              {order.status === 'EXPIRED'
                ? 'The stock reservation expired before payment. Your cart is still available — please check out again.'
                : 'No stock was deducted. Your cart is still available — adjust it and check out again.'}
            </p>
          </section>
        )}

        {!isCompleted && items.length > 0 && (
          <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
            <h3 className="mb-2 text-sm font-bold text-slate-800">Order items</h3>
            <ul className="divide-y divide-slate-100">
              {items.map((item) => (
                <li key={item.id} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-800">{item.product_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatMoney(item.unit_price, currency)} × {item.quantity}
                    </p>
                  </div>
                  <span className="whitespace-nowrap font-semibold text-slate-900">
                    {formatMoney(item.line_total, currency)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="space-y-2 pb-6">
          {isCompleted ? (
            <>
              <button
                type="button"
                onClick={() => window.print()}
                className="no-print inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700"
              >
                <Printer className="h-4 w-4" /> Print receipt
              </button>
              <button
                type="button"
                onClick={onNewSession}
                className="no-print inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white"
              >
                <ArrowRight className="h-4 w-4" /> Start a new trip
              </button>
              <button
                type="button"
                onClick={onHistory}
                className="no-print inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600"
              >
                <History className="h-4 w-4" /> Purchase history
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-800 px-4 py-3 text-sm font-semibold text-white"
            >
              <ChevronLeft className="h-4 w-4" /> Back to shopping
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
