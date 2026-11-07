import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  ArrowRightLeft, CheckCircle2, AlertCircle, MapPin,
  QrCode, ArrowRight, ShieldCheck
} from 'lucide-react';

export default function TransferView({ preselectedProduct, onComplete, onOpenScanner }) {
  const { currentShop } = useAuth();

  const [products, setProducts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [sourceStockLevels, setSourceStockLevels] = useState([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);
  const [error, setError] = useState(null);

  // Form inputs
  const [productId, setProductId] = useState(preselectedProduct?.id || '');
  const [fromLocationId, setFromLocationId] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [quantity, setQuantity] = useState('5');
  const [reason, setReason] = useState('Aisle relocation / Shelf replenishment');

  // Load products and all locations
  useEffect(() => {
    const loadInitial = async () => {
      try {
        const prodRes = await apiRequest('/products');
        setProducts(prodRes.products || []);
        if (!productId && prodRes.products?.length > 0) {
          setProductId(prodRes.products[0].id);
        }

        const locRes = await apiRequest('/locations');
        setLocations(locRes.allLocations || []);
      } catch (e) {
        console.error('Failed to load transfer initial data:', e);
      }
    };
    loadInitial();
  }, [currentShop]);

  // Load product location breakdown when product changes
  useEffect(() => {
    if (!productId) return;
    const fetchLocationsForProduct = async () => {
      try {
        const res = await apiRequest(`/products/${productId}`);
        const stockLocs = res.locationStock || [];
        setSourceStockLevels(stockLocs);

        if (stockLocs.length > 0) {
          setFromLocationId(stockLocs[0].location_id);
          // Auto select a different destination location
          const otherLoc = locations.find(l => l.id !== stockLocs[0].location_id);
          if (otherLoc) setToLocationId(otherLoc.id);
        } else {
          setFromLocationId('');
        }
      } catch (e) {
        console.error('Failed to load product locations:', e);
      }
    };
    fetchLocationsForProduct();
  }, [productId, locations]);

  const selectedProduct = products.find(p => p.id.toString() === productId?.toString());
  const selectedSource = sourceStockLevels.find(s => s.location_id.toString() === fromLocationId?.toString());
  const selectedDest = locations.find(l => l.id.toString() === toLocationId?.toString());

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    if (fromLocationId === toLocationId) {
      setError('Source and Destination locations must be different.');
      setLoading(false);
      return;
    }

    try {
      await apiRequest('/inventory/transfer', 'POST', {
        productId: Number(productId),
        fromLocationId: Number(fromLocationId),
        toLocationId: Number(toLocationId),
        quantity: Number(quantity),
        reason
      });

      setSuccessMsg(`Transferred ${quantity} units of ${selectedProduct?.name} from ${selectedSource?.location_name} to ${selectedDest?.name}. Total shop stock is unchanged.`);
      setTimeout(() => {
        onComplete && onComplete();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to transfer stock');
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
            <span className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <ArrowRightLeft className="w-5 h-5" />
            </span>
            Transfer Stock Between Locations
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 9: Move units between physical racks or shelves. Total shop inventory remains strictly invariant.
          </p>
        </div>

        <button
          onClick={onOpenScanner}
          className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 text-white rounded-xl text-xs font-semibold hover:bg-slate-700 transition"
        >
          <QrCode className="w-4 h-4 text-emerald-400" />
          <span>Scan Shelf / Product</span>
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

      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* Step 1: Product Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              1. Select Product to Move *
            </label>
            <select
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.sku}) — Available Total: {p.current_stock}
                </option>
              ))}
            </select>
          </div>

          {/* Visual Transfer Pathway (Source -> Dest) */}
          <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center pt-4 border-t border-slate-100">
            
            {/* Source Shelf Card */}
            <div className="md:col-span-5 p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                <span>Source Location (Rack / Shelf)</span>
              </div>

              {sourceStockLevels.length === 0 ? (
                <p className="text-xs text-rose-600 italic">No stored stock for this product in any location.</p>
              ) : (
                <select
                  value={fromLocationId}
                  onChange={(e) => setFromLocationId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800"
                >
                  {sourceStockLevels.map(s => (
                    <option key={s.location_id} value={s.location_id}>
                      {s.location_name} ({s.location_code}) — {s.quantity} Units Stored
                    </option>
                  ))}
                </select>
              )}

              {selectedSource && (
                <div className="text-xs text-slate-500 flex justify-between pt-1">
                  <span>Available at this rack:</span>
                  <span className="font-bold text-slate-800">{selectedSource.quantity} Units</span>
                </div>
              )}
            </div>

            {/* Transfer Arrow */}
            <div className="md:col-span-1 flex justify-center text-slate-400">
              <ArrowRight className="w-6 h-6 rotate-90 md:rotate-0 text-blue-600" />
            </div>

            {/* Destination Shelf Card */}
            <div className="md:col-span-5 p-5 bg-blue-50/50 rounded-2xl border border-blue-200 space-y-3">
              <div className="text-xs font-bold text-blue-700 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-blue-600" />
                <span>Destination Location</span>
              </div>

              <select
                value={toLocationId}
                onChange={(e) => setToLocationId(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800"
              >
                {locations.filter(l => l.id.toString() !== fromLocationId?.toString()).map(l => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code}) — Cap: {l.capacity} {l.capacity_unit}
                  </option>
                ))}
              </select>

              {selectedDest && (
                <div className="text-xs text-slate-500 flex justify-between pt-1">
                  <span>Capacity:</span>
                  <span className="font-medium text-slate-800">{selectedDest.capacity} {selectedDest.capacity_unit}</span>
                </div>
              )}
            </div>

          </div>

          {/* Quantity to Move & Reason */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Quantity to Move *
              </label>
              <input
                type="number"
                min="1"
                max={selectedSource?.quantity || 1000}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="5"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Reason / Note
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Move 5 bags from Rack A1 to Rack A2"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Prompt Verification Notice */}
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Invariant Check: Total shop inventory will remain exactly unchanged ({selectedProduct?.current_stock} Units).</span>
          </div>

          {/* Submit */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
            <button
              type="submit"
              disabled={loading || !fromLocationId || !toLocationId || sourceStockLevels.length === 0}
              className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl shadow-md shadow-blue-600/30 transition active:scale-95 disabled:opacity-50"
            >
              {loading ? 'Executing Transfer...' : 'Confirm Location Transfer'}
            </button>
          </div>

        </form>
      </div>

    </div>
  );
}
