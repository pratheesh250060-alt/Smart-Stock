import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import { QRCodeSVG } from 'qrcode.react';
import {
  QrCode, Printer, Download, Sparkles, Filter,
  Tag, MapPin, Layers
} from 'lucide-react';

export default function QRManagementView() {
  const { currentShop } = useAuth();
  const [tab, setTab] = useState('PRODUCTS'); // 'PRODUCTS', 'LOCATIONS', 'BATCHES'
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        if (tab === 'PRODUCTS') {
          const res = await apiRequest('/products');
          setItems(res.products || []);
        } else if (tab === 'LOCATIONS') {
          const res = await apiRequest('/locations');
          setItems(res.allLocations || []);
        } else if (tab === 'BATCHES') {
          const res = await apiRequest('/batches');
          setItems(res.batches || []);
        }
      } catch (e) {
        console.error('Failed to load QR items:', e);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [currentShop, tab]);

  const handlePrintSheet = () => {
    window.print();
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
              <QrCode className="w-5 h-5" />
            </span>
            QR & Barcode Label Sheets
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 8: Generate and print physical sticker sheets for products, shelves, and batch traces
          </p>
        </div>

        <button
          onClick={handlePrintSheet}
          disabled={items.length === 0}
          className="flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/30 transition active:scale-95"
        >
          <Printer className="w-4 h-4" />
          <span>Print Sticker Sheet</span>
        </button>
      </div>

      {/* Mode Selector */}
      <div className="flex gap-2 no-print">
        <button
          onClick={() => setTab('PRODUCTS')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
            tab === 'PRODUCTS' ? 'bg-slate-900 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Tag className="w-3.5 h-3.5" />
          <span>Product Labels ({tab === 'PRODUCTS' ? items.length : '...'})</span>
        </button>

        <button
          onClick={() => setTab('LOCATIONS')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
            tab === 'LOCATIONS' ? 'bg-slate-900 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Shelf & Rack Labels</span>
        </button>

        <button
          onClick={() => setTab('BATCHES')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
            tab === 'BATCHES' ? 'bg-slate-900 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Batch Trace Labels</span>
        </button>
      </div>

      {/* Multi-Label Sticker Grid */}
      <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Generating printable label grid...</div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-slate-400 text-xs">No items to print.</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 print:grid-cols-3 print:gap-3">
            {items.map((it) => {
              let qrPayload = '';
              let labelTitle = '';
              let labelSub = '';
              let priceOrCap = '';

              if (tab === 'PRODUCTS') {
                labelTitle = it.name;
                labelSub = `SKU: ${it.sku}`;
                priceOrCap = `₹${it.selling_price}`;
                qrPayload = JSON.stringify({
                  app: 'SmartStock',
                  type: 'PRODUCT',
                  id: it.id,
                  code: it.product_code,
                  sku: it.sku,
                  price: it.selling_price
                });
              } else if (tab === 'LOCATIONS') {
                labelTitle = it.name;
                labelSub = `CODE: ${it.code}`;
                priceOrCap = `Cap: ${it.capacity} ${it.capacity_unit}`;
                qrPayload = JSON.stringify({
                  app: 'SmartStock',
                  type: 'LOCATION',
                  id: it.id,
                  code: it.code,
                  name: it.name
                });
              } else if (tab === 'BATCHES') {
                labelTitle = it.batch_number;
                labelSub = it.product_name;
                priceOrCap = it.expiry_date ? `Exp: ${it.expiry_date}` : 'No Exp';
                qrPayload = JSON.stringify({
                  app: 'SmartStock',
                  type: 'BATCH',
                  id: it.id,
                  batchNo: it.batch_number
                });
              }

              return (
                <div
                  key={it.id}
                  className="p-4 rounded-2xl border-2 border-dashed border-slate-300 flex flex-col items-center text-center bg-white shadow-xs print:shadow-none print:border-slate-400 page-break-inside-avoid"
                >
                  <div className="text-[9px] font-bold tracking-wider uppercase text-emerald-800 mb-1 truncate w-full">
                    {currentShop?.name}
                  </div>

                  <div className="p-2 bg-white rounded-lg border border-slate-200 my-1">
                    <QRCodeSVG
                      value={qrPayload}
                      size={100}
                      level="M"
                      includeMargin={false}
                    />
                  </div>

                  <div className="font-bold text-slate-900 text-xs truncate w-full mt-1">
                    {labelTitle}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono truncate w-full">
                    {labelSub}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-700 mt-1">
                    {priceOrCap}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
}
