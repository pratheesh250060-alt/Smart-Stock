import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../api';
import { formatMoney } from '../utils/format';
import {
  FileSpreadsheet, Loader2, AlertTriangle, Download, X, Search
} from 'lucide-react';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

function defaultStart() {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

export default function GSTReportsView() {
  const { currentShop, t } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';

  const [tab, setTab] = useState('sales');
  const [startDate, setStartDate] = useState(defaultStart());
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));
  const [branchId, setBranchId] = useState('');
  const [rate, setRate] = useState('');
  const [hsn, setHsn] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [branches, setBranches] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [data, setData] = useState(null);

  useEffect(() => {
    apiRequest('/branches').then((d) => setBranches(d.branches || [])).catch(() => {});
    apiRequest('/suppliers').then((d) => setSuppliers(d.suppliers || [])).catch(() => {});
  }, []);

  const buildParams = useCallback(() => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    if (branchId) params.set('branchId', branchId);
    if (rate !== '') params.set('rate', rate);
    if (hsn.trim()) params.set('hsn', hsn.trim());
    if (supplierId) params.set('supplierId', supplierId);
    return params.toString();
  }, [startDate, endDate, branchId, rate, hsn, supplierId]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const q = buildParams();
      const d = await apiRequest(`/reports/gst/${tab}?${q}`);
      setData(d);
    } catch (e) {
      setError(e.message || 'Failed to load GST report');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [tab, buildParams]);

  useEffect(() => { loadReport(); }, [loadReport]);

  const exportCsv = async () => {
    try {
      const token = localStorage.getItem('smartstock_token');
      const shopId = localStorage.getItem('smartstock_shop_id');
      const q = buildParams();
      const res = await fetch(`/api/reports/gst/export?type=${tab}&${q}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(shopId ? { 'x-shop-id': shopId } : {})
        }
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `gst_${tab}_report.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message || 'Export failed');
    }
  };

  const summaryCards = () => {
    if (!data) return null;
    if (tab === 'sales' && data.totals) {
      return [
        { label: t('gst.taxable'), value: formatMoney(data.totals.taxableValue, currency) },
        { label: t('gst.cgst'), value: formatMoney(data.totals.cgst, currency) },
        { label: t('gst.sgst'), value: formatMoney(data.totals.sgst, currency) },
        { label: t('gst.igst'), value: formatMoney(data.totals.igst, currency) },
        { label: t('gst.exempt'), value: formatMoney(data.totals.exemptValue, currency) },
        { label: t('purchase.grandTotal'), value: formatMoney(data.totals.total, currency) }
      ];
    }
    if (tab === 'purchases' && data.rates) {
      const sum = (k) => round2(data.rates.reduce((s, r) => s + r[k], 0));
      return [
        { label: t('gst.taxable'), value: formatMoney(sum('taxable_value'), currency) },
        { label: t('gst.cgst'), value: formatMoney(sum('cgst'), currency) },
        { label: t('gst.sgst'), value: formatMoney(sum('sgst'), currency) },
        { label: t('gst.igst'), value: formatMoney(sum('igst'), currency) },
        { label: t('purchase.grandTotal'), value: formatMoney(sum('taxable_value') + sum('cgst') + sum('sgst') + sum('igst'), currency) }
      ];
    }
    return null;
  };

  const cards = summaryCards();

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('gst.reportsTitle')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('gst.reportsSubtitle')}</p>
        </div>
        <button onClick={exportCsv} className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-bold transition active:scale-95">
          <Download className="w-4 h-4" /> {t('gst.exportCsv')}
        </button>
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium">
          <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /><span>{error}</span></div>
          <button onClick={() => setError(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2">
        {['sales', 'purchases', 'invoices'].map((x) => (
          <button
            key={x}
            onClick={() => setTab(x)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${tab === x ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}
          >
            {x === 'sales' ? t('gst.tabSales') : x === 'purchases' ? t('gst.tabPurchases') : t('gst.tabInvoices')}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-6 gap-2.5">
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">{t('gst.fromDate')}</label>
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">{t('gst.toDate')}</label>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">{t('billing.branch')}</label>
          <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs">
            <option value="">{t('supplier.all')}</option>
            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">{t('gst.rate')}</label>
          <select value={rate} onChange={(e) => setRate(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs">
            <option value="">{t('supplier.all')}</option>
            {[0, 0.25, 1.5, 3, 5, 12, 18, 28, 40].map((r) => <option key={r} value={r}>{r}%</option>)}
          </select>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">{t('gst.hsn')}</label>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3 h-3 text-slate-400" />
            <input value={hsn} onChange={(e) => setHsn(e.target.value)} className="w-full pl-7 pr-2 py-2 rounded-lg border border-slate-200 text-xs font-mono" />
          </div>
        </div>
        <div>
          <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">{t('supplier.name')}</label>
          <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs">
            <option value="">{t('supplier.all')}</option>
            {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </div>

      {/* Summary cards */}
      {cards && cards.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {cards.map((c) => (
            <div key={c.label} className="p-3.5 bg-white rounded-2xl border border-slate-200">
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">{c.label}</div>
              <div className="text-sm font-black text-slate-800 mt-1">{c.value}</div>
            </div>
          ))}
        </div>
      )}

      {loading ? (
        <div className="p-10 flex justify-center bg-white rounded-2xl border border-slate-200"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
      ) : !data ? (
        <div className="p-10 text-center text-xs text-slate-400 bg-white rounded-2xl border border-slate-200">{t('common.loading')}</div>
      ) : tab === 'sales' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-700">{t('gst.rateWiseSales')}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="px-3 py-2 font-bold">{t('gst.rate')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.invoices')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.taxable')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.cgst')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.sgst')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.igst')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('purchase.grandTotal')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {(data.rates || []).map((r) => (
                    <tr key={r.rate} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-black text-emerald-700">{r.rate}%</td>
                      <td className="px-3 py-2 text-right">{r.invoices}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatMoney(r.taxable_value, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.cgst, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.sgst, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.igst, currency)}</td>
                      <td className="px-3 py-2 text-right font-bold">{formatMoney(r.total, currency)}</td>
                    </tr>
                  ))}
                  {(data.rates || []).length === 0 && (
                    <tr><td colSpan={7} className="px-3 py-6 text-center text-slate-400">{t('gst.noData')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-700">{t('gst.hsnWise')}</div>
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 text-slate-500 text-left sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-bold">{t('gst.hsn')}</th>
                    <th className="px-3 py-2 font-bold">{t('gst.rate')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.taxable')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('billing.gst')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {(data.hsn || []).map((h, i) => (
                    <tr key={`${h.hsn_code}-${h.rate}-${i}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-mono font-bold">{h.hsn_code}</td>
                      <td className="px-3 py-2">{h.rate}%</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatMoney(h.taxable_value, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(h.tax_total, currency)}</td>
                    </tr>
                  ))}
                  {(data.hsn || []).length === 0 && (
                    <tr><td colSpan={4} className="px-3 py-6 text-center text-slate-400">{t('gst.noData')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!loading && data && tab === 'purchases' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-700">{t('gst.rateWisePurchases')}</div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 text-slate-500 text-left">
                  <tr>
                    <th className="px-3 py-2 font-bold">{t('gst.rate')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('purchase.count')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.taxable')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.cgst')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.sgst')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.igst')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {(data.rates || []).map((r) => (
                    <tr key={r.rate} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-black text-emerald-700">{r.rate}%</td>
                      <td className="px-3 py-2 text-right">{r.purchases}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatMoney(r.taxable_value, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.cgst, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.sgst, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(r.igst, currency)}</td>
                    </tr>
                  ))}
                  {(data.rates || []).length === 0 && (
                    <tr><td colSpan={6} className="px-3 py-6 text-center text-slate-400">{t('gst.noData')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-700">{t('gst.supplierWise')}</div>
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-[11px]">
                <thead className="bg-slate-50 text-slate-500 text-left sticky top-0">
                  <tr>
                    <th className="px-3 py-2 font-bold">{t('supplier.name')}</th>
                    <th className="px-3 py-2 font-bold">{t('gst.gstin')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('gst.taxable')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('billing.gst')}</th>
                    <th className="px-3 py-2 font-bold text-right">{t('purchase.grandTotal')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-50">
                  {(data.suppliers || []).map((s) => (
                    <tr key={`${s.supplier_id ?? 'none'}-${s.supplier_name}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-bold">{s.supplier_name}</td>
                      <td className="px-3 py-2 font-mono text-[9px]">{s.supplier_gstin || '—'}</td>
                      <td className="px-3 py-2 text-right font-semibold">{formatMoney(s.taxable_value, currency)}</td>
                      <td className="px-3 py-2 text-right">{formatMoney(round2(s.cgst + s.sgst + s.igst), currency)}</td>
                      <td className="px-3 py-2 text-right font-bold">{formatMoney(s.total, currency)}</td>
                    </tr>
                  ))}
                  {(data.suppliers || []).length === 0 && (
                    <tr><td colSpan={5} className="px-3 py-6 text-center text-slate-400">{t('gst.noData')}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {!loading && data && tab === 'invoices' && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 text-xs font-bold text-slate-700 flex items-center gap-2">
            <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" /> {t('gst.tabInvoices')}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-3 py-2 font-bold">{t('billing.invoiceNo')}</th>
                  <th className="px-3 py-2 font-bold">{t('gst.date')}</th>
                  <th className="px-3 py-2 font-bold">{t('billing.branch')}</th>
                  <th className="px-3 py-2 font-bold">{t('gst.supplyType')}</th>
                  <th className="px-3 py-2 font-bold">{t('gst.gstin')}</th>
                  <th className="px-3 py-2 font-bold text-right">{t('gst.taxable')}</th>
                  <th className="px-3 py-2 font-bold text-right">{t('gst.cgst')}</th>
                  <th className="px-3 py-2 font-bold text-right">{t('gst.sgst')}</th>
                  <th className="px-3 py-2 font-bold text-right">{t('gst.igst')}</th>
                  <th className="px-3 py-2 font-bold text-right">{t('purchase.grandTotal')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {(data.invoices || []).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2 font-mono font-bold text-slate-700">{inv.invoice_no}</td>
                    <td className="px-3 py-2">{inv.created_at ? new Date(inv.created_at).toLocaleDateString() : '—'}</td>
                    <td className="px-3 py-2">{inv.branch_name || '—'}</td>
                    <td className="px-3 py-2">
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${inv.supply_type === 'INTER' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                        {inv.supply_type === 'INTER' ? t('gst.interState') : t('gst.intraState')}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-[9px]">{inv.branch_gstin || '—'}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatMoney(inv.taxable_value, currency)}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(inv.cgst_total, currency)}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(inv.sgst_total, currency)}</td>
                    <td className="px-3 py-2 text-right">{formatMoney(inv.igst_total, currency)}</td>
                    <td className="px-3 py-2 text-right font-bold">{formatMoney(inv.grand_total, currency)}</td>
                  </tr>
                ))}
                {(data.invoices || []).length === 0 && (
                  <tr><td colSpan={10} className="px-3 py-6 text-center text-slate-400">{t('gst.noData')}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
