import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';
import {
  ReceiptText, Eye, Ban, Loader2, AlertTriangle, CheckCircle2, X, Filter
} from 'lucide-react';

export default function BillingHistoryView() {
  const { currentShop, canModule, t } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';

  const [branches, setBranches] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState({ count: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [invoiceNo, setInvoiceNo] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [includeVoided, setIncludeVoided] = useState(false);

  const [detail, setDetail] = useState(null);
  const [voiding, setVoiding] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidLoading, setVoidLoading] = useState(false);

  const loadInvoices = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (invoiceNo) params.set('invoiceNo', invoiceNo);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);
      if (branchFilter) params.set('branchId', branchFilter);
      if (includeVoided) params.set('includeVoided', 'true');
      const data = await apiRequest(`/billing/invoices?${params.toString()}`);
      setInvoices(data.invoices || []);
      setSummary(data.summary || { count: 0, total: 0 });
    } catch (e) {
      setError(e.message || 'Failed to load billing history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest('/branches').then((d) => setBranches(d.branches || [])).catch(() => {});
  }, [currentShop]);

  useEffect(() => {
    loadInvoices();
  }, [currentShop, branchFilter, includeVoided]);

  const openDetail = async (id) => {
    setError(null);
    try {
      const data = await apiRequest(`/billing/invoices/${id}`);
      setDetail(data);
    } catch (e) {
      setError(e.message || 'Failed to load invoice');
    }
  };

  const handleVoid = async () => {
    if (!voiding || !voidReason.trim()) return;
    setVoidLoading(true);
    setError(null);
    try {
      const data = await apiRequest(`/billing/invoices/${voiding.id}/void`, 'POST', { reason: voidReason.trim() });
      setNotice(data.message || 'Invoice voided');
      setVoiding(null);
      setVoidReason('');
      setDetail(null);
      await loadInvoices();
    } catch (e) {
      setError(e.message || 'Failed to void invoice');
    } finally {
      setVoidLoading(false);
    }
  };

  const printInvoice = () => window.print();

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('billing.viewHistory')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{summary.count} invoices · {formatMoney(summary.total, currency)}</p>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium print:hidden">
          <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /><span>{error}</span></div>
          <button onClick={() => setError(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs font-medium print:hidden">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /><span>{notice}</span></div>
          <button onClick={() => setNotice(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-2 md:grid-cols-5 gap-2.5 print:hidden">
        <input
          value={invoiceNo}
          onChange={(e) => setInvoiceNo(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && loadInvoices()}
          placeholder={t('billing.invoiceNo')}
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs"
        />
        <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
        <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs" />
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-2 rounded-xl border border-slate-200 text-xs">
          <option value="">All branches</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
        <div className="flex gap-2">
          <label className="flex items-center gap-1.5 px-2 text-[10px] font-semibold text-slate-500">
            <input type="checkbox" checked={includeVoided} onChange={(e) => setIncludeVoided(e.target.checked)} className="accent-emerald-600" />
            {t('billing.voided')}
          </label>
          <button onClick={loadInvoices} className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5" /> {t('billing.searchProducts').split(' ')[0]}
          </button>
        </div>
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden print:hidden">
        {loading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : invoices.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">{t('billing.noInvoices')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-bold">{t('billing.invoiceNo')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('billing.date')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('customers.branch')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('billing.customer')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('billing.items')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('billing.amount')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('billing.paymentMethod')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('billing.status')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {invoices.map((inv) => (
                  <tr key={inv.id} className={`hover:bg-slate-50 ${inv.is_voided ? 'opacity-50' : ''}`}>
                    <td className="px-4 py-2.5 font-bold text-slate-800">{inv.invoice_no}</td>
                    <td className="px-4 py-2.5 text-slate-500">{new Date(inv.created_at).toLocaleString()}</td>
                    <td className="px-4 py-2.5">{inv.branch_name}</td>
                    <td className="px-4 py-2.5">{inv.customer_name || '—'}</td>
                    <td className="px-4 py-2.5 text-right">{inv.total_units}</td>
                    <td className="px-4 py-2.5 text-right font-black">{formatMoney(inv.grand_total, currency)}</td>
                    <td className="px-4 py-2.5">{inv.payment_method}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${inv.is_voided ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-700'}`}>
                        {inv.is_voided ? t('billing.voided') : t('billing.paid')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button onClick={() => openDetail(inv.id)} className="p-1.5 text-slate-400 hover:text-emerald-600" title="View"><Eye className="w-4 h-4" /></button>
                      {!inv.is_voided && canModule('billing', 'full') && (
                        <button onClick={() => setVoiding(inv)} className="p-1.5 text-slate-400 hover:text-rose-600" title={t('billing.void')}><Ban className="w-4 h-4" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center overflow-y-auto p-4 print:static print:bg-white print:p-0">
          <div className="bg-white rounded-2xl w-full max-w-lg my-8 print:my-0 print:max-w-none">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between print:hidden">
              <span className="font-bold text-sm text-slate-800 flex items-center gap-2"><ReceiptText className="w-4 h-4 text-emerald-600" /> {detail.invoice.invoice_no}</span>
              <button onClick={() => { setDetail(null); }} className="p-1 hover:bg-slate-100 rounded-lg print:hidden"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 text-xs" id="history-invoice">
              <div className="text-center mb-3">
                <div className="font-black text-base text-slate-900">{detail.invoice.shop_name}</div>
                <div className="text-slate-500">{detail.invoice.shop_address}</div>
                <div className="text-slate-500">{detail.invoice.branch_name}{detail.invoice.branch_address ? ` · ${detail.invoice.branch_address}` : ''}</div>
              </div>
              <div className="flex justify-between mb-2">
                <span className="font-bold">{detail.invoice.invoice_no}</span>
                <span>{new Date(detail.invoice.created_at).toLocaleString()}</span>
              </div>
              {detail.customer && <div className="mb-2">Customer: <span className="font-semibold">{detail.customer.name}</span> ({detail.customer.mobile})</div>}
              <table className="w-full border-t border-b border-slate-200 my-2">
                <thead>
                  <tr className="text-left text-[10px] text-slate-500">
                    <th className="py-1">{t('billing.items')}</th>
                    <th className="py-1 text-right">{t('billing.qty')}</th>
                    <th className="py-1 text-right">Price</th>
                    <th className="py-1 text-right">GST</th>
                    <th className="py-1 text-right">{t('billing.amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((it) => (
                    <tr key={it.id} className="border-t border-slate-100">
                      <td className="py-1 font-semibold">{it.product_name}</td>
                      <td className="py-1 text-right">{it.quantity}</td>
                      <td className="py-1 text-right">{formatMoney(it.unit_price, currency)}</td>
                      <td className="py-1 text-right">{it.tax_rate ? `${it.tax_rate}%` : '—'}</td>
                      <td className="py-1 text-right font-bold">{formatMoney(it.line_total, currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="space-y-1 mt-2">
                <div className="flex justify-between"><span>{t('billing.subtotal')}</span><span className="font-semibold">{formatMoney(detail.invoice.subtotal, currency)}</span></div>
                <div className="flex justify-between"><span>{t('billing.discount')}</span><span className="font-semibold">-{formatMoney(detail.invoice.discount_total, currency)}</span></div>
                <div className="flex justify-between"><span>{t('billing.gst')}</span><span className="font-semibold">{formatMoney(detail.invoice.tax_total, currency)}</span></div>
                <div className="flex justify-between text-sm font-black border-t border-slate-200 pt-1 mt-1">
                  <span>{t('billing.grandTotal')}</span><span>{formatMoney(detail.invoice.grand_total, currency)}</span>
                </div>
                <div className="text-[10px] text-slate-500">
                  {t('billing.paymentMethod')}: {detail.invoice.payment_method} · {detail.invoice.payment_status}
                  {detail.invoice.is_voided ? ` · ${t('billing.voided')}: ${detail.invoice.void_reason}` : ''}
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 flex gap-2 print:hidden">
              <button onClick={printInvoice} className="flex-1 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold">{t('billing.print')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Void confirmation */}
      {voiding && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm"><AlertTriangle className="w-5 h-5" /> {t('billing.void')} {voiding.invoice_no}</div>
            <p className="text-xs text-slate-500">The invoice record is preserved and stock will be restored. This cannot be undone.</p>
            <input
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder={t('billing.voidReason')}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
              autoFocus
            />
            <div className="flex gap-2">
              <button onClick={() => setVoiding(null)} className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Cancel</button>
              <button onClick={handleVoid} disabled={voidLoading || !voidReason.trim()} className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {voidLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {t('billing.void')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
