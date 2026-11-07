import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  ArrowDownLeft, QrCode, CheckCircle2, AlertCircle, MapPin,
  Calendar, Layers, DollarSign, FileText, Search
} from 'lucide-react';

export default function StockInView({ preselectedProduct, onComplete, onOpenScanner }) {
  const { currentShop } = useAuth();

  const [products, setProducts] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);
  const [error, setError] = useState(null);

  // Form inputs
  const [productId, setProductId] = useState(preselectedProduct?.id || '');
  const [quantity, setQuantity] = useState('20');
  const [purchasePrice, setPurchasePrice] = useState(preselectedProduct?.purchase_price || '');
  const [batchNumber, setBatchNumber] = useState(`BAT-${Date.now().toString().slice(-5)}`);
  const [mfgDate, setMfgDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [locationId, setLocationId] = useState(preselectedProduct?.default_location_id || '');
  const [referenceNo, setReferenceNo] = useState(`PO-${Date.now().toString().slice(-4)}`);
  const [reason, setReason] = useState('Supplier Delivery / Purchase Order');

  // Load products and locations
  useEffect(() => {
    const loadData = async () => {
      try {
        const prodRes = await apiRequest('/products');
        setProducts(prodRes.products || []);
        if (!productId && prodRes.products?.length > 0) {
          setProductId(prodRes.products[0].id);
          setPurchasePrice(prodRes.products[0].purchase_price);
          setLocationId(prodRes.products[0].default_location_id || '');
        }

        const locRes = await apiRequest('/locations');
        setLocations(locRes.allLocations || []);
        if (!locationId && locRes.allLocations?.length > 0) {
          setLocationId(locRes.allLocations[0].id);
        }
      } catch (e) {
        console.error('Failed to load stock-in references:', e);
      }
    };
    loadData();
  }, [currentShop]);

  // Update purchase price and default location when product selection changes
  const handleProductChange = (newProdId) => {
    setProductId(newProdId);
    const selected = products.find(p => p.id.toString() === newProdId.toString());
    if (selected) {
      setPurchasePrice(selected.purchase_price);
      if (selected.default_location_id) {
        setLocationId(selected.default_location_id);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await apiRequest('/inventory/stock-in', 'POST', {
        productId: Number(productId),
        quantity: Number(quantity),
        purchasePrice: Number(purchasePrice),
        batchNumber,
        mfgDate: mfgDate || null,
        expiryDate: expiryDate || null,
        locationId: Number(locationId),
        referenceNo,
        reason
      });

      setSuccessMsg(`Successfully recorded stock-in of ${quantity} units into inventory!`);
      setTimeout(() => {
        onComplete && onComplete();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to complete stock-in transaction');
    } finally {
      setLoading(false);
    }
  };

  const selectedProduct = products.find(p => p.id.toString() === productId?.toString());

  return (
    <div className="p-8 max-w-4xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <ArrowDownLeft className="w-5 h-5" />
            </span>
            Receive New Stock (Stock In)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 9: Record incoming deliveries, assign batch numbers, expiry dates, and destination shelves
          </p>
        </div>

        <button
          onClick={onOpenScanner}
          className="flex items-center gap-2 px-3.5 py-2 bg-slate-800 text-white rounded-xl text-xs font-semibold hover:bg-slate-700 transition"
        >
          <QrCode className="w-4 h-4 text-emerald-400" />
          <span>Scan Product Barcode</span>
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

      {/* Stock In Form */}
      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
        <form onSubmit={handleSubmit} className="space-y-6">
          
          {/* Step 1: Product Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              1. Select Product to Receive *
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <select
                  value={productId}
                  onChange={(e) => handleProductChange(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.sku}) — Available: {p.current_stock}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProduct && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex flex-col justify-center">
                  <div className="text-slate-400 text-[10px]">CURRENT STOCK</div>
                  <div className="font-bold text-slate-800">{selectedProduct.current_stock} Units</div>
                  <div className="text-[10px] text-slate-500">Retail: ₹{selectedProduct.selling_price}</div>
                </div>
              )}
            </div>
          </div>

          {/* Step 2: Quantity & Purchase Details */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Received Quantity *
              </label>
              <input
                type="number"
                min="1"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="e.g. 20"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Unit Purchase Price (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                placeholder="250.00"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-100 text-xs flex flex-col justify-center">
              <span className="text-[10px] text-emerald-700 font-bold uppercase">Total Inward Value</span>
              <span className="text-lg font-black text-emerald-800">
                ₹{(Number(quantity || 0) * Number(purchasePrice || 0)).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Step 3: Batch Number & Expiry Tracking */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Batch Number *
              </label>
              <input
                type="text"
                required
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                placeholder="e.g. BAT-2026-01"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono font-semibold uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Manufacturing Date
              </label>
              <input
                type="date"
                value={mfgDate}
                onChange={(e) => setMfgDate(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Expiry Date
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Step 4: Storage Location & Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-100">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Destination Storage Location *
              </label>
              <select
                required
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                {locations.map(l => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code}) — {l.capacity_unit}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Invoice / PO Reference
              </label>
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="e.g. INV-99012"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                Transaction Notes
              </label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Standard stock replenish"
                className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Submit Action */}
          <div className="pt-6 border-t border-slate-100 flex items-center justify-between">
            <div className="text-xs text-slate-400">
              Updates inventory levels, records batch trace, and adds traceable ledger audit.
            </div>

            <button
              type="submit"
              disabled={loading}
              className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/30 transition active:scale-95"
            >
              {loading ? 'Processing Stock In...' : 'Confirm Stock In'}
            </button>
          </div>

        </form>
      </div>

    </div>
  );
}
