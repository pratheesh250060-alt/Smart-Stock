import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  DollarSign, History, TrendingUp, Edit3, CheckCircle2,
  AlertCircle, ShieldCheck, X
} from 'lucide-react';

export default function PricingView() {
  const { currentShop, canModule } = useAuth();

  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Edit price modal
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [priceType, setPriceType] = useState('SELLING');
  const [newPrice, setNewPrice] = useState('');
  const [changeReason, setChangeReason] = useState('');

  // History modal
  const [historyProduct, setHistoryProduct] = useState(null);
  const [priceHistory, setPriceHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchPricing = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/pricing');
      setProducts(data.products || []);
    } catch (err) {
      setError(err.message || 'Failed to load pricing table');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPricing();
  }, [currentShop]);

  const handleOpenEdit = (p, type) => {
    setSelectedProduct(p);
    setPriceType(type);
    setNewPrice(type === 'SELLING' ? p.selling_price : p.purchase_price);
    setChangeReason(type === 'SELLING' ? 'Retail market adjustment' : 'Supplier cost revision');
  };

  const handleSavePrice = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/pricing/update', 'POST', {
        productId: selectedProduct.id,
        priceType,
        newPrice: Number(newPrice),
        reason: changeReason
      });

      setSuccess(`Price updated for ${selectedProduct.name}. Previous sales & purchase history preserved.`);
      setSelectedProduct(null);
      fetchPricing();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError(err.message || 'Failed to update price');
    }
  };

  const handleViewHistory = async (p) => {
    setHistoryProduct(p);
    setHistoryLoading(true);
    try {
      const data = await apiRequest(`/pricing/history/${p.id}`);
      setPriceHistory(data.history || []);
    } catch (err) {
      setError(err.message || 'Failed to load history');
    } finally {
      setHistoryLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div>
        <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
          <span className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
            <DollarSign className="w-5 h-5" />
          </span>
          Price Management & Revision Audit
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Step 10: Maintain separate purchase and selling prices. Historical revisions never alter past completed sales.
        </p>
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

      {/* Pricing Table */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Loading prices...</div>
        ) : products.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">No products in catalog.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3 px-5 font-bold">Product</th>
                  <th className="py-3 px-4 font-bold">Category</th>
                  <th className="py-3 px-4 font-bold">SKU</th>
                  <th className="py-3 px-4 font-bold text-right">Purchase Price (Cost)</th>
                  <th className="py-3 px-4 font-bold text-right">Selling Price (Retail)</th>
                  <th className="py-3 px-4 font-bold text-right">Gross Margin</th>
                  <th className="py-3 px-5 font-bold text-right">History / Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const margin = p.selling_price > 0 ? (((p.selling_price - p.purchase_price) / p.selling_price) * 100).toFixed(1) : 0;

                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 transition">
                      
                      <td className="py-3.5 px-5">
                        <div className="font-bold text-slate-900">{p.name}</div>
                        <div className="text-[10px] text-slate-400">{p.brand} • {p.variant || 'Standard'}</div>
                      </td>

                      <td className="py-3.5 px-4 text-slate-600">
                        {p.category_name || 'Unassigned'}
                      </td>

                      <td className="py-3.5 px-4 font-mono text-slate-700 font-semibold text-[11px]">
                        {p.sku}
                      </td>

                      {/* Purchase Price with edit icon */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 font-semibold text-slate-700">
                          <span>₹{p.purchase_price}</span>
                          {canModule('products', 'edit') && (
                            <button
                              onClick={() => handleOpenEdit(p, 'PURCHASE')}
                              className="text-slate-400 hover:text-slate-700 p-0.5"
                              title="Update Purchase Cost"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Selling Price with edit icon */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5 font-bold text-slate-900">
                          <span className="text-emerald-700">₹{p.selling_price}</span>
                          {canModule('products', 'edit') && (
                            <button
                              onClick={() => handleOpenEdit(p, 'SELLING')}
                              className="text-slate-400 hover:text-slate-700 p-0.5"
                              title="Update Retail Price"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Margin % */}
                      <td className="py-3.5 px-4 text-right font-bold">
                        <span className={`px-2 py-0.5 rounded text-[11px] ${
                          margin >= 20 ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {margin}%
                        </span>
                      </td>

                      {/* History Action */}
                      <td className="py-3.5 px-5 text-right">
                        <button
                          onClick={() => handleViewHistory(p)}
                          className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold transition inline-flex items-center gap-1"
                        >
                          <History className="w-3 h-3 text-slate-500" />
                          <span>Audit Log</span>
                        </button>
                      </td>

                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Edit Price Modal */}
      {selectedProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900 text-base">
                Update {priceType} Price
              </h3>
              <button onClick={() => setSelectedProduct(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Updating price for <strong>{selectedProduct.name}</strong>. Previous price history will be permanently preserved.
            </p>

            <form onSubmit={handleSavePrice} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  New {priceType === 'SELLING' ? 'Selling Price' : 'Purchase Cost'} (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={newPrice}
                  onChange={(e) => setNewPrice(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-base font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Reason for Price Revision *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Supplier rate hike, promotional retail discount"
                  value={changeReason}
                  onChange={(e) => setChangeReason(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(null)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 shadow-md"
                >
                  Save & Log Revision
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Price Revision Audit History Modal */}
      {historyProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[10px] font-bold rounded uppercase">
                  Price History Audit
                </span>
                <h3 className="font-bold text-slate-900 text-base mt-1">
                  {historyProduct.name}
                </h3>
                <p className="text-xs text-slate-400 font-mono">SKU: {historyProduct.sku}</p>
              </div>
              <button onClick={() => setHistoryProduct(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {historyLoading ? (
              <div className="py-8 text-center text-slate-400 text-xs">Loading audit trail...</div>
            ) : priceHistory.length === 0 ? (
              <p className="text-xs text-slate-400 py-6 text-center">No historical revisions recorded.</p>
            ) : (
              <div className="max-h-60 overflow-y-auto space-y-2">
                {priceHistory.map((h) => (
                  <div key={h.id} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1">
                    <div className="flex justify-between items-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                        h.price_type === 'SELLING' ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-800'
                      }`}>
                        {h.price_type} PRICE
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(h.effective_date).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 font-bold text-slate-800 text-sm">
                      <span className="text-slate-400 line-through">₹{h.old_price}</span>
                      <span className="text-slate-400">→</span>
                      <span className="text-emerald-700">₹{h.new_price}</span>
                    </div>

                    <div className="text-[11px] text-slate-500">
                      Reason: <span className="italic">{h.reason}</span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Changed by: {h.changed_by_name || 'System Operator'}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setHistoryProduct(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
