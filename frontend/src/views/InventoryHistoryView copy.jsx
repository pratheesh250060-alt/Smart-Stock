import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  History, Download, Filter, Search, ArrowDownLeft,
  ArrowUpRight, ArrowRightLeft, RotateCcw, AlertOctagon, Sliders
} from 'lucide-react';

export default function InventoryHistoryView() {
  const { currentShop } = useAuth();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');

  const fetchHistory = async () => {
    setLoading(true);
    try {
      let url = '/inventory/history?limit=200';
      if (typeFilter) url += `&transactionType=${typeFilter}`;
      const data = await apiRequest(url);
      setHistory(data.history || []);
    } catch (e) {
      console.error('Failed to fetch history:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [currentShop, typeFilter]);

  const handleDownloadCsv = () => {
    if (history.length === 0) return;
    const headers = ['Transaction ID', 'Type', 'Product Name', 'SKU', 'Quantity', 'Unit Price', 'Total Value', 'From Location', 'To Location', 'Batch Number', 'Reference', 'Reason', 'User', 'Date'];
    const rows = history.map(t => [
      t.id,
      t.transaction_type,
      `"${t.product_name}"`,
      t.sku,
      t.quantity,
      t.unit_price,
      t.total_value,
      `"${t.from_location_name || ''}"`,
      `"${t.to_location_name || ''}"`,
      t.batch_number || '',
      t.reference_no || '',
      `"${(t.reason || '').replace(/"/g, '""')}"`,
      t.user_name || 'System',
      t.created_at
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `smartstock_history_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const filteredHistory = history.filter(h => {
    if (!search) return true;
    const term = search.toLowerCase();
    return (
      h.product_name?.toLowerCase().includes(term) ||
      h.sku?.toLowerCase().includes(term) ||
      h.reference_no?.toLowerCase().includes(term) ||
      h.batch_number?.toLowerCase().includes(term)
    );
  });

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-slate-100 text-slate-700 rounded-xl">
              <History className="w-5 h-5" />
            </span>
            Inventory Transaction Ledger
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 9: Complete immutable audit log of all stock movements, purchases, sales, and adjustments
          </p>
        </div>

        <button
          onClick={handleDownloadCsv}
          disabled={history.length === 0}
          className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold shadow-xs transition"
        >
          <Download className="w-4 h-4 text-emerald-400" />
          <span>Export to CSV</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-xs">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by product, SKU, batch, or reference..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <option value="">All Transactions</option>
          <option value="STOCK_IN">Stock In (Purchases)</option>
          <option value="STOCK_OUT">Stock Out (Sales)</option>
          <option value="TRANSFER">Inter-Location Transfer</option>
          <option value="RETURN">Returns</option>
          <option value="DAMAGE">Damaged / Disposal</option>
          <option value="ADJUSTMENT">Physical Audit Adjustments</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
            Loading transaction ledger...
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">
            No stock movements found matching your search.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-5 font-bold">Type</th>
                  <th className="py-3 px-4 font-bold">Product</th>
                  <th className="py-3 px-4 font-bold">Quantity</th>
                  <th className="py-3 px-4 font-bold">Batch / Ref</th>
                  <th className="py-3 px-4 font-bold">Locations</th>
                  <th className="py-3 px-4 font-bold">Reason / Notes</th>
                  <th className="py-3 px-4 font-bold">Operator</th>
                  <th className="py-3 px-5 font-bold text-right">Date & Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-3 px-5">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        t.transaction_type === 'STOCK_IN' ? 'bg-emerald-100 text-emerald-800' :
                        t.transaction_type === 'STOCK_OUT' ? 'bg-rose-100 text-rose-800' :
                        t.transaction_type === 'TRANSFER' ? 'bg-blue-100 text-blue-800' :
                        t.transaction_type === 'RETURN' ? 'bg-indigo-100 text-indigo-800' :
                        t.transaction_type === 'DAMAGE' ? 'bg-rose-100 text-rose-800' :
                        'bg-amber-100 text-amber-800'
                      }`}>
                        {t.transaction_type}
                      </span>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{t.product_name}</div>
                      <div className="text-[10px] font-mono text-slate-400">{t.sku}</div>
                    </td>

                    <td className="py-3 px-4 font-bold text-slate-900">
                      <span className={t.transaction_type === 'STOCK_OUT' || t.transaction_type === 'DAMAGE' ? 'text-rose-600' : 'text-emerald-700'}>
                        {t.transaction_type === 'STOCK_OUT' || t.transaction_type === 'DAMAGE' ? '-' : '+'}
                        {t.quantity} Units
                      </span>
                      {t.total_value > 0 && (
                        <div className="text-[10px] text-slate-400 font-normal">₹{t.total_value}</div>
                      )}
                    </td>

                    <td className="py-3 px-4 font-mono text-[11px]">
                      {t.batch_number ? (
                        <span className="text-purple-700 font-semibold">{t.batch_number}</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                      <div className="text-[10px] text-slate-400">{t.reference_no}</div>
                    </td>

                    <td className="py-3 px-4 text-[11px]">
                      {t.transaction_type === 'TRANSFER' ? (
                        <div>
                          <span className="text-slate-500">{t.from_location_name}</span>
                          <span className="mx-1 text-blue-500 font-bold">→</span>
                          <span className="font-semibold text-slate-800">{t.to_location_name}</span>
                        </div>
                      ) : (
                        <span className="text-slate-700 font-medium">
                          {t.to_location_name || t.from_location_name || 'Standard Bay'}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-slate-600 max-w-xs truncate">
                      {t.reason || 'Standard transaction'}
                    </td>

                    <td className="py-3 px-4 text-slate-500">
                      {t.user_name || 'System'}
                    </td>

                    <td className="py-3 px-5 text-right font-mono text-[11px] text-slate-400">
                      {new Date(t.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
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
