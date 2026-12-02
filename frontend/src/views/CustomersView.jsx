import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';
import {
  UserRound, Search, Plus, Pencil, Trash2, Eye, Loader2, AlertTriangle,
  CheckCircle2, X, Phone, ReceiptText
} from 'lucide-react';

const emptyForm = { id: null, name: '', mobile: '', email: '', address: '', branchId: '' };

export default function CustomersView() {
  const { currentShop, canModule, t } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';
  const canAdd = canModule('customers', 'add');
  const canEdit = canModule('customers', 'edit');
  const canDelete = canModule('customers', 'full');

  const [branches, setBranches] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState('');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [history, setHistory] = useState(null);

  const loadCustomers = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (branchFilter) params.set('branchId', branchFilter);
      const data = await apiRequest(`/customers?${params.toString()}`);
      setCustomers(data.customers || []);
    } catch (e) {
      setError(e.message || 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    apiRequest('/branches').then((d) => setBranches(d.branches || [])).catch(() => {});
  }, [currentShop]);

  useEffect(() => {
    const id = setTimeout(loadCustomers, 300);
    return () => clearTimeout(id);
  }, [search, branchFilter, currentShop]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveCustomer = async () => {
    setError(null);
    if (!form.name.trim() || !form.mobile.trim() || !form.branchId) {
      setError('Name, mobile number and branch are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        branchId: form.branchId,
        name: form.name.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim() || undefined,
        address: form.address.trim() || undefined
      };
      if (form.id) {
        const data = await apiRequest(`/customers/${form.id}`, 'PUT', payload);
        setNotice(data.message || 'Customer updated');
      } else {
        const data = await apiRequest('/customers', 'POST', payload);
        setNotice(data.message || 'Customer added');
      }
      setForm(null);
      await loadCustomers();
    } catch (e) {
      setError(e.message || 'Failed to save customer');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setError(null);
    try {
      const data = await apiRequest(`/customers/${deleting.id}`, 'DELETE');
      setNotice(data.message || (data.mode === 'ARCHIVED' ? t('customers.archived') : t('customers.deleted')));
      setDeleting(null);
      await loadCustomers();
    } catch (e) {
      setError(e.message || 'Failed to delete customer');
    }
  };

  const openHistory = async (customer) => {
    setError(null);
    try {
      const data = await apiRequest(`/customers/${customer.id}/history`);
      setHistory(data);
    } catch (e) {
      setError(e.message || 'Failed to load purchase history');
    }
  };

  const openInvoiceFromHistory = async (invoiceId) => {
    try {
      const data = await apiRequest(`/billing/invoices/${invoiceId}`);
      setHistory({ ...history, openedInvoice: data });
    } catch (e) {
      setError(e.message || 'Failed to open invoice');
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('customers.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('customers.subtitle')}</p>
        </div>
        {canAdd && (
          <button
            onClick={() => setForm({ ...emptyForm, branchId: branchFilter || (branches[0]?.id ? String(branches[0].id) : '') })}
            className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition active:scale-95"
          >
            <Plus className="w-4 h-4" /> {t('customers.add')}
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

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('customers.search')}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium"
          />
        </div>
        <select value={branchFilter} onChange={(e) => setBranchFilter(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold">
          <option value="">All branches</option>
          {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>

      {/* List */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : customers.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">{t('customers.noCustomers')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-bold">{t('billing.name')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('billing.mobile')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('customers.branch')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('customers.purchases')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('customers.totalSpent')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <div className="font-bold text-slate-800 flex items-center gap-2"><UserRound className="w-3.5 h-3.5 text-slate-400" />{c.name}</div>
                      {c.email && <div className="text-[10px] text-slate-400">{c.email}</div>}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-600">{c.mobile}</td>
                    <td className="px-4 py-2.5">{c.branch_name}</td>
                    <td className="px-4 py-2.5 text-right">{c.purchase_count}</td>
                    <td className="px-4 py-2.5 text-right font-black">{formatMoney(c.total_spent, currency)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button onClick={() => openHistory(c)} className="p-1.5 text-slate-400 hover:text-emerald-600" title={t('customers.history')}><Eye className="w-4 h-4" /></button>
                      {canEdit && (
                        <button
                          onClick={() => setForm({
                            id: c.id, name: c.name, mobile: c.mobile, email: c.email || '',
                            address: c.address || '', branchId: String(c.branch_id)
                          })}
                          className="p-1.5 text-slate-400 hover:text-blue-600" title="Edit"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => setDeleting(c)} className="p-1.5 text-slate-400 hover:text-rose-600" title="Delete"><Trash2 className="w-4 h-4" /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add/Edit modal */}
      {form && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-800 flex items-center gap-2"><UserRound className="w-4 h-4 text-emerald-600" />{form.id ? 'Edit Customer' : t('customers.add')}</span>
              <button onClick={() => setForm(null)} className="p-1 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('billing.name')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} placeholder={t('billing.mobile')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs">
              <option value="">{t('customers.branch')}...</option>
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Email (optional)" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Address (optional)" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <p className="text-[10px] text-slate-400">Customer records are unique per branch. The same mobile number may exist in different branches.</p>
            <div className="flex gap-2">
              <button onClick={() => setForm(null)} className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Cancel</button>
              <button onClick={saveCustomer} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {form.id ? 'Save Changes' : t('customers.add')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleting && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm"><AlertTriangle className="w-5 h-5" /> Delete {deleting.name}?</div>
            <p className="text-xs text-slate-500">If this customer has purchase history, they will be archived and their history preserved. The mobile number can be re-registered afterwards.</p>
            <div className="flex gap-2">
              <button onClick={() => setDeleting(null)} className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Cancel</button>
              <button onClick={handleDelete} className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Delete</button>
            </div>
          </div>
        </div>
      )}

      {/* Purchase history modal */}
      {history && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-start justify-center overflow-y-auto p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl my-8">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <span className="font-bold text-sm text-slate-800 flex items-center gap-2"><ReceiptText className="w-4 h-4 text-emerald-600" /> {history.customer.name} · {history.customer.mobile}</span>
                <span className="text-[10px] text-slate-400">{t('customers.branch')}: {history.branch.name} (history is branch-specific)</span>
              </div>
              <button onClick={() => setHistory(null)} className="p-1 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-4 grid grid-cols-3 gap-3 text-center">
              <div className="bg-slate-50 rounded-xl p-3">
                <div className="text-lg font-black text-slate-800">{history.summary.purchaseCount}</div>
                <div className="text-[10px] text-slate-400 font-semibold">{t('customers.purchases')}</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <div className="text-lg font-black text-emerald-700">{formatMoney(history.summary.totalSpent, currency)}</div>
                <div className="text-[10px] text-slate-400 font-semibold">{t('customers.totalSpent')}</div>
              </div>
              <div className="bg-slate-50 rounded-xl p-3">
                <div className="text-lg font-black text-slate-800">{history.branch.name}</div>
                <div className="text-[10px] text-slate-400 font-semibold">{t('customers.branch')}</div>
              </div>
            </div>
            <div className="px-4 pb-4 max-h-72 overflow-y-auto">
              {history.invoices.length === 0 ? (
                <div className="text-center text-xs text-slate-400 py-6">No purchases yet in this branch</div>
              ) : (
                <table className="w-full text-xs">
                  <thead className="text-slate-500 text-left">
                    <tr>
                      <th className="py-1.5 font-bold">{t('billing.invoiceNo')}</th>
                      <th className="py-1.5 font-bold">{t('billing.date')}</th>
                      <th className="py-1.5 font-bold text-right">{t('billing.amount')}</th>
                      <th className="py-1.5 font-bold">{t('billing.status')}</th>
                      <th className="py-1.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {history.invoices.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2 font-bold text-slate-700">{inv.invoice_no}</td>
                        <td className="py-2 text-slate-500">{new Date(inv.created_at).toLocaleString()}</td>
                        <td className="py-2 text-right font-black">{formatMoney(inv.grand_total, currency)}</td>
                        <td className="py-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${inv.is_voided ? 'bg-rose-100 text-rose-600' : 'bg-emerald-100 text-emerald-700'}`}>
                            {inv.is_voided ? t('billing.voided') : t('billing.paid')}
                          </span>
                        </td>
                        <td className="py-2 text-right">
                          <button onClick={() => openInvoiceFromHistory(inv.id)} className="text-[10px] font-bold text-emerald-700 hover:underline">Open</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            {history.openedInvoice && (
              <div className="px-4 pb-4">
                <div className="rounded-xl border border-slate-200 p-3 text-xs">
                  <div className="flex justify-between font-bold mb-1">
                    <span>{history.openedInvoice.invoice.invoice_no}</span>
                    <span>{formatMoney(history.openedInvoice.invoice.grand_total, currency)} · {history.openedInvoice.invoice.payment_method}</span>
                  </div>
                  <table className="w-full">
                    <tbody className="divide-y divide-slate-50">
                      {history.openedInvoice.items.map((it) => (
                        <tr key={it.id}>
                          <td className="py-1">{it.product_name}</td>
                          <td className="py-1 text-right">×{it.quantity}</td>
                          <td className="py-1 text-right font-semibold">{formatMoney(it.line_total, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex justify-between mt-1 text-[10px] text-slate-500">
                    <span>{t('billing.subtotal')} {formatMoney(history.openedInvoice.invoice.subtotal, currency)} · {t('billing.discount')} {formatMoney(history.openedInvoice.invoice.discount_total, currency)} · {t('billing.gst')} {formatMoney(history.openedInvoice.invoice.tax_total, currency)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
