import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';
import {
  Truck, Plus, Pencil, Archive, Loader2, AlertTriangle, CheckCircle2, X, Search
} from 'lucide-react';

const emptyForm = {
  id: null, name: '', companyName: '', mobile: '', email: '', address: '',
  city: '', gstin: '', state: '', stateCode: '', pinCode: '', branchId: '', notes: ''
};

const SUPPLIER_STATES = [
  { code: '01', name: 'Jammu & Kashmir' }, { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' }, { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' }, { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' }, { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' }, { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' }, { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' }, { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' }, { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' }, { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' }, { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' }, { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' }, { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra & Nagar Haveli and Daman & Diu' },
  { code: '27', name: 'Maharashtra' }, { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' }, { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' }, { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' }, { code: '35', name: 'Andaman & Nicobar Islands' },
  { code: '36', name: 'Telangana' }, { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' }, { code: '97', name: 'Other Territory' }
];

export default function SuppliersView() {
  const { currentShop, canModule, t } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';
  const canAdd = canModule('products', 'add');
  const canEdit = canModule('products', 'edit');
  const canDelete = canModule('products', 'full');

  const [suppliers, setSuppliers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ACTIVE');
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (statusFilter === 'ALL') params.set('includeArchived', 'true');
      const data = await apiRequest(`/suppliers?${params.toString()}`);
      let list = data.suppliers || [];
      if (statusFilter === 'ARCHIVED') list = list.filter((s) => s.status === 'ARCHIVED');
      setSuppliers(list);
      setError(null);
    } catch (e) {
      setError(e.message || 'Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    const id = setTimeout(loadSuppliers, 300);
    return () => clearTimeout(id);
  }, [loadSuppliers]);

  useEffect(() => {
    apiRequest('/branches')
      .then((d) => setBranches(d.branches || []))
      .catch(() => {});
  }, []);

  const saveSupplier = async () => {
    setError(null);
    if (!form.name.trim()) { setError(t('supplier.nameRequired')); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        companyName: form.companyName.trim() || undefined,
        mobile: form.mobile.trim() || undefined,
        email: form.email.trim() || undefined,
        address: form.address.trim() || undefined,
        city: form.city.trim() || undefined,
        state: form.state || undefined,
        stateCode: form.stateCode || undefined,
        pinCode: form.pinCode.trim() || undefined,
        gstin: form.gstin.trim() || undefined,
        branchId: form.branchId ? Number(form.branchId) : undefined,
        notes: form.notes.trim() || undefined
      };
      if (form.id) {
        const data = await apiRequest(`/suppliers/${form.id}`, 'PUT', payload);
        setNotice(data.message || t('supplier.updated'));
      } else {
        const data = await apiRequest('/suppliers', 'POST', payload);
        setNotice(data.message || t('supplier.created'));
      }
      setForm(null);
      await loadSuppliers();
    } catch (e) {
      setError(e.message || 'Failed to save supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleArchive = async () => {
    if (!archiving) return;
    setError(null);
    try {
      const data = await apiRequest(`/suppliers/${archiving.id}`, 'DELETE');
      setNotice(data.message || t('supplier.archived'));
      setArchiving(null);
      await loadSuppliers();
    } catch (e) {
      setError(e.message || 'Failed to archive supplier');
    }
  };

  const openDetail = async (s) => {
    setDetailLoading(true);
    setDetail({ loading: true });
    try {
      const data = await apiRequest(`/suppliers/${s.id}`);
      setDetail(data);
    } catch (e) {
      setError(e.message || 'Failed to load supplier details');
      setDetail(null);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('supplier.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('supplier.subtitle')}</p>
        </div>
        {canAdd && (
          <button onClick={() => setForm({ ...emptyForm })} className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition active:scale-95">
            <Plus className="w-4 h-4" /> {t('supplier.add')}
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
            placeholder={t('supplier.search')}
            className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-xs font-medium focus:ring-2 ring-emerald-500/30 outline-none"
          />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold">
          <option value="ACTIVE">{t('supplier.active')}</option>
          <option value="ARCHIVED">{t('supplier.archived')}</option>
          <option value="ALL">{t('supplier.all')}</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : suppliers.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">{t('supplier.none')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-bold">{t('supplier.code')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('supplier.name')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('supplier.mobile')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('gst.gstin')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('supplier.state')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('purchase.count')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('purchase.totalValue')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {suppliers.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 cursor-pointer" onClick={() => openDetail(s)}>
                    <td className="px-4 py-2.5 font-mono text-[10px] text-slate-500">{s.supplier_code}</td>
                    <td className="px-4 py-2.5 font-bold text-slate-800 flex items-center gap-2">
                      <Truck className="w-3.5 h-3.5 text-slate-400" />{s.name}
                      {s.status === 'ARCHIVED' && <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-slate-100 text-slate-400">{t('supplier.archived')}</span>}
                    </td>
                    <td className="px-4 py-2.5">{s.mobile || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-[10px]">{s.gstin || '—'}</td>
                    <td className="px-4 py-2.5">{s.state || '—'}</td>
                    <td className="px-4 py-2.5 text-right">{s.purchase_count ?? 0}</td>
                    <td className="px-4 py-2.5 text-right font-black">{formatMoney(s.total_purchased ?? 0, currency)}</td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                      {canEdit && (
                        <button
                          onClick={() => setForm({
                            id: s.id, name: s.name, companyName: s.company_name || '', mobile: s.mobile || '',
                            email: s.email || '', address: s.address || '', city: s.city || '',
                            gstin: s.gstin || '', state: s.state || '', stateCode: s.state_code || '',
                            pinCode: s.pin_code || '', branchId: s.branch_id ? String(s.branch_id) : '', notes: s.notes || ''
                          })}
                          className="p-1.5 text-slate-400 hover:text-blue-600" title={t('common.edit')}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && s.status === 'ACTIVE' && (
                        <button onClick={() => setArchiving(s)} className="p-1.5 text-slate-400 hover:text-rose-600" title={t('supplier.archive')}><Archive className="w-4 h-4" /></button>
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
          <div className="bg-white rounded-2xl w-full max-w-lg p-5 space-y-3 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-slate-800 flex items-center gap-2"><Truck className="w-4 h-4 text-emerald-600" />{form.id ? t('supplier.edit') : t('supplier.add')}</span>
              <button onClick={() => setForm(null)} className="p-1 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={`${t('supplier.name')} *`} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <div className="grid grid-cols-2 gap-2.5">
              <input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder={t('supplier.companyName')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
              <input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} placeholder={t('supplier.mobile')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
              <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder={t('supplier.email')} type="email" className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
              <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder={t('supplier.city')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
              <select value={form.branchId} onChange={(e) => setForm({ ...form, branchId: e.target.value })} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs">
                <option value="">{t('supplier.allBranches')}</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <input value={form.pinCode} onChange={(e) => setForm({ ...form, pinCode: e.target.value })} placeholder={t('supplier.pinCode')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            </div>
            <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder={t('supplier.address')} rows={2} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <div className="pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-2">{t('gst.supplierGstTitle')}</div>
              <div className="grid grid-cols-2 gap-2.5">
                <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder={t('gst.gstin')} maxLength={15} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-mono uppercase" />
                <select value={form.stateCode} onChange={(e) => {
                  const st = SUPPLIER_STATES.find((x) => x.code === e.target.value);
                  setForm({ ...form, stateCode: e.target.value, state: st ? st.name : '' });
                }} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs">
                  <option value="">{t('gst.state')}</option>
                  {SUPPLIER_STATES.map((s) => <option key={s.code} value={s.code}>{s.code} · {s.name}</option>)}
                </select>
              </div>
            </div>
            <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder={t('supplier.notes')} rows={2} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <div className="flex gap-2">
              <button onClick={() => setForm(null)} className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">{t('common.cancel')}</button>
              <button onClick={saveSupplier} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {form.id ? t('common.save') : t('supplier.add')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Archive confirmation */}
      {archiving && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-3">
            <div className="flex items-center gap-2 text-rose-600 font-bold text-sm"><Archive className="w-5 h-5" /> {t('supplier.archiveConfirm', archiving.name)}</div>
            <p className="text-xs text-slate-500">{t('supplier.archiveNote')}</p>
            <div className="flex gap-2">
              <button onClick={() => setArchiving(null)} className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">{t('common.cancel')}</button>
              <button onClick={handleArchive} className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">{t('supplier.archive')}</button>
            </div>
          </div>
        </div>
      )}

      {/* Detail drawer */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex justify-end">
          <div className="bg-white w-full max-w-xl h-full overflow-y-auto p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-black text-base text-slate-900 flex items-center gap-2"><Truck className="w-4 h-4 text-emerald-600" />{detail.supplier?.name}</div>
                <div className="text-[10px] text-slate-400 font-mono">{detail.supplier?.supplier_code}</div>
              </div>
              <button onClick={() => setDetail(null)} className="p-1 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
            {detailLoading ? (
              <div className="p-6 flex justify-center"><Loader2 className="w-5 h-5 animate-spin text-emerald-600" /></div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50"><div className="text-[10px] text-slate-400 font-bold uppercase">{t('supplier.companyName')}</div><div className="font-semibold">{detail.supplier?.company_name || '—'}</div></div>
                  <div className="p-3 rounded-xl bg-slate-50"><div className="text-[10px] text-slate-400 font-bold uppercase">{t('supplier.mobile')}</div><div className="font-semibold">{detail.supplier?.mobile || '—'}</div></div>
                  <div className="p-3 rounded-xl bg-slate-50"><div className="text-[10px] text-slate-400 font-bold uppercase">{t('gst.gstin')}</div><div className="font-mono text-[10px]">{detail.supplier?.gstin || '—'}</div></div>
                  <div className="p-3 rounded-xl bg-slate-50"><div className="text-[10px] text-slate-400 font-bold uppercase">{t('supplier.state')}</div><div className="font-semibold">{detail.supplier?.state || '—'}</div></div>
                  <div className="p-3 rounded-xl bg-emerald-50 col-span-2"><div className="text-[10px] text-emerald-700 font-bold uppercase">{t('purchase.totalValue')}</div><div className="font-black text-sm text-emerald-800">{formatMoney(detail.summary?.totalPurchased ?? 0, currency)} · {detail.summary?.purchaseCount ?? 0} {t('purchase.plural')}</div></div>
                </div>

                <div>
                  <div className="text-xs font-bold text-slate-700 mb-1.5">{t('purchase.title')}</div>
                  {(detail.purchases || []).length === 0 ? (
                    <div className="text-[11px] text-slate-400 p-3 rounded-xl bg-slate-50">{t('purchase.none')}</div>
                  ) : (
                    <div className="divide-y divide-slate-50 border border-slate-100 rounded-xl overflow-hidden">
                      {detail.purchases.map((p) => (
                        <div key={p.id} className="flex items-center justify-between px-3 py-2 text-[11px]">
                          <div>
                            <div className="font-bold font-mono">{p.purchase_no}</div>
                            <div className="text-slate-400">
                              {p.created_at ? new Date(p.created_at).toLocaleDateString() : ''}
                              {p.supplier_invoice_no ? ` · ${p.supplier_invoice_no}` : ''} · {p.supply_type || ''}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="font-black">{formatMoney(p.grand_total, currency)}</div>
                            <div className={`text-[9px] font-bold ${p.is_voided ? 'text-rose-500' : 'text-emerald-600'}`}>{p.is_voided ? 'VOID' : (p.payment_status || '')}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
