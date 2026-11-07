import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  ArrowUpRight, QrCode, CheckCircle2, AlertCircle, ShoppingCart,
  Layers, MapPin, Sparkles, AlertTriangle
} from 'lucide-react';

export default function StockOutView({ preselectedProduct, onComplete, onOpenScanner }) {
  const { currentShop } = useAuth();

  const [products, setProducts] = useState([]);
  const [batches, setBatches] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);
  const [error, setError] = useState(null);

  // Form inputs
  const [productId, setProductId] = useState(preselectedProduct?.id || '');
  const [quantity, setQuantity] = useState('1');
  const [batchId, setBatchId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [reason, setReason] = useState('Customer Sale / Retail Outflow');
  const [referenceNo, setReferenceNo] = useState(`SAL-${Date.now().toString().slice(-4)}`);

  // Load products
  useEffect(() => {
    const loadProducts = async () => {
      try {
        const prodRes = await apiRequest('/products');
        setProducts(prodRes.products || []);
        if (!productId && prodRes.products?.length > 0) {
          setProductId(prodRes.products[0].id);
        }
      } catch (e) {
        console.error('Failed to load products:', e);
      }
    };
    loadProducts();
  }, [currentShop]);

  // Load product batches and locations when product changes
  useEffect(() => {
    if (!productId) return;
    const fetchProductDetails = async () => {
      try {
        const res = await apiRequest(`/products/${productId}`);
        setBatches(res.batches?.filter(b => b.current_quantity > 0) || []);
        setLocations(res.locationStock || []);

        if (res.batches?.length > 0) {
          // Default to first batch (FEFO order from backend)
          setBatchId(res.batches[0].id);
        } else {
          setBatchId('');
        }

        if (res.locationStock?.length > 0) {
          setLocationId(res.locationStock[0].location_id);
        } else {
          setLocationId('');
        }
      } catch (e) {
        console.error('Failed to load product batches:', e);
      }
    };
    fetchProductDetails();
  }, [productId]);

  const selectedProduct = products.find(p => p.id.toString() === productId?.toString());
  const selectedBatch = batches.find(b => b.id.toString() === batchId?.toString());
  const isSelectedBatchExpired = selectedBatch?.expiry_date && new Date(selectedBatch.expiry_date) < new Date();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    if (isSelectedBatchExpired) {
      setError(`Batch ${selectedBatch.batch_number} is expired and cannot be sold per store policy. Please record disposal via Damaged Stock.`);
      setLoading(false);
      return;
    }

    try {
      await apiRequest('/inventory/stock-out', 'POST', {
        productId: Number(productId),
        quantity: Number(quantity),
        batchId: batchId ? Number(batchId) : null,
        locationId: locationId ? Number(locationId) : null,
        reason,
        referenceNo
      });

      setSuccessMsg(`Successfully recorded stock out of ${quantity} units!`);
      setTimeout(() => {
        onComplete && onComplete();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to record stock-out transaction');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-rose-100 text-rose-700 rounded-xl">
              <ArrowUpRight className="w-5 h-5" />
            </span>
            Record Stock Out / Sales
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 9: Outward inventory dispatch with automatic First-Expired First-Out (FEFO) recommendation
          </p>
        </div>

        <button
          onClick={onOpenScanner}
          className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 text-white rounded-xl text-xs font-semibold hover:bg-slate-700 transition"
        >
          <QrCode className="w-4 h-4 text-emerald-400" />
          <span>Scan Product / Barcode</span>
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

      {/* Stock Out Form */}
      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* Step 1: Product Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              1. Select Product *
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — Available Stock: {p.current_stock}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProduct && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex flex-col justify-center">
                  <div className="text-slate-400 text-[10px]">RETAIL SELLING PRICE</div>
                  <div className="text-lg font-black text-slate-900">₹{selectedProduct.selling_price}</div>
                  <div className="text-[10px] text-emerald-700 font-semibold">Stock: {selectedProduct.current_stock} Units</div>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Batch Selection (FEFO) */}
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                2. Select Batch (FEFO Sorted) *
              </label>
              <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                Earliest expiring batches listed first
              </span>
            </div>

            {batches.length === 0 ? (
              <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200 text-xs text-amber-800">
                No active batches available for this item. Please record a Stock-In transaction first.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {batches.map(b => {
                  const isExpired = b.expiry_date && new Date(b.expiry_date) < new Date();
                  const isSelected = batchId.toString() === b.id.toString();

                  return (
                    <div
                      key={b.id}
                      onClick={() => !isExpired && setBatchId(b.id)}
                      className={`p-3.5 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                        isExpired 
                          ? 'bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed'
                          : isSelected
                            ? 'bg-emerald-50/70 border-emerald-500 shadow-xs'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div>
                        <div className="font-mono font-bold text-xs text-slate-900 flex items-center gap-1.5">
                          <span>{b.batch_number}</span>
                          {isExpired && (
                            <span className="px-1.5 py-0.5 bg-rose-600 text-white text-[9px] font-bold rounded">
                              EXPIRED
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Exp: {b.expiry_date || 'N/A'} • Available: <strong>{b.current_quantity} Units</strong>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs text-slate-400 font-mono">Cost: ₹{b.purchase_price}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {isSelectedBatchExpired && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                <span>Selected batch is expired. SmartStock AI business rules prohibit sale of expired inventory.</span>
              </div>
            )}
          </div>

          {/* Step 3: Quantity & Location */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Quantity to Dispatch *
              </label>
              <input
                type="number"
                min="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="1"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Source Location *
              </label>
              <select
                required
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {locations.length === 0 ? (
                  <option value="">No stock in locations</option>
                ) : (
                  locations.map(l => (
                    <option key={l.location_id} value={l.location_id}>
                      {l.location_name} ({l.location_code}) — Available: {l.quantity}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex flex-col justify-center">
              <span className="text-[10px] text-slate-500 uppercase font-bold">Total Recorded Sales Value</span>
              <span className="text-lg font-black text-slate-900">
                ₹{(Number(quantity || 0) * Number(selectedProduct?.selling_price || 0)).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Step 4: Reason & Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Invoice / Sales Receipt No
              </label>
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="e.g. REC-8801"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Outward Reason
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Counter sale"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Submit Action */}
          <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
            <div className="text-xs text-slate-400">
              Decreases inventory, deducts from active batch, and records sales revenue.
            </div>

            <button
              type="submit"
              disabled={loading || isSelectedBatchExpired || batches.length === 0}
              className="px-8 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-md shadow-rose-600/30 transition active:scale-95"
            >
              {loading ? 'Processing Dispatch...' : 'Confirm Stock Out'}
            </button>
          </div>

        </form>
      </div>

    </div>
  );
}
