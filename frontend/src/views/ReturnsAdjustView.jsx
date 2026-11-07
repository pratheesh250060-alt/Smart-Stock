import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  RotateCcw, AlertOctagon, Sliders, CheckCircle2, AlertCircle,
  Package, MapPin, Layers, Sparkles
} from 'lucide-react';

export default function ReturnsAdjustView({ onComplete }) {
  const { currentShop } = useAuth();
  const [activeTab, setActiveTab] = useState('RETURNS'); // 'RETURNS', 'DAMAGE', 'ADJUST'

  const [products, setProducts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);
  const [error, setError] = useState(null);

  // Common Product ID
  const [productId, setProductId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [condition, setCondition] = useState('RESTOCK'); // 'RESTOCK' or 'DAMAGED'
  const [newCount, setNewCount] = useState('');

  useEffect(() => {
    const loadData = async () => {
      try {
        const prodRes = await apiRequest('/products');
        setProducts(prodRes.products || []);
        if (prodRes.products?.length > 0) {
          setProductId(prodRes.products[0].id);
        }

        const locRes = await apiRequest('/locations');
        setLocations(locRes.allLocations || []);
        if (locRes.allLocations?.length > 0) {
          setLocationId(locRes.allLocations[0].id);
        }
      } catch (e) {
        console.error('Failed to load products/locations:', e);
      }
    };
    loadData();
  }, [currentShop]);

  useEffect(() => {
    if (!productId) return;
    const fetchBatches = async () => {
      try {
        const res = await apiRequest(`/products/${productId}`);
        setBatches(res.batches || []);
        if (res.batches?.length > 0) {
          setBatchId(res.batches[0].id);
        } else {
          setBatchId('');
        }
      } catch (e) {
        console.error('Failed to load batches:', e);
      }
    };
    fetchBatches();
  }, [productId]);

  const selectedProduct = products.find(p => p.id.toString() === productId?.toString());

  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/inventory/returns', 'POST', {
        productId: Number(productId),
        quantity: Number(quantity),
        locationId: Number(locationId),
        batchId: batchId ? Number(batchId) : null,
        condition,
        reason: reason || 'Customer Return'
      });
      setSuccessMsg(`Return of ${quantity} units recorded successfully!`);
      setTimeout(() => onComplete && onComplete(), 1500);
    } catch (err) {
      setError(err.message || 'Failed to record return');
    } finally {
      setLoading(false);
    }
  };

  const handleDamageSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/inventory/damage', 'POST', {
        productId: Number(productId),
        quantity: Number(quantity),
        locationId: Number(locationId),
        batchId: batchId ? Number(batchId) : null,
        reason: reason || 'Damaged Stock / Disposal'
      });
      setSuccessMsg(`Damaged stock write-off of ${quantity} units completed!`);
      setTimeout(() => onComplete && onComplete(), 1500);
    } catch (err) {
      setError(err.message || 'Failed to record damaged stock');
    } finally {
      setLoading(false);
    }
  };

  const handleAdjustSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/inventory/adjust', 'POST', {
        productId: Number(productId),
        locationId: Number(locationId),
        newQuantity: Number(newCount),
        reason: reason || 'Physical count cycle audit'
      });
      setSuccessMsg(`Stock reconciled to ${newCount} units at selected location!`);
      setTimeout(() => onComplete && onComplete(), 1500);
    } catch (err) {
      setError(err.message || 'Failed to adjust stock');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      
      {/* Header */}
      <div>
        <h2 className="text-2xl font-black text-slate-900 tracking-tight">Returns, Damaged Stock & Adjustments</h2>
        <p className="text-xs text-slate-500 mt-1">
          Step 9: Handle returns, record damaged/expired stock write-offs, and reconcile physical inventory audit counts
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 gap-4 text-sm font-semibold">
        <button
          onClick={() => { setActiveTab('RETURNS'); setError(null); setSuccessMsg(null); }}
          className={`pb-3 flex items-center gap-2 border-b-2 transition ${
            activeTab === 'RETURNS' ? 'border-emerald-600 text-emerald-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          Customer / Supplier Returns
        </button>

        <button
          onClick={() => { setActiveTab('DAMAGE'); setError(null); setSuccessMsg(null); }}
          className={`pb-3 flex items-center gap-2 border-b-2 transition ${
            activeTab === 'DAMAGE' ? 'border-rose-600 text-rose-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <AlertOctagon className="w-4 h-4" />
          Damaged / Expired Write-Off
        </button>

        <button
          onClick={() => { setActiveTab('ADJUST'); setError(null); setSuccessMsg(null); }}
          className={`pb-3 flex items-center gap-2 border-b-2 transition ${
            activeTab === 'ADJUST' ? 'border-amber-600 text-amber-600' : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Sliders className="w-4 h-4" />
          Physical Stock Adjustment
        </button>
      </div>

      {successMsg && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{successMsg}</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* TAB 1: RETURNS */}
      {activeTab === 'RETURNS' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
          <form onSubmit={handleReturnSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Select Returned Product *
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({p.sku})</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Returned Quantity *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Item Condition *
                </label>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                >
                  <option value="RESTOCK">Good (Restock to Shelf)</option>
                  <option value="DAMAGED">Damaged (Hold in Quarantine)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Restock Location *
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                >
                  {locations.map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Return Reason
              </label>
              <input
                type="text"
                placeholder="e.g. Customer changed mind, incorrect size"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md transition"
              >
                {loading ? 'Recording...' : 'Record Return'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: DAMAGED STOCK */}
      {activeTab === 'DAMAGE' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
          <form onSubmit={handleDamageSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Select Damaged / Expired Product *
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({p.sku}) — Stock: {p.current_stock}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Quantity to Write Off *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Associated Batch
                </label>
                <select
                  value={batchId}
                  onChange={(e) => setBatchId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                >
                  <option value="">No Batch Assigned</option>
                  {batches.map(b => (
                    <option key={b.id} value={b.id}>
                      {b.batch_number} (Avail: {b.current_quantity})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Current Storage Location *
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                >
                  {locations.map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Reason / Disposal Note *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Expired batch discarded, packaging torn, water damage"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs rounded-xl shadow-md transition"
              >
                {loading ? 'Writing off...' : 'Confirm Stock Write-Off'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 3: PHYSICAL ADJUSTMENT */}
      {activeTab === 'ADJUST' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
          <form onSubmit={handleAdjustSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Select Product to Audit *
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>{p.name} ({p.sku}) — System: {p.current_stock}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Location Audited *
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                >
                  {locations.map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Actual Physical Count Verified *
                </label>
                <input
                  type="number"
                  min="0"
                  required
                  placeholder="e.g. 18"
                  value={newCount}
                  onChange={(e) => setNewCount(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Variance Explanation
              </label>
              <input
                type="text"
                placeholder="e.g. Annual physical inventory audit count"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
            </div>

            <div className="pt-4 border-t border-slate-100 flex justify-end">
              <button
                type="submit"
                disabled={loading || newCount === ''}
                className="px-6 py-2.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl shadow-md transition"
              >
                {loading ? 'Reconciling...' : 'Reconcile Physical Inventory'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
