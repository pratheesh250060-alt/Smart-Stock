import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Users, UserPlus, Shield, CheckCircle2, AlertCircle,
  X, Pencil, Trash2, MapPin, Hash, Loader2, UserX, UserCheck
} from 'lucide-react';

const LEVEL_OPTIONS = [
  { value: 'NONE', label: 'No Access' },
  { value: 'VIEW', label: 'View Only' },
  { value: 'ADD', label: 'View + Add' },
  { value: 'EDIT', label: 'View + Add + Edit' },
  { value: 'FULL', label: 'Full Access' }
];

const MODULES = [
  { key: 'dashboard', label: 'Dashboard', desc: 'Overview metrics and quick actions', readOnly: true },
  { key: 'products', label: 'Products & Categories', desc: 'Catalog, categories, suppliers, and pricing' },
  { key: 'inventory', label: 'Inventory', desc: 'Stock in, stock out, transfers, returns, and adjustments' },
  { key: 'billing', label: 'Billing & POS', desc: 'POS sales, invoices, self-scan verification, and voiding' },
  { key: 'locations', label: 'Locations & Shelves', desc: 'Sections, racks, shelves, and capacity' },
  { key: 'batches', label: 'Batches', desc: 'Batch records and batch QR labels' },
  { key: 'expiry', label: 'Expiry & Alerts', desc: 'Expiry warnings and stock alerts' },
  { key: 'customers', label: 'Customers', desc: 'Customer records and purchase history' },
  { key: 'reports', label: 'Reports & Analytics', desc: 'Stock, sales, GST, and valuation reports', readOnly: true },
  { key: 'staff', label: 'Staff Management', desc: 'Invite staff and assign permissions' },
  { key: 'settings', label: 'Shop Settings', desc: 'Store details, branches, backup, and rules' },
  { key: 'ai', label: 'AI Analytics', desc: 'Gemini AI insights and reports', readOnly: true }
];

const DEFAULT_MODULES = {
  dashboard: 'VIEW',
  products: 'VIEW',
  inventory: 'EDIT',
  billing: 'EDIT',
  locations: 'VIEW',
  batches: 'VIEW',
  expiry: 'VIEW',
  customers: 'EDIT',
  reports: 'NONE',
  staff: 'NONE',
  settings: 'NONE',
  ai: 'NONE'
};

const LEVEL_LABELS = Object.fromEntries(LEVEL_OPTIONS.map((o) => [o.value, o.label]));

function modulesFromStaff(staff) {
  if (staff?.modules && typeof staff.modules === 'object') {
    return { ...DEFAULT_MODULES, ...staff.modules };
  }
  const p = staff?.permissions || {};
  return {
    dashboard: p.view_inventory || p.view_reports ? 'VIEW' : 'NONE',
    products: p.add_products ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    inventory: p.stock_in && p.stock_out ? 'EDIT' : (p.stock_in || p.stock_out) ? 'ADD' : p.view_inventory ? 'VIEW' : 'NONE',
    billing: p.stock_out ? (p.manage_customers ? 'EDIT' : 'ADD') : p.manage_customers ? 'VIEW' : p.view_inventory ? 'VIEW' : 'NONE',
    locations: p.add_locations ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    batches: p.stock_in ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    expiry: p.stock_in ? 'EDIT' : p.view_inventory ? 'VIEW' : 'NONE',
    customers: p.manage_customers ? 'EDIT' : 'NONE',
    reports: p.view_reports ? 'VIEW' : 'NONE',
    staff: p.manage_staff ? 'FULL' : 'NONE',
    settings: p.change_settings ? 'FULL' : 'NONE',
    ai: p.use_ai ? 'VIEW' : 'NONE'
  };
}

export default function StaffView() {
  const { currentShop, isOwner, canModule, user, t } = useAuth();
  const canAddStaff = canModule('staff', 'add');
  const canEditStaff = canModule('staff', 'edit');
  const canFullStaff = canModule('staff', 'full');

  const [staff, setStaff] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState(null);
  const [formLoading, setFormLoading] = useState(false);
  const [formError, setFormError] = useState(null);

  const [form, setForm] = useState({
    fullName: '', email: '', phone: '', tempPassword: 'Staff@123',
    employeeId: '', role: 'STAFF', locationId: '', isActive: true, modules: { ...DEFAULT_MODULES }
  });

  const [confirmAction, setConfirmAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchStaff = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/staff');
      setStaff(data.staff || []);
    } catch (err) {
      setError(err.message || 'Failed to load staff list');
    } finally {
      setLoading(false);
    }
  };

  const fetchLocations = async () => {
    try {
      const data = await apiRequest('/locations');
      setLocations(data.allLocations || []);
    } catch (e) {
      // Location assignment is optional; the page still works without it.
      setLocations([]);
    }
  };

  useEffect(() => {
    fetchStaff();
    fetchLocations();
  }, [currentShop]);

  const showNotice = (type, message) => {
    setNotice({ type, message });
    setTimeout(() => setNotice(null), 5000);
  };

  const openAddModal = () => {
    setEditingStaff(null);
    setForm({
      fullName: '', email: '', phone: '', tempPassword: 'Staff@123',
      employeeId: '', role: 'STAFF', locationId: '', isActive: true, modules: { ...DEFAULT_MODULES }
    });
    setFormError(null);
    setFormOpen(true);
  };

  const openEditModal = (s) => {
    setEditingStaff(s);
    setForm({
      fullName: s.full_name || '',
      email: s.email || '',
      phone: s.phone || '',
      tempPassword: '',
      employeeId: s.employee_id || '',
      role: s.role || 'STAFF',
      locationId: s.location_id ? String(s.location_id) : '',
      isActive: !!s.is_active,
      modules: modulesFromStaff(s)
    });
    setFormError(null);
    setFormOpen(true);
  };

  const updateForm = (key, value) => setForm((prev) => ({ ...prev, [key]: value }));
  const updateModule = (key, value) => setForm((prev) => ({
    ...prev,
    modules: { ...prev.modules, [key]: value }
  }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormLoading(true);
    setFormError(null);
    try {
      const payload = {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone || null,
        role: form.role,
        locationId: form.locationId ? Number(form.locationId) : null,
        permissions: { modules: form.modules },
        staffId: form.employeeId || undefined
      };

      if (editingStaff) {
        payload.isActive = form.isActive;
        if (form.tempPassword) payload.tempPassword = form.tempPassword;
        const res = await apiRequest(`/staff/${editingStaff.staff_id}`, 'PUT', payload);
        showNotice('success', res.message || t('staff.updated'));
      } else {
        if (form.tempPassword) payload.tempPassword = form.tempPassword;
        const res = await apiRequest('/staff/invite', 'POST', payload);
        const emailNote = res.inviteEmail?.sent
          ? ' Invitation email sent.'
          : ' Invitation email was not sent (SMTP not configured); share the temporary password securely.';
        const staffId = res.staff?.employee_id ? ` Staff ID: ${res.staff.employee_id}.` : '';
        const password = res.tempPassword ? ` ${t('staff.tempPassword')}: ${res.tempPassword}.` : '';
        showNotice('success', `${res.message || t('staff.added')}${staffId}${password}${emailNote}`);
      }
      setFormOpen(false);
      await fetchStaff();
    } catch (err) {
      setFormError(err.message || 'Failed to save staff member');
    } finally {
      setFormLoading(false);
    }
  };

  const runAction = async () => {
    if (!confirmAction) return;
    setActionLoading(true);
    try {
      const { type, staff: member } = confirmAction;
      if (type === 'revoke') {
        await apiRequest(`/staff/${member.staff_id}/revoke`, 'POST');
        showNotice('success', t('staff.revokeSuccess'));
      } else if (type === 'activate') {
        const res = await apiRequest(`/staff/${member.staff_id}/activate`, 'POST');
        showNotice('success', res.message || 'Staff access restored');
      } else if (type === 'remove') {
        const res = await apiRequest(`/staff/${member.staff_id}`, 'DELETE');
        showNotice('success', res.message || t('staff.removeSuccess'));
      }
      setConfirmAction(null);
      await fetchStaff();
    } catch (err) {
      showNotice('error', err.message || 'Action failed');
    } finally {
      setActionLoading(false);
    }
  };

  const activeCount = staff.filter((s) => s.is_active).length;

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-rose-100 text-rose-700 rounded-xl">
              <Users className="w-5 h-5" />
            </span>
            {t('staff.title')}
          </h2>
          <p className="text-xs text-slate-500 mt-1">{t('staff.subtitle')}</p>
        </div>

        {canAddStaff && (
          <button
            onClick={openAddModal}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95"
          >
            <UserPlus className="w-4 h-4" />
            <span>{t('staff.add')}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('staff.title')}</p>
          <p className="text-2xl font-black text-slate-900 mt-1">{staff.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('common.active')}</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{activeCount}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">{t('staff.accountInactive')}</p>
          <p className="text-2xl font-black text-rose-600 mt-1">{staff.length - activeCount}</p>
        </div>
      </div>

      {notice && (
        <div className={`p-4 rounded-2xl text-xs font-semibold flex items-center justify-between gap-2 animate-in fade-in border ${
          notice.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <div className="flex items-center gap-2">
            {notice.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{notice.message}</span>
          </div>
          <button onClick={() => setNotice(null)} className="p-1 rounded-lg hover:bg-black/5">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Staff List */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> {t('staff.loading')}
          </div>
        ) : staff.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">{t('staff.empty')}</p>
            <p>{t('staff.emptyHint')}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {staff.map((s) => {
              const isSelf = String(s.user_id) === String(user?.id);
              const staffModules = modulesFromStaff(s);
              return (
                <div key={s.staff_id} className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className={`w-10 h-10 rounded-2xl text-white flex items-center justify-center font-bold text-sm shadow-xs flex-shrink-0 ${s.is_active ? 'bg-slate-900' : 'bg-slate-400'}`}>
                      {s.full_name ? s.full_name[0].toUpperCase() : 'S'}
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 text-sm flex flex-wrap items-center gap-2">
                        <span className="truncate">{s.full_name}</span>
                        <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-bold uppercase">
                          {s.role}
                        </span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          s.is_active ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                        }`}>
                          {s.is_active ? t('staff.accountActive') : t('staff.accountInactive')}
                        </span>
                        {isSelf && (
                          <span className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded text-[10px] font-bold uppercase">You</span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 font-mono mt-0.5 truncate">
                        {s.email} {s.phone ? `· ${s.phone}` : ''}
                      </p>
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <Hash className="w-3 h-3" /> {s.employee_id || '—'}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" /> {s.location_name ? `${s.location_name} (${s.location_code})` : t('staff.noLocation')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col lg:items-end gap-2 flex-shrink-0">
                    <div className="flex flex-wrap gap-1 max-w-md justify-start lg:justify-end">
                      {MODULES.map((m) => {
                        const level = staffModules[m.key];
                        if (!level || level === 'NONE') return null;
                        return (
                          <span key={m.key} className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded text-[10px] font-medium border border-emerald-200/60">
                            {m.label}: {LEVEL_LABELS[level] || level}
                          </span>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canEditStaff && (
                        <button
                          onClick={() => openEditModal(s)}
                          className="p-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg transition"
                          title={t('staff.edit')}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canFullStaff && (s.is_active ? (
                        <button
                          onClick={() => setConfirmAction({ type: 'revoke', staff: s })}
                          disabled={isSelf}
                          className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed"
                          title={t('staff.revoke')}
                        >
                          <UserX className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirmAction({ type: 'activate', staff: s })}
                          className="p-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg transition"
                          title={t('staff.activate')}
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                        </button>
                      ))}
                      {canFullStaff && (
                        <button
                          onClick={() => setConfirmAction({ type: 'remove', staff: s })}
                          disabled={isSelf}
                          className="p-1.5 bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 rounded-lg transition disabled:opacity-40 disabled:cursor-not-allowed"
                          title={t('staff.remove')}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {staff.length > 0 && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 text-[11px] text-slate-400">
            {t('staff.auditNote')}
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-100 flex flex-col max-h-[92vh]">
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 bg-slate-50">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">
                    {editingStaff ? t('staff.editTitle') : t('staff.addTitle')}
                  </h3>
                  <p className="text-xs text-slate-400">{currentShop?.name}</p>
                </div>
              </div>
              <button onClick={() => setFormOpen(false)} className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
              {formError && (
                <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{t('staff.fullName')} *</label>
                  <input
                    type="text" required value={form.fullName}
                    onChange={(e) => updateForm('fullName', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{t('staff.email')} *</label>
                  <input
                    type="email" required value={form.email}
                    onChange={(e) => updateForm('email', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{t('staff.phone')}</label>
                  <input
                    type="tel" value={form.phone}
                    onChange={(e) => updateForm('phone', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{t('staff.staffId')}</label>
                  <input
                    type="text" value={form.employeeId}
                    onChange={(e) => updateForm('employeeId', e.target.value.toUpperCase())}
                    placeholder="STF-1001"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono uppercase"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">{t('staff.staffIdHint')}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{t('staff.role')}</label>
                  <select
                    value={form.role}
                    onChange={(e) => updateForm('role', e.target.value)}
                    disabled={!isOwner && editingStaff?.role === 'ADMIN'}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="STAFF">{t('common.staff')}</option>
                    {isOwner && <option value="ADMIN">{t('common.admin')}</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{t('staff.location')}</label>
                  <select
                    value={form.locationId}
                    onChange={(e) => updateForm('locationId', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="">{t('staff.noLocation')}</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
                    ))}
                  </select>
                </div>
              </div>

              {!editingStaff ? (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">{t('staff.tempPassword')} *</label>
                  <input
                    type="text" required value={form.tempPassword}
                    onChange={(e) => updateForm('tempPassword', e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">The staff member can change this after signing in.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <label className="flex items-center gap-2 p-3 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer">
                    <input
                      type="checkbox" checked={form.isActive}
                      onChange={(e) => updateForm('isActive', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span className="text-xs font-semibold text-slate-700">{t('staff.accountActive')}</span>
                  </label>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Reset password / PIN (optional)</label>
                    <input
                      type="text" value={form.tempPassword}
                      onChange={(e) => updateForm('tempPassword', e.target.value)}
                      placeholder="Leave blank to keep the current password"
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">Setting a new password signs this staff member out of all devices.</p>
                  </div>
                </div>
              )}

              <div className="pt-1">
                <label className="block text-xs font-bold text-slate-800 mb-2 uppercase tracking-wider">
                  {t('staff.permissionsMatrix')}
                </label>
                <div className="space-y-2 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  {MODULES.map((m) => {
                    const ownerOnly = m.key === 'staff' || m.key === 'settings';
                    const disabled = (ownerOnly && !isOwner) || (editingStaff?.role === 'ADMIN' && !isOwner);
                    const options = m.readOnly
                      ? LEVEL_OPTIONS.filter((o) => o.value === 'NONE' || o.value === 'VIEW')
                      : LEVEL_OPTIONS;
                    return (
                      <div
                        key={m.key}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-xl ${
                          disabled ? 'opacity-50' : 'bg-white'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-800">
                            {m.label}
                            {m.readOnly && (
                              <span className="ml-2 text-[9px] font-bold uppercase tracking-wider text-slate-400">Read-only</span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-400">{m.desc}</div>
                        </div>
                        <select
                          value={form.modules[m.key] || 'NONE'}
                          onChange={(e) => updateModule(m.key, e.target.value)}
                          disabled={disabled}
                          className="w-full sm:w-48 px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-[11px] font-medium disabled:cursor-not-allowed"
                        >
                          {options.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                  <p className="text-[10px] text-slate-400 px-1">
                    Only the shop owner can grant Staff Management or Shop Settings access. Dashboard, Reports, and AI are limited to View.
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button" onClick={() => setFormOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-medium hover:bg-slate-50"
                >
                  {t('staff.cancel')}
                </button>
                <button
                  type="submit" disabled={formLoading}
                  className="px-6 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 shadow-md disabled:opacity-60 flex items-center gap-2"
                >
                  {formLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  {formLoading ? t('common.saving') : editingStaff ? t('staff.save') : t('staff.create')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-100">
            <div className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className={`p-2.5 rounded-xl ${
                  confirmAction.type === 'remove'
                    ? 'bg-rose-50 text-rose-600'
                    : confirmAction.type === 'revoke'
                      ? 'bg-amber-50 text-amber-600'
                      : 'bg-emerald-50 text-emerald-600'
                }`}>
                  <Shield className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">
                  {confirmAction.type === 'remove'
                    ? t('staff.remove')
                    : confirmAction.type === 'revoke'
                      ? t('staff.revoke')
                      : t('staff.activate')}
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmAction.type === 'remove'
                  ? t('staff.removeConfirm')
                  : confirmAction.type === 'revoke'
                    ? t('staff.revokeConfirm')
                    : 'Restore access for this staff member? Their shops, permissions, and history are unchanged.'}
              </p>
              <div className="text-[11px] text-slate-400 font-mono">
                {confirmAction.staff.employee_id} · {confirmAction.staff.full_name}
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setConfirmAction(null)} disabled={actionLoading}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-100 disabled:opacity-60"
              >
                {t('staff.cancel')}
              </button>
              <button
                onClick={runAction} disabled={actionLoading}
                className={`py-2.5 px-5 rounded-xl text-white font-bold text-xs shadow-md transition active:scale-95 disabled:opacity-60 flex items-center gap-2 ${
                  confirmAction.type === 'remove'
                    ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20'
                    : confirmAction.type === 'revoke'
                      ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20'
                      : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                }`}
              >
                {actionLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                {t('common.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
