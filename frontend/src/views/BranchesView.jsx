import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/format';
import {
  Building, Plus, Pencil, Trash2, Loader2, AlertTriangle, CheckCircle2, X
} from 'lucide-react';

const emptyForm = {
  id: null, name: '', code: '', address: '', phone: '',
  legalName: '', gstin: '', state: '', stateCode: '', registeredAddress: '', gstRegistrationType: 'REGULAR'
};

export default function BranchesView() {
  const { currentShop, canModule, t } = useAuth();
  const currency = currentShop?.currency || 'INR (₹)';
  const canAdd = canModule('settings', 'add');
  const canEdit = canModule('settings', 'edit');
  const canDelete = canModule('settings', 'full');

  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const loadBranches = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/branches?includeInactive=true');
      setBranches(data.branches || []);
      setError(null);
    } catch (e) {
      setError(e.message || 'Failed to load branches');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadBranches(); }, [currentShop]);

  const saveBranch = async () => {
    setError(null);
    if (!form.name.trim()) { setError('Branch name is required'); return; }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(), code: form.code.trim(), address: form.address.trim(), phone: form.phone.trim(),
        legalName: form.legalName.trim() || undefined,
        gstin: form.gstin.trim() || undefined,
        state: form.state.trim() || undefined,
        stateCode: form.stateCode.trim() || undefined,
        registeredAddress: form.registeredAddress.trim() || undefined,
        gstRegistrationType: form.gstRegistrationType || 'REGULAR'
      };
      if (form.id) {
        const data = await apiRequest(`/branches/${form.id}`, 'PUT', payload);
        setNotice(data.message || 'Branch updated');
      } else {
        const data = await apiRequest('/branches', 'POST', payload);
        setNotice(data.message || 'Branch created');
      }
      setForm(null);
      await loadBranches();
    } catch (e) {
      setError(e.message || 'Failed to save branch');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setError(null);
    try {
      const data = await apiRequest(`/branches/${deleting.id}`, 'DELETE');
      setNotice(data.message || (data.mode === 'DEACTIVATED' ? t('branches.deactivated') : t('branches.deleted')));
      setDeleting(null);
      await loadBranches();
    } catch (e) {
      setError(e.message || 'Failed to delete branch');
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight">{t('branches.title')}</h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('branches.subtitle')}</p>
        </div>
        {canAdd && (
          <button onClick={() => setForm({ ...emptyForm })} className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 transition active:scale-95">
            <Plus className="w-4 h-4" /> {t('branches.add')}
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

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        {loading ? (
          <div className="p-10 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-emerald-600" /></div>
        ) : branches.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400">{t('branches.noBranches')}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-slate-500 text-left">
                <tr>
                  <th className="px-4 py-2.5 font-bold">{t('branches.name')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('branches.code')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('gst.gstin')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('branches.address')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('branches.customers')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('branches.invoices')}</th>
                  <th className="px-4 py-2.5 font-bold text-right">{t('branches.totalSales')}</th>
                  <th className="px-4 py-2.5 font-bold">{t('billing.status')}</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {branches.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-bold text-slate-800 flex items-center gap-2">
                      <Building className="w-3.5 h-3.5 text-slate-400" />{b.name}
                    </td>
                    <td className="px-4 py-2.5">{b.code || '—'}</td>
                    <td className="px-4 py-2.5 font-mono text-[10px]">{b.gstin || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-500 max-w-[200px] truncate">{b.address || '—'}</td>
                    <td className="px-4 py-2.5 text-right">{b.customer_count}</td>
                    <td className="px-4 py-2.5 text-right">{b.invoice_count}</td>
                    <td className="px-4 py-2.5 text-right font-black">{formatMoney(b.total_sales, currency)}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${b.is_active ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'}`}>
                        {b.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      {canEdit && (
                        <button
                          onClick={() => setForm({
                            id: b.id, name: b.name, code: b.code || '', address: b.address || '', phone: b.phone || '',
                            legalName: b.legal_name || '', gstin: b.gstin || '',
                            state: b.state || '', stateCode: b.state_code || '',
                            registeredAddress: b.registered_address || '',
                            gstRegistrationType: b.gst_registration_type || 'REGULAR'
                          })}
                          className="p-1.5 text-slate-400 hover:text-blue-600" title="Edit"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => setDeleting(b)} className="p-1.5 text-slate-400 hover:text-rose-600" title="Delete"><Trash2 className="w-4 h-4" /></button>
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
              <span className="font-bold text-sm text-slate-800 flex items-center gap-2"><Building className="w-4 h-4 text-emerald-600" />{form.id ? 'Edit Branch' : t('branches.add')}</span>
              <button onClick={() => setForm(null)} className="p-1 hover:bg-slate-100 rounded-lg"><X className="w-4 h-4" /></button>
            </div>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder={t('branches.name')} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder={`${t('branches.code')} (optional)`} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder={`${t('branches.address')} (optional)`} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={`${t('branches.phone')} (optional)`} className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs" />

            <div className="pt-2 border-t border-slate-100">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 mb-2">{t('gst.branchGstTitle')}</div>
              <div className="grid grid-cols-2 gap-2.5">
                <input value={form.legalName} onChange={(e) => setForm({ ...form, legalName: e.target.value })} placeholder={t('gst.legalName')} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} placeholder={t('gst.gstin')} maxLength={15} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-mono uppercase" />
                <input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder={t('gst.state')} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <input value={form.stateCode} onChange={(e) => setForm({ ...form, stateCode: e.target.value.replace(/\D/g, '').slice(0, 2) })} placeholder={t('gst.stateCode')} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs" />
                <select value={form.gstRegistrationType} onChange={(e) => setForm({ ...form, gstRegistrationType: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs col-span-2">
                  <option value="REGULAR">{t('gst.regular')}</option>
                  <option value="COMPOSITION">{t('gst.composition')}</option>
                  <option value="UNREGISTERED">{t('gst.unregistered')}</option>
                </select>
                <textarea value={form.registeredAddress} onChange={(e) => setForm({ ...form, registeredAddress: e.target.value })} placeholder={t('gst.registeredAddress')} rows={2} className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs col-span-2" />
              </div>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setForm(null)} className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Cancel</button>
              <button onClick={saveBranch} disabled={saving} className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50 flex items-center justify-center gap-2">
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {form.id ? 'Save Changes' : t('branches.add')}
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
            <p className="text-xs text-slate-500">If this branch has customers or billing history it will be deactivated instead — all records stay intact.</p>
            <div className="flex gap-2">
              <button onClick={() => setDeleting(null)} className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold">Cancel</button>
              <button onClick={handleDelete} className="flex-1 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
