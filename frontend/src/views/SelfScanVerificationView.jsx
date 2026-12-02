import React, { useCallback, useEffect, useState } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';
import {
  QrCode, Search, RefreshCw, Loader2, AlertTriangle, CheckCircle2, X,
  Clock, ShieldCheck, CreditCard, Ban, ReceiptText, Camera,
  UserRound, Package, Calendar, ScanLine
} from 'lucide-react';

const ACTIVE_STATUSES = ['PENDING', 'VERIFIED', 'PAID'];
const REJECTED_STATUSES = ['REJECTED', 'CANCELLED', 'EXPIRED'];
const PAYMENT_METHODS = ['CASH', 'UPI', 'CARD', 'OTHER'];

const STATUS_META = {
  PENDING: { label: 'Pending', className: 'bg-amber-100 text-amber-800 border-amber-200', Icon: Clock },
  VERIFIED: { label: 'Verified', className: 'bg-sky-100 text-sky-800 border-sky-200', Icon: ShieldCheck },
  PAID: { label: 'Paid', className: 'bg-emerald-100 text-emerald-800 border-emerald-200', Icon: CreditCard },
  COMPLETED: { label: 'Completed', className: 'bg-emerald-100 text-emerald-800 border-emerald-200', Icon: CheckCircle2 },
  REJECTED: { label: 'Rejected', className: 'bg-rose-100 text-rose-800 border-rose-200', Icon: Ban },
  CANCELLED: { label: 'Cancelled', className: 'bg-rose-100 text-rose-800 border-rose-200', Icon: Ban },
  EXPIRED: { label: 'Expired', className: 'bg-slate-200 text-slate-700 border-slate-300', Icon: Clock }
};

function StatusBadge({ status }) {
  const meta = STATUS_META[status] || STATUS_META.PENDING;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase ${meta.className}`}>
      <meta.Icon className="h-3.5 w-3.5" />
      {meta.label}
    </span>
  );
}

function formatDateTime(value) {
  if (!value) return '—';
  const iso = String(value).includes('T') ? value : String(value).replace(' ', 'T') + 'Z';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
  });
}

export default function SelfScanVerificationView() {
  const { currentShop } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';

  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [orders, setOrders] = useState([]);
  const [tab, setTab] = useState('ACTIVE');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [looking, setLooking] = useState(false);
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [cameraOpen, setCameraOpen] = useState(false);

  const [physicalCheck, setPhysicalCheck] = useState(false);
  const [notes, setNotes] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [paymentConfirmed, setPaymentConfirmed] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    apiRequest('/branches')
      .then((data) => {
        const list = data.branches || [];
        setBranches(list);
        if (list.length > 0) setBranchId((prev) => (prev && list.some((b) => String(b.id) === String(prev)) ? prev : String(list[0].id)));
      })
      .catch(() => setBranches([]));
  }, [currentShop]);

  const loadOrders = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const suffix = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
      const data = await apiRequest(`/self-scan/staff/orders${suffix}`);
      setOrders(data.orders || []);
    } catch (err) {
      if (!silent) setError(err.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    if (!branchId) return undefined;
    loadOrders();
    const timer = setInterval(() => loadOrders(true), 10000);
    return () => clearInterval(timer);
  }, [branchId, loadOrders]);

  useEffect(() => {
    setPhysicalCheck(false);
    setNotes('');
    setPaymentMethod('CASH');
    setPaymentConfirmed(false);
    setRejectReason('');
  }, [selected?.id]);

  const lookupValue = useCallback(async (value) => {
    const text = String(value || '').trim();
    if (!text) return;
    setLooking(true);
    setError(null);
    try {
      const suffix = branchId ? `&branchId=${encodeURIComponent(branchId)}` : '';
      const data = await apiRequest(`/self-scan/staff/orders/lookup?token=${encodeURIComponent(text)}${suffix}`);
      setSelected(data.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setLooking(false);
    }
  }, [branchId]);

  useEffect(() => {
    if (!cameraOpen) return undefined;
    let scanner = null;
    const timer = setTimeout(() => {
      try {
        scanner = new Html5QrcodeScanner(
          'staff-selfscan-reader',
          { fps: 10, qrbox: { width: 280, height: 180 }, rememberLastUsedCamera: true },
          false
        );
        scanner.render(
          (decoded) => {
            setCameraOpen(false);
            setQuery(decoded);
            lookupValue(decoded);
          },
          () => { /* ignore per-frame errors */ }
        );
      } catch {
        setError('Camera could not start on this device.');
      }
    }, 60);
    return () => {
      clearTimeout(timer);
      if (scanner) {
        try { scanner.clear(); } catch { /* ignore */ }
      }
    };
  }, [cameraOpen, lookupValue]);

  const openOrder = async (id) => {
    setDetailLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/self-scan/staff/orders/${id}`);
      setSelected(data.order);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleLookupSubmit = (event) => {
    event.preventDefault();
    lookupValue(query);
  };

  const recordVerification = async () => {
    if (!selected) return;
    setVerifying(true);
    setError(null);
    try {
      const data = await apiRequest(`/self-scan/staff/orders/${selected.id}/verify`, 'POST', {
        physicalCheck,
        notes: notes.trim() || undefined
      });
      setSelected(data.order);
      setNotice(data.message || 'Verification recorded');
      loadOrders(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setVerifying(false);
    }
  };

  const completeOrder = async () => {
    if (!selected) return;
    if (selected.payment_status !== 'PAID' && !paymentConfirmed) {
      setError('Tick "Payment received" before completing this order.');
      return;
    }
    setCompleting(true);
    setError(null);
    try {
      const data = await apiRequest(`/self-scan/staff/orders/${selected.id}/complete`, 'POST', {
        paymentMethod,
        paymentConfirmed: true
      });
      setSelected(data.order);
      setNotice(data.message || 'Order completed');
      setPaymentConfirmed(false);
      loadOrders(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setCompleting(false);
    }
  };

  const rejectOrder = async () => {
    if (!selected) return;
    if (!rejectReason.trim()) {
      setError('Enter a reason before rejecting this order.');
      return;
    }
    setRejecting(true);
    setError(null);
    try {
      const data = await apiRequest(`/self-scan/staff/orders/${selected.id}/reject`, 'POST', {
        reason: rejectReason.trim()
      });
      setSelected(data.order);
      setNotice(data.message || 'Order rejected');
      setRejectReason('');
      loadOrders(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setRejecting(false);
    }
  };

  const visibleOrders = orders.filter((order) => {
    if (tab === 'ALL') return true;
    if (tab === 'ACTIVE') return ACTIVE_STATUSES.includes(order.status);
    if (tab === 'COMPLETED') return order.status === 'COMPLETED';
    return REJECTED_STATUSES.includes(order.status);
  });

  const activeCount = orders.filter((o) => ACTIVE_STATUSES.includes(o.status)).length;
  const isTerminal = Boolean(selected) && !ACTIVE_STATUSES.includes(selected.status);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">Self-Scan Verification</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Scan a customer&apos;s order QR, verify the items, collect payment, and complete the sale.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-500">Branch:</span>
          <select
            value={branchId}
            onChange={(event) => { setBranchId(event.target.value); setSelected(null); }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>{branch.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => loadOrders()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium">
          <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /><span>{error}</span></div>
          <button onClick={() => setError(null)} className="p-1 rounded-lg hover:bg-black/5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs font-medium">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /><span>{notice}</span></div>
          <button onClick={() => setNotice(null)} className="p-1 rounded-lg hover:bg-black/5"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <form onSubmit={handleLookupSubmit} className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <QrCode className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Scan the order QR or type an order number (e.g. SS-00001)"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 ring-emerald-500/30 outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={looking || !query.trim()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
          >
            {looking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            Look up order
          </button>
          <button
            type="button"
            onClick={() => setCameraOpen((prev) => !prev)}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border text-xs font-semibold ${
              cameraOpen ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Camera className="w-4 h-4" />
            {cameraOpen ? 'Close camera' : 'Scan with camera'}
          </button>
        </form>

        {cameraOpen && (
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-slate-900 p-1">
            <div id="staff-selfscan-reader" className="min-h-[220px]" />
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        <div className="lg:col-span-2 space-y-3">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 text-[11px] font-semibold">
            {[
              { id: 'ACTIVE', label: `Active (${activeCount})` },
              { id: 'COMPLETED', label: 'Completed' },
              { id: 'REJECTED', label: 'Rejected' },
              { id: 'ALL', label: 'All' }
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex-1 rounded-lg px-2 py-1.5 transition ${
                  tab === item.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[560px] overflow-y-auto pr-1">
            {loading && orders.length === 0 && (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white py-12 text-slate-500">
                <Loader2 className="w-6 h-6 animate-spin" />
                <p className="text-xs">Loading orders…</p>
              </div>
            )}
            {!loading && visibleOrders.length === 0 && (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center">
                <ScanLine className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="mt-2 text-xs font-semibold text-slate-600">No orders in this view</p>
                <p className="text-[11px] text-slate-400">Scan a customer QR to pull up their order.</p>
              </div>
            )}
            {visibleOrders.map((order) => (
              <button
                key={order.id}
                type="button"
                onClick={() => openOrder(order.id)}
                className={`w-full rounded-2xl border bg-white p-3 text-left transition hover:border-emerald-300 ${
                  selected?.id === order.id ? 'border-emerald-500 ring-2 ring-emerald-500/20' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-bold text-slate-900">{order.order_no}</p>
                    <p className="truncate text-[11px] text-slate-500">
                      {order.customer_name || order.customer_mobile || 'Customer'}
                    </p>
                  </div>
                  <StatusBadge status={order.status} />
                </div>
                <div className="mt-2 flex items-end justify-between">
                  <p className="text-[11px] text-slate-500">
                    {order.item_count || 0} item(s) · {formatDateTime(order.created_at)}
                  </p>
                  <p className="text-sm font-bold text-slate-900">{formatMoney(order.grand_total, currency)}</p>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3">
          {detailLoading ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white py-20 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin" />
              <p className="text-xs">Loading order…</p>
            </div>
          ) : !selected ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white py-20 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                <QrCode className="w-7 h-7" />
              </div>
              <p className="text-sm font-semibold text-slate-700">No order selected</p>
              <p className="max-w-xs text-xs text-slate-400">
                Scan the customer&apos;s order QR code or select an order from the list to verify it.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Self-scan order</p>
                    <p className="font-mono text-xl font-black text-slate-900">{selected.order_no}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                      <UserRound className="w-3.5 h-3.5" />
                      {selected.customer_name || 'Customer'} · {selected.customer_mobile || selected.mobile || '—'}
                    </p>
                  </div>
                  <StatusBadge status={selected.status} />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Total</p>
                    <p className="mt-0.5 font-bold text-slate-900">{formatMoney(selected.grand_total, currency)}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Payment</p>
                    <p className="mt-0.5 font-bold text-slate-900">{selected.payment_status}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Items</p>
                    <p className="mt-0.5 font-bold text-slate-900">{selected.items?.length || 0}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                    <p className="text-[10px] font-semibold uppercase text-slate-400">Check</p>
                    <p className="mt-0.5 font-bold text-slate-900">{selected.verification_mode}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Created {formatDateTime(selected.created_at)}</span>
                  {selected.expires_at && <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Reserved until {formatDateTime(selected.expires_at)}</span>}
                </div>

                <div>
                  <p className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <Package className="w-4 h-4 text-slate-400" /> Order items
                  </p>
                  <div className="overflow-hidden rounded-xl border border-slate-200">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-500">
                        <tr>
                          <th className="px-3 py-2 text-left font-semibold">Product</th>
                          <th className="px-3 py-2 text-right font-semibold">Qty</th>
                          <th className="px-3 py-2 text-right font-semibold">Price</th>
                          <th className="px-3 py-2 text-right font-semibold">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(selected.items || []).map((item) => (
                          <tr key={item.id}>
                            <td className="px-3 py-2">
                              <p className="font-medium text-slate-800">{item.product_name}</p>
                              <p className="text-[10px] text-slate-400">{item.barcode || item.product_code || ''}</p>
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">{item.quantity}</td>
                            <td className="px-3 py-2 text-right text-slate-600">{formatMoney(item.unit_price, currency)}</td>
                            <td className="px-3 py-2 text-right font-bold text-slate-900">{formatMoney(item.line_total, currency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {selected.verificationSample?.length > 0 && ACTIVE_STATUSES.includes(selected.status) && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                    <p className="text-xs font-bold text-amber-800">Suggested physical check</p>
                    <p className="mt-0.5 text-[11px] text-amber-700">
                      Confirm these items are in the customer&apos;s bag before completing.
                    </p>
                    <ul className="mt-1.5 space-y-1 text-[11px] text-amber-900">
                      {selected.verificationSample.map((sample) => (
                        <li key={sample.productId} className="flex justify-between gap-2">
                          <span className="truncate">{sample.name}</span>
                          <span className="font-mono">× {sample.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.invoice && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                    <p className="flex items-center gap-1.5 font-bold">
                      <ReceiptText className="w-4 h-4" /> Invoice {selected.invoice.invoice_no}
                    </p>
                    <p className="mt-0.5">
                      {formatMoney(selected.invoice.grand_total, currency)} · {selected.invoice.payment_method} · {selected.invoice.payment_status}
                    </p>
                  </div>
                )}

                {selected.rejected_reason && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                    <p className="font-bold">Rejected</p>
                    <p className="mt-0.5">{selected.rejected_reason}</p>
                  </div>
                )}
              </div>

              {!isTerminal && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <ShieldCheck className="w-4 h-4 text-sky-500" /> Step 1 · Verify
                    </p>
                    <label className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={physicalCheck}
                        onChange={(event) => setPhysicalCheck(event.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600"
                      />
                      I physically checked the customer&apos;s items.
                    </label>
                    <input
                      value={notes}
                      onChange={(event) => setNotes(event.target.value)}
                      placeholder="Verification notes (optional)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:ring-2 ring-emerald-500/30"
                    />
                    <button
                      type="button"
                      onClick={recordVerification}
                      disabled={verifying}
                      className="inline-flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                    >
                      {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                      Record verification
                    </button>
                  </div>

                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                      <CreditCard className="w-4 h-4 text-emerald-600" /> Step 2 · Collect payment &amp; complete
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <select
                        value={paymentMethod}
                        onChange={(event) => setPaymentMethod(event.target.value)}
                        className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700"
                      >
                        {PAYMENT_METHODS.map((method) => (
                          <option key={method} value={method}>{method}</option>
                        ))}
                      </select>
                      {selected.payment_status !== 'PAID' && (
                        <label className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                          <input
                            type="checkbox"
                            checked={paymentConfirmed}
                            onChange={(event) => setPaymentConfirmed(event.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                          />
                          Payment received from customer
                        </label>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={completeOrder}
                      disabled={completing || (selected.payment_status !== 'PAID' && !paymentConfirmed)}
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      {completing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                      Complete &amp; generate invoice
                    </button>
                    <p className="text-[11px] text-slate-400">
                      Completing creates a real invoice and deducts inventory exactly once.
                    </p>
                  </div>

                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-bold text-rose-700">
                      <Ban className="w-4 h-4" /> Reject order
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        value={rejectReason}
                        onChange={(event) => setRejectReason(event.target.value)}
                        placeholder="Reason (required)"
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:ring-2 ring-rose-500/30"
                      />
                      <button
                        type="button"
                        onClick={rejectOrder}
                        disabled={rejecting || !rejectReason.trim()}
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                      >
                        {rejecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Ban className="w-4 h-4" />}
                        Reject &amp; release stock
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {isTerminal && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
                  <p className="flex items-center gap-1.5 font-bold text-slate-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" /> This order is {selected.status.toLowerCase()}
                  </p>
                  <p className="mt-1">
                    {selected.status === 'COMPLETED'
                      ? 'The invoice was generated and inventory was updated.'
                      : 'The stock reservation was released. The customer can adjust their cart and check out again.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => openOrder(selected.id)}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Reload order
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
