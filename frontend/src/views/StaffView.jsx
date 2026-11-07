import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Users, UserPlus, Shield, CheckCircle2, AlertCircle,
  Key, Lock, ShieldCheck, X
} from 'lucide-react';

export default function StaffView() {
  const { currentShop, isOwner } = useAuth();

  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Invite modal state
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [tempPassword, setTempPassword] = useState('Staff@123');

  // Permission checkboxes state (Step 13)
  const [perms, setPerms] = useState({
    view_inventory: true,
    add_products: false,
    add_locations: false,
    stock_in: true,
    stock_out: true,
    change_prices: false,
    view_reports: false,
    manage_staff: false,
    change_settings: false
  });

  const permissionList = [
    { key: 'view_inventory', label: 'View Inventory Catalog', desc: 'Browse products, current quantities, and locations' },
    { key: 'add_products', label: 'Add & Edit Products', desc: 'Create new catalog entries and configure variants' },
    { key: 'add_locations', label: 'Add & Manage Locations', desc: 'Create sections, racks, shelves, and set capacity' },
    { key: 'stock_in', label: 'Record Stock-In', desc: 'Receive deliveries, create batches, and assign shelves' },
    { key: 'stock_out', label: 'Record Stock-Out / Sales', desc: 'Process sales and dispatch stock' },
    { key: 'change_prices', label: 'Change Prices', desc: 'Revise purchase costs and retail selling prices' },
    { key: 'view_reports', label: 'View Reports & Valuation', desc: 'Inspect stock valuation and sales velocity analytics' },
    { key: 'manage_staff', label: 'Manage Staff Accounts', desc: 'Invite workers and assign permission policies' },
    { key: 'change_settings', label: 'Change Shop Settings', desc: 'Edit store details, backup data, and inventory rules' }
  ];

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

  useEffect(() => {
    fetchStaff();
  }, [currentShop]);

  const handleTogglePerm = (key) => {
    setPerms(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiRequest('/staff/invite', 'POST', {
        fullName,
        email,
        phone,
        tempPassword,
        permissions: perms,
        role: 'STAFF'
      });

      setSuccess(`Staff account created for ${fullName} (${email})! Assigned permissions active.`);
      setIsInviteModalOpen(false);
      setFullName('');
      setEmail('');
      setPhone('');
      fetchStaff();
      setTimeout(() => setSuccess(null), 4000);
    } catch (err) {
      setError(err.message || 'Failed to add staff member');
    }
  };

  const handleDeactivate = async (staffId) => {
    const confirm = window.confirm('Revoke access for this staff member?');
    if (!confirm) return;
    try {
      await apiRequest(`/staff/${staffId}`, 'DELETE');
      setSuccess('Staff access revoked');
      fetchStaff();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.message || 'Failed to revoke staff access');
    }
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-rose-100 text-rose-700 rounded-xl">
              <Users className="w-5 h-5" />
            </span>
            Staff Management & Access Control
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 13: Enforce granular role-based permissions with backend API verification and shop isolation
          </p>
        </div>

        {isOwner && (
          <button
            onClick={() => setIsInviteModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition active:scale-95"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add Staff Member</span>
          </button>
        )}
      </div>

      {success && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{success}</span>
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
          <div className="py-12 text-center text-slate-400 text-xs">Loading staff accounts...</div>
        ) : staff.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs space-y-2">
            <Users className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">No staff members enrolled</p>
            <p>You can invite cashiers, inventory clerks, and warehouse workers with granular rights.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {staff.map((s) => (
              <div key={s.staff_id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50 transition">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-sm shadow-xs">
                    {s.full_name ? s.full_name[0].toUpperCase() : 'S'}
                  </div>
                  <div>
                    <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                      <span>{s.full_name}</span>
                      <span className="px-2 py-0.5 bg-slate-100 text-slate-600 rounded text-[10px] font-bold uppercase">
                        {s.role}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">{s.email} {s.phone ? `• ${s.phone}` : ''}</p>
                  </div>
                </div>

                <div className="flex flex-col sm:items-end gap-2">
                  <div className="flex flex-wrap gap-1 max-w-md justify-start sm:justify-end">
                    {Object.entries(s.permissions || {}).map(([key, val]) => val && (
                      <span key={key} className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded text-[10px] font-medium border border-emerald-200/60">
                        {key.replace(/_/g, ' ')}
                      </span>
                    ))}
                  </div>

                  {isOwner && (
                    <button
                      onClick={() => handleDeactivate(s.staff_id)}
                      className="text-xs text-rose-600 hover:underline font-medium"
                    >
                      Revoke Access
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal: Invite / Add Staff Member */}
      {isInviteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-xl w-full shadow-2xl border border-slate-100 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-xl">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-base">Add Staff Member</h3>
                  <p className="text-xs text-slate-400">Configure credentials and granular access</p>
                </div>
              </div>
              <button onClick={() => setIsInviteModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Ramesh Kumar"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    placeholder="ramesh@mystore.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number (Optional)</label>
                  <input
                    type="tel"
                    placeholder="+91 98765 00000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Temporary Password *</label>
                  <input
                    type="text"
                    required
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              {/* Granular Permission Checkboxes (Step 13) */}
              <div className="pt-2">
                <label className="block text-xs font-bold text-slate-800 mb-2 uppercase tracking-wider">
                  Assigned Staff Permissions Matrix
                </label>
                <div className="space-y-2 p-3 bg-slate-50 rounded-2xl border border-slate-200">
                  {permissionList.map((p) => (
                    <label key={p.key} className="flex items-start gap-2.5 p-1.5 rounded-lg hover:bg-white cursor-pointer transition">
                      <input
                        type="checkbox"
                        checked={perms[p.key]}
                        onChange={() => handleTogglePerm(p.key)}
                        className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <div>
                        <div className="text-xs font-semibold text-slate-800">{p.label}</div>
                        <div className="text-[10px] text-slate-400">{p.desc}</div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 shadow-md"
                >
                  Create Staff Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
