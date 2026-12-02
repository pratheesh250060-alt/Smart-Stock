import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Boxes, AlertTriangle, Clock, ArrowDownLeft, ArrowUpRight,
  DollarSign, TrendingUp, Sparkles, MapPin, QrCode, ArrowRightLeft,
  ChevronRight, Calendar, ShoppingBag, Layers, AlertCircle
} from 'lucide-react';

export default function DashboardView({ onNavigate, onOpenScanner }) {
  const { currentShop, canModule, t } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/reports/dashboard');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to fetch dashboard metrics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [currentShop]);

  if (loading) {
    return (
      <div className="p-8 text-center text-slate-500">
        <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
        <p className="text-sm">Calculating inventory analytics...</p>
      </div>
    );
  }

  const metrics = data?.metrics || {};
  const highOccupancy = data?.highOccupancyLocations || [];
  const recentMovements = data?.recentMovements || [];
  const categoryBreakdown = data?.categoryBreakdown || [];

  return (
    <div className="p-8 space-y-8 max-w-7xl mx-auto">
      
      {/* Top Banner & Quick Operation Shortcuts */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-slate-800 to-emerald-950 p-6 rounded-3xl text-white shadow-lg">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-semibold mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('dashboard.title')}</span>
          </div>
          <h2 className="text-2xl font-black tracking-tight">{currentShop?.name}</h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Format: {currentShop?.type} • Currency: {currentShop?.currency} • Physical layout active
          </p>
        </div>

        {/* Quick Operations Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onOpenScanner}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800/80 hover:bg-slate-700 text-white rounded-xl text-xs font-semibold border border-slate-700 transition"
          >
            <QrCode className="w-3.5 h-3.5 text-emerald-400" />
            Scan QR
          </button>
          {canModule('inventory', 'add') && (
            <button
              onClick={() => onNavigate('STOCK_IN')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-emerald-600/30 transition"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Stock In
            </button>
          )}
          {canModule('inventory', 'edit') && (
            <button
              onClick={() => onNavigate('STOCK_OUT')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-rose-600/30 transition"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Stock Out
            </button>
          )}
          {canModule('inventory', 'edit') && (
            <button
              onClick={() => onNavigate('TRANSFER')}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-blue-600/30 transition"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Transfer
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards Grid (Step 12) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        
        {/* Total Stock & Active Products */}
        <div 
          onClick={() => onNavigate('PRODUCTS')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>{t('dashboard.activeProducts')}</span>
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">{metrics.activeProducts || 0}</div>
          <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>{t('dashboard.totalStock')}:</span>
            <span className="font-bold text-slate-800">{metrics.totalStock || 0}</span>
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div 
          onClick={() => onNavigate('ALERTS')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>{t('dashboard.lowStock')}</span>
            <div className="p-2 bg-amber-50 text-amber-600 rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-600">{metrics.lowStockCount || 0}</div>
          <div className="text-xs text-slate-500 mt-1">
            {metrics.lowStockCount > 0 ? t('dashboard.lowStock') + ': ' + t('common.active') : t('dashboard.noData')}
          </div>
        </div>

        {/* Batches / Expiry Status */}
        <div 
          onClick={() => onNavigate('BATCHES')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>{t('dashboard.expired')} / {t('dashboard.nearExpiry')}</span>
            <div className="p-2 bg-rose-50 text-rose-600 rounded-lg">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black text-rose-600">{metrics.expiredCount || 0}</span>
            <span className="text-xs font-medium text-slate-400">{t('dashboard.expired')}</span>
            <span className="text-sm font-bold text-amber-600 ml-2">+{metrics.nearExpiryCount || 0}</span>
            <span className="text-xs font-medium text-slate-400">{t('dashboard.nearExpiry')}</span>
          </div>
          <div className="text-xs text-slate-500 mt-1">
            FEFO inventory rotation recommended
          </div>
        </div>

        {/* Inventory Asset Valuation */}
        <div 
          onClick={() => onNavigate('REPORTS')}
          className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition cursor-pointer"
        >
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase tracking-wider mb-2">
            <span>{t('dashboard.inventoryValue')}</span>
            <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            ₹{Number(metrics.inventoryPurchaseValue || 0).toLocaleString()}
          </div>
          <div className="text-xs text-slate-500 mt-1 flex items-center justify-between">
            <span>{t('dashboard.todaySales')}:</span>
            <span className="font-bold text-emerald-600">₹{Number(metrics.todaySalesValue || 0).toLocaleString()}</span>
          </div>
        </div>

      </div>

      {/* Middle Row: Storage Location Occupancy & Stock by Category */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Capacity Approaching Locations (Step 12) */}
        <div className="lg:col-span-6 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t('dashboard.occupancy')}</h3>
              </div>
              <button 
                onClick={() => onNavigate('LOCATIONS')}
                className="text-xs font-medium text-emerald-600 hover:underline flex items-center gap-1"
              >
                <span>{t('dashboard.viewAll')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {highOccupancy.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">
                All storage locations are operating below 70% capacity threshold.
              </p>
            ) : (
              <div className="space-y-3">
                {highOccupancy.map((loc) => (
                  <div key={loc.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                    <div className="flex justify-between font-semibold text-slate-800 mb-1">
                      <span>{loc.name} ({loc.code})</span>
                      <span className={loc.occupancy_percentage >= 90 ? 'text-rose-600 font-bold' : 'text-blue-700 font-bold'}>
                        {loc.occupancy_percentage}% Full
                      </span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden my-1">
                      <div
                        className={`h-full ${loc.occupancy_percentage >= 90 ? 'bg-rose-500' : 'bg-blue-600'}`}
                        style={{ width: `${Math.min(100, loc.occupancy_percentage)}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Occupied: {loc.current_occupancy} {loc.capacity_unit}</span>
                      <span>Capacity: {loc.capacity} {loc.capacity_unit}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 mt-4 text-[11px] text-slate-400">
            Physical layout tracks shelves, racks, and cold storage units.
          </div>
        </div>

        {/* Stock Breakdown by Category */}
        <div className="lg:col-span-6 bg-white p-6 rounded-3xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t('dashboard.categoryBreakdown')}</h3>
              </div>
              <button
                onClick={() => onNavigate('CATEGORIES')}
                className="text-xs font-medium text-emerald-600 hover:underline flex items-center gap-1"
              >
                <span>{t('common.view')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {categoryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No categorized products registered.</p>
            ) : (
              <div className="space-y-3">
                {categoryBreakdown.slice(0, 5).map((cat, idx) => (
                  <div key={idx} className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition border border-transparent hover:border-slate-100 text-xs">
                    <div>
                      <div className="font-semibold text-slate-800">{cat.category_name}</div>
                      <div className="text-[11px] text-slate-400">{cat.product_count} unique items</div>
                    </div>
                    <div className="text-right">
                      <div className="font-bold text-slate-800">{cat.total_quantity} units</div>
                      <div className="text-[11px] text-emerald-700 font-semibold">₹{Number(cat.retail_value).toLocaleString()}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 mt-4 flex items-center justify-between text-[11px] text-slate-500">
            <span>Categories dynamically configure shop product variants</span>
            <span className="font-semibold text-slate-700">{categoryBreakdown.length} Categories</span>
          </div>
        </div>

      </div>

      {/* Bottom Row: Recent Stock Movements (Traceable Ledger preview) */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            <h3 className="font-bold text-slate-900 text-sm">{t('dashboard.recent')}</h3>
          </div>
          <button
            onClick={() => onNavigate('HISTORY')}
            className="text-xs font-medium text-emerald-600 hover:underline flex items-center gap-1"
          >
            <span>{t('dashboard.viewAll')}</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {recentMovements.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">{t('dashboard.noData')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 text-slate-400 uppercase tracking-wider text-[10px]">
                  <th className="pb-2.5 font-bold">Transaction Type</th>
                  <th className="pb-2.5 font-bold">Product</th>
                  <th className="pb-2.5 font-bold">Quantity</th>
                  <th className="pb-2.5 font-bold">Reference / Reason</th>
                  <th className="pb-2.5 font-bold">Operator</th>
                  <th className="pb-2.5 font-bold text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentMovements.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-2.5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        tx.transaction_type === 'STOCK_IN' ? 'bg-emerald-100 text-emerald-800' :
                        tx.transaction_type === 'STOCK_OUT' ? 'bg-rose-100 text-rose-800' :
                        tx.transaction_type === 'TRANSFER' ? 'bg-blue-100 text-blue-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {tx.transaction_type}
                      </span>
                    </td>
                    <td className="py-2.5 font-semibold text-slate-800">
                      {tx.product_name}
                      <span className="text-[10px] text-slate-400 font-mono block">{tx.product_code}</span>
                    </td>
                    <td className="py-2.5 font-bold text-slate-900">
                      {tx.transaction_type === 'STOCK_OUT' || tx.transaction_type === 'DAMAGE' ? '-' : '+'}
                      {tx.quantity} Units
                    </td>
                    <td className="py-2.5 text-slate-600 max-w-xs truncate">
                      {tx.reason || tx.reference_no}
                    </td>
                    <td className="py-2.5 text-slate-500">
                      {tx.user_name || 'System Operator'}
                    </td>
                    <td className="py-2.5 text-slate-400 text-right font-mono text-[11px]">
                      {new Date(tx.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
