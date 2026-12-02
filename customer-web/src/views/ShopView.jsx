import { useEffect, useRef, useState } from 'react';
import {
  Minus, Plus, Trash2, History, LogOut, ShoppingCart, ArrowRight,
  Loader2, AlertTriangle, CheckCircle2, Info, X, Package, ScanLine,
  Clock, ReceiptText
} from 'lucide-react';
import { api, formatMoney, formatDateTime, newRequestId } from '../api';
import ScannerPanel from '../components/ScannerPanel';

export default function ShopView({
  session,
  sessionToken,
  onCartChange,
  onCheckout,
  onOpenOrder,
  onHistory,
  onLogout,
  onNewSession,
  refreshSession
}) {
  const [scanBusy, setScanBusy] = useState(false);
  const [updatingId, setUpdatingId] = useState(null);
  const [checkingOut, setCheckingOut] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const cart = session.cart;
  const currency = session.shop?.currency || cart?.currency || 'INR';
  const items = cart?.items || [];
  const activeOrder = session.currentOrder
    && !['COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'].includes(session.currentOrder.status)
    ? session.currentOrder
    : null;

  function showToast(type, message) {
    setToast({ type, message });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }

  function handleApiError(err) {
    if (err.status === 401) {
      onLogout();
      return;
    }
    showToast('error', err.message);
  }

  async function handleScan(code) {
    if (scanBusy) return;
    setScanBusy(true);
    try {
      const data = await api(`/self-scan/sessions/${session.id}/scan`, {
        method: 'POST',
        body: { code, requestId: newRequestId() },
        sessionToken
      });
      onCartChange(data.cart);
      if (data.duplicate || data.duplicateRequest) {
        showToast('info', data.message || 'This item was just scanned. Use + to add more.');
      } else if (data.product) {
        showToast('ok', `${data.product.name} added`);
      }
    } catch (err) {
      handleApiError(err);
    } finally {
      setScanBusy(false);
    }
  }

  async function setQuantity(item, quantity) {
    if (quantity < 0 || updatingId) return;
    if (item.quantity === quantity) return;
    setUpdatingId(item.productId);
    try {
      const data = await api(`/self-scan/sessions/${session.id}/items/${item.productId}`, {
        method: 'PATCH',
        body: { quantity, requestId: newRequestId() },
        sessionToken
      });
      onCartChange(data.cart);
    } catch (err) {
      handleApiError(err);
    } finally {
      setUpdatingId(null);
    }
  }

  async function removeItem(item) {
    if (updatingId) return;
    setUpdatingId(item.productId);
    try {
      const data = await api(`/self-scan/sessions/${session.id}/items/${item.productId}`, {
        method: 'DELETE',
        sessionToken
      });
      onCartChange(data.cart);
      showToast('info', `${item.name} removed`);
    } catch (err) {
      handleApiError(err);
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleCheckout() {
    if (checkingOut || !items.length) return;
    setCheckingOut(true);
    try {
      const data = await api(`/self-scan/sessions/${session.id}/checkout`, {
        method: 'POST',
        body: { requestId: newRequestId() },
        sessionToken
      });
      onCheckout(data.order);
    } catch (err) {
      handleApiError(err);
      if (err.status === 409) refreshSession?.();
    } finally {
      setCheckingOut(false);
    }
  }

  const header = (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-md items-center gap-3 px-4 py-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-700 text-white">
          <ScanLine className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-slate-900">{session.shop?.name || 'SmartStock'}</p>
          <p className="truncate text-xs text-slate-500">
            {session.branch?.name || 'Branch'} · {session.customerName || session.mobile}
          </p>
        </div>
        <button
          type="button"
          onClick={onHistory}
          title="Purchase history"
          className="rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100"
        >
          <History className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onLogout}
          title="Sign out"
          className="rounded-xl border border-slate-200 p-2 text-slate-600 active:bg-slate-100"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </div>
    </header>
  );

  const toastView = toast && (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4">
      <div
        className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-xl px-3 py-2.5 text-sm shadow-lg ring-1 ${
          toast.type === 'error'
            ? 'bg-rose-50 text-rose-800 ring-rose-200'
            : toast.type === 'info'
              ? 'bg-sky-50 text-sky-800 ring-sky-200'
              : 'bg-brand-50 text-brand-800 ring-brand-200'
        }`}
      >
        {toast.type === 'error'
          ? <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          : toast.type === 'info'
            ? <Info className="mt-0.5 h-4 w-4 flex-shrink-0" />
            : <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0" />}
        <span className="flex-1">{toast.message}</span>
        <button type="button" onClick={() => setToast(null)} className="opacity-60">
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );

  if (session.status !== 'ACTIVE') {
    return (
      <div className="min-h-full bg-slate-100">
        {header}
        {toastView}
        <main className="mx-auto max-w-md px-4 py-8">
          <div className="rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-200">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-700">
              <ReceiptText className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-slate-900">This shopping trip is complete</h2>
            <p className="mt-1 text-sm text-slate-500">
              Thanks for shopping with us. Start a new trip whenever you are ready.
            </p>
            {session.currentOrder && (
              <button
                type="button"
                onClick={() => onOpenOrder(session.currentOrder)}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-brand-600 px-4 py-3 text-sm font-semibold text-brand-700"
              >
                <ReceiptText className="h-4 w-4" /> View receipt
              </button>
            )}
            <button
              type="button"
              onClick={onNewSession}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white"
            >
              <ArrowRight className="h-4 w-4" /> Start a new trip
            </button>
            <button
              type="button"
              onClick={onHistory}
              className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold text-slate-600"
            >
              <History className="h-4 w-4" /> Purchase history
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (activeOrder) {
    return (
      <div className="min-h-full bg-slate-100">
        {header}
        {toastView}
        <main className="mx-auto max-w-md space-y-4 px-4 py-6">
          <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-brand-200">
            <div className="flex items-center gap-2 text-brand-700">
              <Clock className="h-5 w-5" />
              <h2 className="text-base font-bold">Order awaiting staff verification</h2>
            </div>
            <p className="mt-3 text-sm text-slate-500">Order number</p>
            <p className="font-mono text-lg font-bold text-slate-900">{activeOrder.order_no}</p>
            <div className="mt-3 flex items-end justify-between">
              <div>
                <p className="text-xs text-slate-500">{activeOrder.items?.length || 0} item(s)</p>
                <p className="text-xs text-slate-500">
                  Reserved until {formatDateTime(activeOrder.expires_at)}
                </p>
              </div>
              <p className="text-xl font-bold text-brand-700">
                {formatMoney(activeOrder.grand_total, activeOrder.currency || currency)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenOrder(activeOrder)}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white"
            >
              <ReceiptText className="h-4 w-4" /> View order &amp; QR code
            </button>
          </div>
          <p className="px-2 text-center text-xs text-slate-500">
            Show the QR code to a billing staff member. You can continue scanning after this order is completed or rejected.
          </p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-slate-100 pb-36">
      {header}
      {toastView}

      <main className="mx-auto max-w-md space-y-4 px-4 py-4">
        <ScannerPanel onScan={handleScan} busy={scanBusy} />

        <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
          <div className="mb-1 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
              <ShoppingCart className="h-4 w-4 text-brand-700" /> Your cart
              <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700">
                {cart?.totalUnits || 0} unit(s)
              </span>
            </h2>
            {items.length > 0 && (
              <button
                type="button"
                onClick={onHistory}
                className="text-[11px] font-semibold text-brand-700"
              >
                History
              </button>
            )}
          </div>

          {cart?.priceChanges > 0 && (
            <p className="mb-2 flex items-start gap-1.5 rounded-lg bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
              Some prices changed since you added them. The latest prices are shown below.
            </p>
          )}

          {items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <Package className="h-7 w-7" />
              </div>
              <p className="text-sm font-medium text-slate-600">Your cart is empty</p>
              <p className="max-w-[16rem] text-xs text-slate-400">
                Scan a product barcode with the camera, or enter the barcode manually.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => (
                <li key={item.productId} className="py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{item.name}</p>
                      <p className="truncate text-[11px] text-slate-500">
                        {[item.brand, item.variant].filter(Boolean).join(' · ') || item.sku || item.barcode}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {formatMoney(item.unitPrice, currency)} each
                        {item.availableStock !== undefined ? ` · ${item.availableStock} in stock` : ''}
                      </p>
                      {item.priceChanged && (
                        <p className="text-[11px] text-amber-600">
                          Was {formatMoney(item.previousUnitPrice, currency)}
                        </p>
                      )}
                    </div>
                    <p className="whitespace-nowrap text-sm font-bold text-slate-900">
                      {formatMoney(item.lineTotal, currency)}
                    </p>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <div className="flex items-center rounded-xl border border-slate-200">
                      <button
                        type="button"
                        onClick={() => setQuantity(item, item.quantity - 1)}
                        disabled={updatingId === item.productId}
                        className="p-2 text-slate-600 disabled:opacity-40"
                        aria-label={`Reduce ${item.name}`}
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold">
                        {updatingId === item.productId ? '…' : item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuantity(item, item.quantity + 1)}
                        disabled={updatingId === item.productId}
                        className="p-2 text-slate-600 disabled:opacity-40"
                        aria-label={`Add another ${item.name}`}
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeItem(item)}
                      disabled={updatingId === item.productId}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {items.length > 0 && (
            <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatMoney(cart.subtotal, currency)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Tax</span>
                <span>{formatMoney(cart.taxTotal, currency)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-slate-900">
                <span>Total</span>
                <span>{formatMoney(cart.grandTotal, currency)}</span>
              </div>
            </div>
          )}
        </section>
      </main>

      <div className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-4 pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-md items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] text-slate-500">{cart?.totalUnits || 0} unit(s)</p>
            <p className="text-lg font-bold text-slate-900">
              {formatMoney(cart?.grandTotal || 0, currency)}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCheckout}
            disabled={checkingOut || !items.length}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-900/20 disabled:opacity-50"
          >
            {checkingOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            Review &amp; checkout
          </button>
        </div>
      </div>
    </div>
  );
}
