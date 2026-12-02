import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Layers, QrCode, AlertTriangle, Clock, CheckCircle2,
  Calendar, MapPin, DollarSign, Filter, Trash2, Loader2, X
} from 'lucide-react';
import QRModal from '../components/QRModal';

export default function BatchesView() {
  const { currentShop, canModule } = useAuth();
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBatchForQr, setSelectedBatchForQr] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [deletingBatch, setDeletingBatch] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [notice, setNotice] = useState(null);

  const fetchBatches = async () => {
    setLoading(true);
    try {
      let url = '/batches';
      if (statusFilter) url += `?status=${statusFilter}`;
      const data = await apiRequest(url);
      setBatches(data.batches || []);
    } catch (e) {
      console.error('Failed to load batches:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBatches();
  }, [currentShop, statusFilter]);

  const handleDeleteBatch = async () => {
    if (!deletingBatch) return;
    setDeleteLoading(true);
    try {
      const result = await apiRequest(`/batches/${deletingBatch.id}`, 'DELETE');
      setNotice({ type: 'success', message: result.message });
      setDeletingBatch(null);
      fetchBatches();
    } catch (err) {
      setNotice({ type: 'error', message: err.message || 'Failed to delete batch' });
      setDeletingBatch(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-purple-100 text-purple-700 rounded-xl">
              <Layers className="w-5 h-5" />
            </span>
            Batches & Expiry Management
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 8C & Step 11: Trace lot numbers, monitor expiry days remaining, and print Batch QR labels
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <option value="">All Batches</option>
          <option value="ACTIVE">Active Lots</option>
          <option value="EXPIRED">Expired Batches</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Loading batch records...</div>
        ) : batches.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs space-y-2">
            <Layers className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-semibold text-slate-700">No batch records found</p>
            <p>Batches are automatically created during Stock In transactions.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-5 font-bold">Batch ID / Number</th>
                  <th className="py-3 px-4 font-bold">Associated Product</th>
                  <th className="py-3 px-4 font-bold">Remaining Qty</th>
                  <th className="py-3 px-4 font-bold">Purchase Cost</th>
                  <th className="py-3 px-4 font-bold">Shelf Location</th>
                  <th className="py-3 px-4 font-bold">Expiry Date & Status</th>
                  <th className="py-3 px-5 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {batches.map((b) => {
                  const isExpired = b.days_until_expiry !== null && b.days_until_expiry < 0;
                  const isNearExpiry = b.days_until_expiry !== null && b.days_until_expiry >= 0 && b.days_until_expiry <= 30;

                  return (
                    <tr key={b.id} className="hover:bg-slate-50/70 transition">
                      
                      {/* Batch Number */}
                      <td className="py-3.5 px-5 font-mono font-bold text-slate-900">
                        {b.batch_number}
                        <span className="text-[10px] text-slate-400 font-normal block">ID: #{b.id}</span>
                      </td>

                      {/* Product */}
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{b.product_name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{b.sku}</div>
                      </td>

                      {/* Remaining Quantity */}
                      <td className="py-3.5 px-4 font-bold text-slate-900">
                        {b.current_quantity} Units
                        <div className="text-[10px] text-slate-400 font-normal">Initial: {b.initial_quantity}</div>
                      </td>

                      {/* Purchase Cost */}
                      <td className="py-3.5 px-4 font-semibold text-slate-800">
                        ₹{b.purchase_price}
                      </td>

                      {/* Location */}
                      <td className="py-3.5 px-4">
                        {b.location_name ? (
                          <div className="flex items-center gap-1.5 text-slate-700">
                            <MapPin className="w-3.5 h-3.5 text-blue-500" />
                            <span>{b.location_name}</span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Unassigned</span>
                        )}
                      </td>

                      {/* Expiry Date & Status */}
                      <td className="py-3.5 px-4">
                        {b.expiry_date ? (
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className={`font-semibold ${isExpired ? 'text-rose-600' : isNearExpiry ? 'text-amber-600' : 'text-slate-800'}`}>
                                {b.expiry_date}
                              </span>
                              {isExpired ? (
                                <span className="px-1.5 py-0.5 bg-rose-100 text-rose-800 text-[9px] font-bold uppercase rounded">
                                  Expired
                                </span>
                              ) : isNearExpiry ? (
                                <span className="px-1.5 py-0.5 bg-amber-100 text-amber-800 text-[9px] font-bold uppercase rounded">
                                  Near Expiry
                                </span>
                              ) : (
                                <span className="px-1.5 py-0.5 bg-emerald-100 text-emerald-800 text-[9px] font-bold uppercase rounded">
                                  Valid
                                </span>
                              )}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {isExpired ? `${Math.abs(b.days_until_expiry)} days overdue` : `${b.days_until_expiry} days remaining`}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">No expiry tracking</span>
                        )}
                      </td>

                      {/* Batch Actions: QR + Delete */}
                      <td className="py-3.5 px-5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setSelectedBatchForQr(b)}
                            className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg transition"
                            title="Generate Batch Trace QR"
                          >
                            <QrCode className="w-4 h-4 text-purple-600" />
                          </button>
                          {canModule('batches', 'full') && (
                            <button
                              onClick={() => setDeletingBatch(b)}
                              className="p-1.5 bg-slate-100 hover:bg-rose-100 text-slate-600 hover:text-rose-700 rounded-lg transition"
                              title="Delete Batch"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Notice */}
      {notice && (
        <div className={`flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-medium ${
          notice.type === 'error'
            ? 'bg-rose-50 border-rose-200 text-rose-700'
            : 'bg-emerald-50 border-emerald-200 text-emerald-800'
        }`}>
          <div className="flex items-center gap-2">
            {notice.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{notice.message}</span>
          </div>
          <button onClick={() => setNotice(null)} className="p-1 rounded-lg hover:bg-black/5 transition">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100">
            <div className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
                  <Trash2 className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">Delete Batch</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Delete batch <span className="font-bold">{deletingBatch.batch_number}</span> for {deletingBatch.product_name}?
                {deletingBatch.current_quantity > 0
                  ? ` This batch still holds ${deletingBatch.current_quantity} units — it cannot be deleted until the stock is removed.`
                  : ' Batches with transaction history are archived instead of deleted so records stay intact.'}
              </p>
              <div className="text-[11px] text-slate-400 font-mono">
                ID #{deletingBatch.id} · {deletingBatch.sku || deletingBatch.product_code}
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setDeletingBatch(null)}
                disabled={deleteLoading}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-100 transition disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteBatch}
                disabled={deleteLoading || deletingBatch.current_quantity > 0}
                className="py-2.5 px-5 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-700 shadow-md shadow-rose-600/20 transition active:scale-95 disabled:opacity-60 flex items-center gap-2"
              >
                {deleteLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {deleteLoading ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal for Batch */}
      {selectedBatchForQr && (
        <QRModal
          isOpen={!!selectedBatchForQr}
          onClose={() => setSelectedBatchForQr(null)}
          data={selectedBatchForQr}
          type="BATCH"
          shopName={currentShop?.name}
        />
      )}

    </div>
  );
}
