import React, { useState, useEffect } from 'react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { apiRequest } from '../api';
import {
  X, Camera, Search, ArrowDownLeft, ArrowUpRight, ArrowRightLeft,
  CheckCircle2, AlertTriangle, Package, MapPin, Layers, Sparkles
} from 'lucide-react';

export default function ScannerModal({ isOpen, onClose, onActionSelect }) {
  if (!isOpen) return null;

  const [activeTab, setActiveTab] = useState('camera'); // 'camera' or 'manual'
  const [manualCode, setManualCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [scannedResult, setScannedResult] = useState(null);
  const [error, setError] = useState(null);

  // Setup html5-qrcode scanner
  useEffect(() => {
    let scanner = null;
    if (isOpen && activeTab === 'camera') {
      try {
        scanner = new Html5QrcodeScanner(
          'qr-reader-container',
          { fps: 10, qrbox: { width: 250, height: 250 } },
          false
        );

        scanner.render(
          (decodedText) => {
            handleDecodedString(decodedText);
            scanner.clear();
          },
          (err) => {
            // Scanner frame ignore
          }
        );
      } catch (e) {
        console.warn('Scanner init error:', e);
      }
    }

    return () => {
      if (scanner) {
        try {
          scanner.clear();
        } catch (e) {}
      }
    };
  }, [isOpen, activeTab]);

  const handleDecodedString = async (codeStr) => {
    setLoading(true);
    setError(null);
    setScannedResult(null);

    try {
      // 1. Try parsing JSON payload from SmartStock QR codes
      let parsed = null;
      try {
        parsed = JSON.parse(codeStr);
      } catch (e) {
        parsed = null;
      }

      if (parsed && parsed.type === 'LOCATION') {
        const locData = await apiRequest(`/locations/${parsed.id}/occupancy`);
        setScannedResult({
          type: 'LOCATION',
          data: locData.location,
          items: locData.items,
          totalOccupied: locData.totalOccupied,
          occupancyPercentage: locData.occupancyPercentage
        });
      } else if (parsed && parsed.type === 'BATCH') {
        const batchData = await apiRequest(`/batches/${parsed.id}/qr-details`);
        setScannedResult({
          type: 'BATCH',
          data: batchData.batch,
          movements: batchData.movements
        });
      } else {
        // Plain text barcode, SKU, or Product QR
        const lookupCode = parsed?.code || parsed?.sku || parsed?.barcode || codeStr.trim();
        const prodData = await apiRequest(`/products/lookup/${encodeURIComponent(lookupCode)}`);
        setScannedResult({
          type: 'PRODUCT',
          data: prodData.product,
          batches: prodData.batches
        });
      }
    } catch (err) {
      setError(err.message || 'Scanned item not found in catalog');
    } finally {
      setLoading(false);
    }
  };

  const handleManualSearch = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    handleDecodedString(manualCode.trim());
  };

  // Quick simulation presets
  const demoCodes = [
    { label: 'Ponni Rice (Barcode)', code: '8901030010011' },
    { label: 'Fortune Oil (Barcode)', code: '8901030030033' },
    { label: 'Rack A1 (Location)', code: 'GRC-A1-S1' },
    { label: 'Paracetamol 650 (Pharma)', code: '8901148201011' }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-100 flex flex-col max-h-[90vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 rounded-lg text-emerald-600">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-base">QR & Barcode Scanner</h3>
              <p className="text-xs text-slate-500">Scan shelf, product, or batch tags</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab switch */}
        <div className="flex border-b border-slate-200 bg-white px-6 pt-3 gap-4 text-sm font-medium">
          <button
            onClick={() => { setActiveTab('camera'); setScannedResult(null); setError(null); }}
            className={`pb-2.5 flex items-center gap-2 border-b-2 transition ${
              activeTab === 'camera'
                ? 'border-emerald-600 text-emerald-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Camera className="w-4 h-4" />
            Live Camera
          </button>
          <button
            onClick={() => { setActiveTab('manual'); setScannedResult(null); setError(null); }}
            className={`pb-2.5 flex items-center gap-2 border-b-2 transition ${
              activeTab === 'manual'
                ? 'border-emerald-600 text-emerald-600 font-semibold'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Search className="w-4 h-4" />
            Manual / Quick Test
          </button>
        </div>

        {/* Content body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          
          {/* CAMERA TAB */}
          {activeTab === 'camera' && !scannedResult && (
            <div className="space-y-3">
              <div id="qr-reader-container" className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 min-h-[260px] flex items-center justify-center text-slate-400 text-xs">
                Scanning camera stream...
              </div>
              <p className="text-center text-xs text-slate-500">
                Point your camera at any Product, Shelf, or Batch QR/Barcode.
              </p>
            </div>
          )}

          {/* MANUAL / PRESETS TAB */}
          {activeTab === 'manual' && !scannedResult && (
            <div className="space-y-4">
              <form onSubmit={handleManualSearch} className="flex gap-2">
                <input
                  type="text"
                  placeholder="Enter Barcode, SKU, or Location Code..."
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  className="flex-1 px-4 py-2.5 border border-slate-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono"
                  autoFocus
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-sm font-medium transition"
                >
                  Lookup
                </button>
              </form>

              {/* Simulation Quick Barcodes */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-xs font-semibold uppercase text-slate-600 mb-2 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  Instant Test Simulator (Click to scan)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {demoCodes.map(c => (
                    <button
                      key={c.code}
                      onClick={() => handleDecodedString(c.code)}
                      className="p-2 text-left bg-white border border-slate-200 rounded-lg hover:border-emerald-500 hover:shadow-sm transition text-xs"
                    >
                      <div className="font-medium text-slate-800">{c.label}</div>
                      <div className="text-[11px] font-mono text-slate-500">{c.code}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* LOADING STATE */}
          {loading && (
            <div className="py-8 text-center text-slate-500">
              <div className="w-8 h-8 border-3 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
              <p className="text-sm">Fetching verified inventory records...</p>
            </div>
          )}

          {/* ERROR STATE */}
          {error && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-sm flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 flex-shrink-0 text-rose-500 mt-0.5" />
              <div>
                <p className="font-semibold">Item Not Found</p>
                <p className="text-xs mt-0.5">{error}</p>
                <button
                  onClick={() => { setError(null); setScannedResult(null); }}
                  className="mt-2 text-xs font-medium text-rose-800 underline"
                >
                  Try another scan
                </button>
              </div>
            </div>
          )}

          {/* SCANNED RESULT CARD (Step 8: Product, Location, or Batch details) */}
          {scannedResult && (
            <div className="space-y-4 animate-in fade-in zoom-in-95 duration-200">
              
              {/* PRODUCT INSPECTION CARD */}
              {scannedResult.type === 'PRODUCT' && (
                <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/40 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="px-2 py-0.5 bg-emerald-100 text-emerald-800 text-[11px] font-bold rounded uppercase">
                        Product Verified
                      </span>
                      <h4 className="font-bold text-slate-900 text-lg mt-1">
                        {scannedResult.data.name}
                      </h4>
                      <p className="text-xs text-slate-500">
                        {scannedResult.data.brand} • {scannedResult.data.variant || 'Standard'}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Selling Price</div>
                      <div className="text-lg font-bold text-emerald-700">₹{scannedResult.data.selling_price}</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-emerald-100 text-xs">
                    <div className="bg-white p-2 rounded-lg border border-emerald-100">
                      <span className="text-slate-400 block text-[10px]">SKU / CODE</span>
                      <span className="font-mono font-semibold text-slate-700">{scannedResult.data.sku}</span>
                    </div>
                    <div className="bg-white p-2 rounded-lg border border-emerald-100">
                      <span className="text-slate-400 block text-[10px]">AVAILABLE STOCK</span>
                      <span className="font-bold text-slate-800">{scannedResult.data.current_stock} Units</span>
                    </div>
                    <div className="bg-white p-2 rounded-lg border border-emerald-100">
                      <span className="text-slate-400 block text-[10px]">DEFAULT LOCATION</span>
                      <span className="font-medium text-slate-700">{scannedResult.data.default_location_name || 'Aisle 1'}</span>
                    </div>
                  </div>

                  {scannedResult.batches?.length > 0 && (
                    <div className="bg-white p-2.5 rounded-lg border border-emerald-100 text-xs">
                      <div className="font-semibold text-slate-700 mb-1 flex items-center justify-between">
                        <span>Active Batches:</span>
                        <span className="text-[11px] text-emerald-700 font-bold">{scannedResult.batches.length} tracked</span>
                      </div>
                      <div className="space-y-1">
                        {scannedResult.batches.slice(0, 2).map(b => (
                          <div key={b.id} className="flex justify-between text-[11px] text-slate-600 font-mono">
                            <span>{b.batch_number} (Exp: {b.expiry_date || 'N/A'})</span>
                            <span className="font-semibold">{b.current_quantity} units</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* PROMPT REQUIREMENT: Scanning must not alter stock. Actions must be selected. */}
                  <div className="pt-2">
                    <p className="text-[11px] font-medium text-slate-500 mb-2">
                      Select inventory operation to perform:
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      <button
                        onClick={() => {
                          onClose();
                          onActionSelect && onActionSelect('STOCK_IN', scannedResult.data);
                        }}
                        className="py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 shadow-sm transition"
                      >
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                        Stock In
                      </button>
                      <button
                        onClick={() => {
                          onClose();
                          onActionSelect && onActionSelect('STOCK_OUT', scannedResult.data);
                        }}
                        className="py-2 px-3 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 shadow-sm transition"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        Stock Out
                      </button>
                      <button
                        onClick={() => {
                          onClose();
                          onActionSelect && onActionSelect('TRANSFER', scannedResult.data);
                        }}
                        className="py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-1 shadow-sm transition"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        Transfer
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* LOCATION INSPECTION CARD */}
              {scannedResult.type === 'LOCATION' && (
                <div className="p-5 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[11px] font-bold rounded uppercase">
                        Location Verified
                      </span>
                      <h4 className="font-bold text-slate-900 text-lg mt-1">
                        {scannedResult.data.name}
                      </h4>
                      <p className="text-xs text-slate-500 font-mono">
                        Code: {scannedResult.data.code} • Section: {scannedResult.data.section_name || 'Main Area'}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Occupancy</div>
                      <div className="text-lg font-bold text-blue-700">{scannedResult.occupancyPercentage}%</div>
                    </div>
                  </div>

                  {/* Occupancy bar */}
                  <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div 
                      className={`h-full ${scannedResult.occupancyPercentage > 85 ? 'bg-amber-500' : 'bg-blue-600'}`} 
                      style={{ width: `${scannedResult.occupancyPercentage}%` }} 
                    />
                  </div>
                  <div className="flex justify-between text-[11px] text-slate-500">
                    <span>Stored: {scannedResult.totalOccupied} {scannedResult.data.capacity_unit}</span>
                    <span>Max Capacity: {scannedResult.data.capacity} {scannedResult.data.capacity_unit}</span>
                  </div>

                  {/* Stored products */}
                  <div className="bg-white p-3 rounded-lg border border-blue-100 text-xs">
                    <div className="font-semibold text-slate-700 mb-1.5">Products on this shelf:</div>
                    {scannedResult.items?.length === 0 ? (
                      <p className="text-slate-400 italic">Shelf is currently empty.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-32 overflow-y-auto">
                        {scannedResult.items.map(it => (
                          <div key={it.product_id} className="flex justify-between text-[11px] border-b border-slate-50 pb-1">
                            <span className="font-medium text-slate-800">{it.product_name}</span>
                            <span className="font-bold text-blue-700">{it.quantity} units</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      onClick={() => {
                        onClose();
                        onActionSelect && onActionSelect('VIEW_LOCATION', scannedResult.data);
                      }}
                      className="flex-1 py-2 px-3 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-semibold transition"
                    >
                      View Shelf Details
                    </button>
                    <button
                      onClick={() => {
                        setScannedResult(null);
                        setError(null);
                      }}
                      className="py-2 px-4 border border-slate-300 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition"
                    >
                      Scan Next
                    </button>
                  </div>
                </div>
              )}

              {/* BATCH INSPECTION CARD */}
              {scannedResult.type === 'BATCH' && (
                <div className="p-5 rounded-xl border border-purple-200 bg-purple-50/40 space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="px-2 py-0.5 bg-purple-100 text-purple-800 text-[11px] font-bold rounded uppercase">
                        Batch Record
                      </span>
                      <h4 className="font-bold text-slate-900 text-lg mt-1 font-mono">
                        {scannedResult.data.batch_number}
                      </h4>
                      <p className="text-xs text-slate-600 font-medium">
                        {scannedResult.data.product_name}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-xs text-slate-500">Remaining Qty</div>
                      <div className="text-lg font-bold text-purple-700">{scannedResult.data.current_quantity} Units</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-white p-2.5 rounded-lg border border-purple-100">
                      <span className="text-slate-400 block text-[10px]">EXPIRY DATE</span>
                      <span className={`font-semibold ${scannedResult.data.days_until_expiry < 0 ? 'text-rose-600' : 'text-slate-700'}`}>
                        {scannedResult.data.expiry_date || 'No Expiry'}
                        {scannedResult.data.days_until_expiry !== null && (
                          <span className="text-[10px] block">({scannedResult.data.days_until_expiry} days left)</span>
                        )}
                      </span>
                    </div>
                    <div className="bg-white p-2.5 rounded-lg border border-purple-100">
                      <span className="text-slate-400 block text-[10px]">PURCHASE COST</span>
                      <span className="font-semibold text-slate-700">₹{scannedResult.data.purchase_price}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      setScannedResult(null);
                      setError(null);
                    }}
                    className="w-full py-2 px-3 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-xs font-semibold transition"
                  >
                    Scan Another Code
                  </button>
                </div>
              )}

              {/* Scan Another Button */}
              {scannedResult.type === 'PRODUCT' && (
                <button
                  onClick={() => { setScannedResult(null); setError(null); }}
                  className="w-full text-center text-xs text-slate-500 hover:text-slate-800 font-medium py-1"
                >
                  Scan another barcode
                </button>
              )}

            </div>
          )}

        </div>

      </div>
    </div>
  );
}
