import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Bell, AlertTriangle, Clock, AlertOctagon, CheckCircle2,
  ArrowDownLeft, Trash2, Check, RefreshCw
} from 'lucide-react';

export default function AlertsView({ onTriggerStockIn, onTriggerDisposal }) {
  const { currentShop, refreshAlerts } = useAuth();

  const [alerts, setAlerts] = useState([]);
  const [counts, setCounts] = useState({ total: 0, lowStock: 0, nearExpiry: 0, expired: 0 });
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState(''); // '', 'LOW_STOCK', 'NEAR_EXPIRY', 'EXPIRED'

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/alerts');
      setAlerts(data.alerts || []);
      setCounts(data.counts || { total: 0, lowStock: 0, nearExpiry: 0, expired: 0 });
      refreshAlerts && refreshAlerts();
    } catch (e) {
      console.error('Failed to load alerts:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
  }, [currentShop]);

  const handleResolveAlert = async (id) => {
    try {
      await apiRequest(`/alerts/${id}/resolve`, 'PUT');
      fetchAlerts();
    } catch (e) {
      console.error('Failed to resolve alert:', e);
    }
  };

  const filteredAlerts = alerts.filter(a => !filter || a.type === filter);

  return (
    <div className="p-8 max-w-6xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-amber-100 text-amber-700 rounded-xl">
              <Bell className="w-5 h-5" />
            </span>
            Active Inventory Alerts & Expiry Center
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 11: Real-time warnings for depleted items, near-expiry lots, and expired inventory requiring disposal
          </p>
        </div>

        <button
          onClick={fetchAlerts}
          className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-xl text-xs font-semibold shadow-xs transition"
        >
          <RefreshCw className="w-3.5 h-3.5 text-slate-500" />
          <span>Refresh Check</span>
        </button>
      </div>

      {/* KPI Alert Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        
        <div
          onClick={() => setFilter(filter === 'LOW_STOCK' ? '' : 'LOW_STOCK')}
          className={`p-5 rounded-2xl border-2 transition cursor-pointer ${
            filter === 'LOW_STOCK' ? 'border-amber-500 bg-amber-50/60 shadow-xs' : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
            <span>Low Stock Items</span>
            <AlertTriangle className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-3xl font-black text-amber-600">{counts.lowStock}</div>
          <p className="text-[11px] text-slate-400 mt-1">Available stock &le; minimum threshold</p>
        </div>

        <div
          onClick={() => setFilter(filter === 'NEAR_EXPIRY' ? '' : 'NEAR_EXPIRY')}
          className={`p-5 rounded-2xl border-2 transition cursor-pointer ${
            filter === 'NEAR_EXPIRY' ? 'border-orange-500 bg-orange-50/60 shadow-xs' : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
            <span>Near Expiry Batches</span>
            <Clock className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-3xl font-black text-orange-600">{counts.nearExpiry}</div>
          <p className="text-[11px] text-slate-400 mt-1">Expiring within warning threshold (30 days)</p>
        </div>

        <div
          onClick={() => setFilter(filter === 'EXPIRED' ? '' : 'EXPIRED')}
          className={`p-5 rounded-2xl border-2 transition cursor-pointer ${
            filter === 'EXPIRED' ? 'border-rose-500 bg-rose-50/60 shadow-xs' : 'border-slate-200 bg-white hover:border-slate-300'
          }`}
        >
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider mb-1">
            <span>Expired Stock</span>
            <AlertOctagon className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-3xl font-black text-rose-600">{counts.expired}</div>
          <p className="text-[11px] text-slate-400 mt-1">Blocked from sale • Disposal required</p>
        </div>

      </div>

      {/* Alerts Feed */}
      <div className="space-y-3">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Scanning inventory rules...</div>
        ) : filteredAlerts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-2">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
            <h4 className="font-bold text-slate-800 text-sm">All Stock Conditions Healthy</h4>
            <p className="text-xs text-slate-400">
              {filter ? 'No alerts matching the selected category.' : 'No low stock or expired batches detected across your shop.'}
            </p>
          </div>
        ) : (
          filteredAlerts.map(alert => {
            const isCritical = alert.severity === 'CRITICAL' || alert.type === 'EXPIRED';
            const isNearExp = alert.type === 'NEAR_EXPIRY';

            return (
              <div
                key={alert.id}
                className={`p-5 rounded-2xl border transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isCritical
                    ? 'bg-rose-50/60 border-rose-200 text-rose-950'
                    : isNearExp
                      ? 'bg-orange-50/60 border-orange-200 text-orange-950'
                      : 'bg-amber-50/60 border-amber-200 text-amber-950'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div className={`p-2.5 rounded-xl flex-shrink-0 ${
                    isCritical ? 'bg-rose-100 text-rose-700' : isNearExp ? 'bg-orange-100 text-orange-700' : 'bg-amber-100 text-amber-700'
                  }`}>
                    {isCritical ? <AlertOctagon className="w-5 h-5" /> : isNearExp ? <Clock className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
                  </div>

                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-bold text-sm text-slate-900">{alert.title}</h4>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                        isCritical ? 'bg-rose-600 text-white' : 'bg-amber-200 text-amber-900'
                      }`}>
                        {alert.type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{alert.message}</p>
                    <div className="text-[11px] text-slate-400 mt-1 font-mono">
                      Generated: {new Date(alert.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {alert.type === 'LOW_STOCK' && (
                    <button
                      onClick={() => onTriggerStockIn && onTriggerStockIn({ id: alert.product_id, name: alert.product_name })}
                      className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs transition"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>Stock In</span>
                    </button>
                  )}

                  {alert.type === 'EXPIRED' && (
                    <button
                      onClick={() => onTriggerDisposal && onTriggerDisposal({ id: alert.product_id, batchId: alert.batch_id })}
                      className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center gap-1 shadow-xs transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Dispose Stock</span>
                    </button>
                  )}

                  <button
                    onClick={() => handleResolveAlert(alert.id)}
                    className="p-1.5 bg-white border border-slate-200 hover:bg-slate-100 text-slate-500 rounded-lg transition"
                    title="Dismiss Alert"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

    </div>
  );
}
