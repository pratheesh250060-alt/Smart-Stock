import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';
import {
  PackagePlus, Plus, Loader2, AlertTriangle, CheckCircle2, X, Search, Trash2, Ban
} from 'lucide-react';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

const emptyLine = () => ({
  productId: '', name: '', quantity: '1', unitCost: '0', discount: '0',
  gstRate: '0', hsnCode: '', batchNumber: '', expiryDate: ''
});

export default function PurchasesView() {
  const { currentShop, canModule, t } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';
  const canAdd = canModule('inventory', 'add');
  const canVoid = canModule('inventory', 'full');

  const [purchases, setPurchases] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [voiding, setVoiding] = useState(null);

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  const loadPurchases = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (supplierFilter) params.set('supplierId', supplierFilter);
      const data = await apiRequest(`/purchases?${params.toString()}`);
      setPurchases(data.purchases || []);
      setError(null);
    } catch (e) {
      setError(e.message || 'Failed to load purchases');
    } finally {
      setLoading(false);
    }
  }, [search, supplierFilter]);

  useEffect(() => {
    const id = setTimeout(loadPurchases, 300);
    return () => clearTimeout(id);
  }, [loadPurchases]);

  useEffect(() => {
    apiRequest('/suppliers').then((d) => setSuppliers(d.suppliers || [])).catch(() => {});
    apiRequest('/branches').then((d) => setBranches(d.branches || [])).catch(() => {});
  }, []);

  useEffect(() => {
    const id = setTimeout(async () => {
      try {
        const data = await apiRequest(`/products${productSearch.trim() ? `?search=${encodeURIComponent(productSearch.trim())}` : ''}`);
        setProducts(data.products || []);
      } catch {
        /* keep previous list */
      }
    }, 300);
    return () => clearTimeout(id);
  }, [productSearch]);

  const openForm = () => {
    setForm({
      supplierId: '', branchId: branches.length ? String(branches[0].id) : '',
      supplierInvoiceNo: '', supplierInvoiceDate: '', receiveStock: true, notes: '',
      items: [emptyLine()]
    });
  };

  const addLine = () => setForm((f) => ({ ...f, items: [...f.items, emptyLine()] }));
  const removeLine = (idx) => setForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  const updateLine = (idx, key, value) => setForm((f) => ({
    ...f,
    items: f.items.map((it, i) => (i === idx ? { ...it, [key]: value } : it))
  }));

  const pickProduct = (idx, productId) => {
    const p = products.find((x) => String(x.id) === String(productId));
    setForm((f) => ({
      ...f,
      items: f.items.map((it, i) => (i === idx ? {
        ...it,
        productId: productId || '',
        name: p ? p.name : '',
        unitCost: p ? String(p.purchase_price ?? 0) : it.unitCost,
        gstRate: p ? String(p.gst_rate ?? 0) : it.gstRate,
        hsnCode: p ? (p.hsn_code || '') : ''
      } : it))
    }));
  };

  // Client-side preview of the server-side GST math (purchases are always tax-exclusive)
  const previewTotals = () => {
    const lines = (form?.items || []).map((it) => {
      const gross = round2(Number(it.unitCost) * Number(it.quantity));
      const taxable = round2(Math.max(0, gross - (Number(it.discount) || 0)));
      const rate = Number(it.gstRate) || 0;
      // Preview assumes intra-state (CGST+SGST); the backend derives the real
      // supply type from branch/supplier GSTIN and stores it on the purchase.
      const supplyType = 'INTRA';
      const tax = supplyType === 'INTER' ? round2(taxable * rate / 100) : 0;
      const cgst = supplyType === 'INTER' ? 0 : round2((taxable * rate / 100) / 2);
      const sgst = supplyType === 'INTER' ? 0 : round2(taxable * rate / 100 - cgst);
      return { ...it, taxable, cgst, sgst, igst: tax, lineTotal: round2(taxable + cgst + sgst + tax) };
    });
    const subtotal = round2(lines.reduce((s, l) => s + round2(Number(l.unitCost) * Number(l.quantity)), 0));
    const discountTotal = round2(lines.reduce((s, l) => s + (Number(l.discount) || 0), 0));
    const cgstTotal = round2(lines.reduce((s, l) => s + l.cgst, 0));
    const sgstTotal = round2(lines.reduce((s, l) => s + l.sgst, 0));
    const igstTotal = round2(lines.reduce((s, l) => s + l.igst, 0));
    const grandTotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
    return { lines, subtotal, discountTotal, cgstTotal, sgstTotal, igstTotal, grandTotal };
  };

  const savePurchase = async () => {
    setError(null);
    const items = form.items.filter((it) => it.productId);
    if (items.length === 0) { setError(t('purchase.noItems')); return; }
    setSaving(true);
    try {
      const payload = {
        supplierId: form.supplierId ? Number(form.supplierId) : undefined,
        branchId: form.branchId ? Number(form.branchId) : undefined,
        supplierInvoiceNo: form.supplierInvoiceNo.trim() || undefined,
        supplierInvoiceDate: form.supplierInvoiceDate || undefined,
        receiveStock: form.receiveStock,
        notes: form.notes.trim() || undefined,
        items: items.map((it) => ({
          productId: Number(it.productId),
          quantity: Number(it.quantity),
          unitCost: Number(it.unitCost) || 0,
          discount: Number(it.discount) || 0,
          gstRate: it.gstRate === '' ? undefined : Number(it.gstRate),
          hsnCode: it.hsnCode || undefined,
          batchNumber: it.batchNumber || undefined,
          expiryDate: it.expiryDate || undefined
        }))
      };
      const data = await apiRequest('/purchases', 'POST', payload);
      setNotice(data.message || t('purchase.created'));
      setForm(null);
      await loadPurchases();
    } catch (e) {
      setError(e.message || 'Failed to create purchase');
    } finally {
      setSaving(false);
    }
  };

  const handleVoid = async () => {
    if (!voiding) return;
    setError(null);
    try {
      const data = await apiRequest(`/purchases/${voiding.id}/void`, 'POST', {});
      setNotice(data.message || t('purchase.voided'));
      setVoiding(null);
      await loadPurchases();
    } catch (e) {
      setError(e.message || 'Failed to void purchase');
    }
  };

  const preview = form ? previewTotals() : null;

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('purchase.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('purchase.subtitle')}</p>
        </div>
        {canAdd && (
          <button onClick={openForm} className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition active:scale-95">
            <Plus className="w-4 h-4" /> {t('purchase.new')}
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-rose-50 border-rose-200 text-rose-700 text-xs font-medium">
          <div className="flex items-center gap-2"><AlertTriangle className="w-4 h-4" /><span>{error}</span></div>
          <button onClick={() => setError(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}
      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border bg-emerald-50 border-emerald-200 text-emerald-800 text-xs font-medium">
          <div className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /><span>{notice}</span></div>
          <button onClick={() => setNotice(null)}><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('purchase.search')}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 ring-emerald-500/30 outline-none"
          />
        </div>
        <select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold">
          <option value="">{t('purchase.allSuppliers')}</option>
          {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : purchases.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">{t('purchase.none')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-bold">{t('purchase.no')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('supplier.name')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('purchase.supplierInvoice')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('gst.supplyType')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('purchase.taxable')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('billing.gst')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('purchase.grandTotal')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('billing.status')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {purchases.map((p) => (
                  <tr key={p.id} className={`hover:bg-slate-50 ${p.is_voided ? 'opacity-50' : ''}`}>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500">{p.purchase_no}</td>
                    <td className="px-4 py-2.5 font-bold text-slate-800">{p.supplier_name || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-[10px]">{p.supplier_invoice_no || '—'}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${p.supply_type === 'INTER' ? 'bg-blue-100 text-blue-700' : 'bg-emerald-100 text-emerald-700'}`}>
                        {p.supply_type === 'INTER' ? t('gst.interState') : t('gst.intraState')}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(p.subtotal - (p.discount_total || 0), currency)}</td>
                    <td className="px-4 py-2.5 text-right">{formatMoney(p.tax_total, currency)}</td>
                    <td className="px-4 py-2.5 text-right font-black">{formatMoney(p.grand_total, currency)}</td>
                    <td className="px-4 py-2.5">
                      {p.is_voided ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-600">{t('purchase.voided')}</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-500">{p.payment_status}</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {canVoid && !p.is_voided && (
                        <button onClick={() => setVoiding(p)} className="p-1.5 text-slate-400 hover:text-rose-600" title={t('purchase.void')}><Ban className="w-4 h-4" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* New purchase modal */}
      {form && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center overflow-y-auto p-4">
          <div className="bg-white rounded-2xl w-full max-w-4xl p-5 space-y-3 my-8 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-800 flex items-center gap-2"><PackagePlus className="w-4 h-4 text-emerald-600" />{t('purchase.new')}</span>
              <button onClick={() => setForm(null)} className="p-1 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <select value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs">
                <option value="">{t('purchase.noSupplier')}</option>
                {suppliers.filter((s) => s.status === 'ACTIVE').map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs">
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <input value={form.supplierInvoiceNo} onChange={(e) => setForm({ ...form, supplierInvoiceNo: e.target.value })} placeholder={t('purchase.supplierInvoice')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
              <input type="date" value={form.supplierInvoiceDate} onChange={(e) => setForm({ ...form, supplierInvoiceDate: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            </div>

            <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-600">
              <input type="checkbox" checked={form.receiveStock} onChange={(e) => setForm({ ...form, receiveStock: e.target.checked })} className="accent-emerald-600" />
              {t('purchase.receiveStock')}
            </label>

            {/* Product search for adding lines */}
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={t('purchase.productSearch')}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium"
              />
            </div>

            <div className="space-y-2">
              {form.items.map((it, idx) => (
                <div key={idx} className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <select
                      value={it.productId}
                      onChange={(e) => pickProduct(idx, e.target.value)}
                      className="sm:col-span-2 w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs"
                    >
                      <option value="">{t('purchase.selectProduct')}</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name}{p.brand ? ` (${p.brand})` : ''}</option>)}
                    </select>
                    <input type="number" min="0" step="1" value={it.quantity} onChange={(e) => updateLine(idx, 'quantity', e.target.value)} placeholder={t('purchase.qty')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
                    <input type="number" min="0" step="0.01" value={it.unitCost} onChange={(e) => updateLine(idx, 'unitCost', e.target.value)} placeholder={t('purchase.unitCost')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
                    <input type="number" min="0" step="0.01" value={it.discount} onChange={(e) => updateLine(idx, 'discount', e.target.value)} placeholder={t('purchase.discount')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
                    <input type="number" min="0" max="100" step="0.01" list="purchase-gst-options" value={it.gstRate} onChange={(e) => updateLine(idx, 'gstRate', e.target.value)} placeholder={t('gst.rate')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                    <input value={it.hsnCode} onChange={(e) => updateLine(idx, 'hsnCode', e.target.value)} placeholder={t('gst.hsn')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-mono" />
                    <input value={it.batchNumber} onChange={(e) => updateLine(idx, 'batchNumber', e.target.value)} placeholder={t('purchase.batch')} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
                    <input type="date" value={it.expiryDate} onChange={(e) => updateLine(idx, 'expiryDate', e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs" />
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-slate-400 font-semibold">
                        {t('purchase.taxable')}: <span className="font-bold text-slate-700">{formatMoney(preview.lines[idx].taxable, currency)}</span> · {t('billing.gst')}: <span className="font-bold text-emerald-700">{formatMoney(round2(preview.lines[idx].cgst + preview.lines[idx].sgst + preview.lines[idx].igst), currency)}</span>
                      </span>
                      {form.items.length > 1 && (
                        <button onClick={() => removeLine(idx)} className="p-1 text-slate-300 hover:text-rose-500"><Trash2 className="w-3.5 h-3.5" /></button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              <datalist id="purchase-gst-options">
                {[0, 0.25, 1.5, 3, 5, 12, 18, 28, 40].map((r) => <option key={r} value={r} />)}
              </datalist>
              <button onClick={addLine} className="text-[11px] font-bold text-emerald-700 hover:underline flex items-center gap-1"><Plus className="w-3 h-3" /> {t('purchase.addLine')}</button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('supplier.notes')} rows={2} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 text-[11px] space-y-1">
                <div className="flex justify-between"><span>{t('purchase.taxable')}</span><span className="font-bold">{formatMoney(round2(preview.subtotal - preview.discountTotal), currency)}</span></div>
                {preview.igstTotal > 0 ? (
                  <div className="flex justify-between"><span>{t('gst.igst')}</span><span className="font-bold">{formatMoney(preview.igstTotal, currency)}</span></div>
                ) : (
                  <>
                    <div className="flex justify-between"><span>{t('gst.cgst')}</span><span className="font-bold">{formatMoney(preview.cgstTotal, currency)}</span></div>
                    <div className="flex justify-between"><span>{t('gst.sgst')}</span><span className="font-bold">{formatMoney(preview.sgstTotal, currency)}</span></div>
                  </>
                )}
                <div className="flex justify-between border-t border-slate-200 pt-1"><span className="font-black">{t('purchase.grandTotal')}</span><span className="font-black text-emerald-700">{formatMoney(preview.grandTotal, currency)}</span></div>
              </div>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setForm(null)} className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">{t('common.cancel')}</button>
              <button onClick={savePurchase} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {t('purchase.save')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Void confirmation */}
      {voiding && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm"><Ban className="w-5 h-5" /> {t('purchase.voidConfirm', voiding.purchase_no)}</div>
            <p className="text-xs text-slate-500">{t('purchase.voidNote')}</p>
            <div className="flex gap-2">
              <button onClick={() => setVoiding(null)} className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">{t('common.cancel')}</button>
              <button onClick={handleVoid} className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">{t('purchase.void')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
