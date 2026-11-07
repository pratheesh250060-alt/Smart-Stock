import React, { useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Printer, Download, Sparkles, Tag, MapPin, Layers } from 'lucide-react';

export default function QRModal({ isOpen, onClose, data, type = 'PRODUCT', shopName = 'SmartStock AI' }) {
  if (!isOpen || !data) return null;

  const printAreaRef = useRef();

  // Construct QR Payload
  let qrPayload = '';
  let title = '';
  let subtitle = '';
  let badgeIcon = <Tag className="w-4 h-4 text-emerald-600" />;

  if (type === 'PRODUCT') {
    title = data.name;
    subtitle = `${data.brand || ''} ${data.variant ? `• ${data.variant}` : ''}`;
    qrPayload = JSON.stringify({
      app: 'SmartStock',
      type: 'PRODUCT',
      id: data.id,
      code: data.product_code,
      sku: data.sku,
      barcode: data.barcode,
      name: data.name,
      price: data.selling_price
    });
  } else if (type === 'LOCATION') {
    title = data.name;
    subtitle = `${data.section_name || 'Main Area'} • Code: ${data.code}`;
    badgeIcon = <MapPin className="w-4 h-4 text-blue-600" />;
    qrPayload = JSON.stringify({
      app: 'SmartStock',
      type: 'LOCATION',
      id: data.id,
      code: data.code,
      name: data.name,
      capacity: data.capacity,
      unit: data.capacity_unit
    });
  } else if (type === 'BATCH') {
    title = `Batch: ${data.batch_number}`;
    subtitle = `${data.product_name || 'Product'} • Exp: ${data.expiry_date || 'N/A'}`;
    badgeIcon = <Layers className="w-4 h-4 text-purple-600" />;
    qrPayload = JSON.stringify({
      app: 'SmartStock',
      type: 'BATCH',
      id: data.id,
      batchNo: data.batch_number,
      productId: data.product_id,
      cost: data.purchase_price,
      expiry: data.expiry_date
    });
  }

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadSvg = () => {
    const svg = document.getElementById('smartstock-qr-svg');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([svgData], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `QR_${type}_${(data.sku || data.code || data.batch_number || 'label').replace(/\s+/g, '_')}.svg`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100 animate-in fade-in zoom-in duration-200">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 rounded-lg">
              {badgeIcon}
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-base">
                {type === 'PRODUCT' ? 'Product QR Code' : type === 'LOCATION' ? 'Storage Location QR' : 'Batch Trace QR'}
              </h3>
              <p className="text-xs text-slate-500">Scan with SmartStock mobile or scanner</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Label Printable Content */}
        <div className="p-6 flex flex-col items-center text-center">
          
          <div 
            ref={printAreaRef}
            className="bg-white p-5 rounded-xl border-2 border-dashed border-slate-300 w-full flex flex-col items-center shadow-inner"
          >
            <div className="text-[11px] font-bold tracking-wider uppercase text-emerald-700 mb-1 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              {shopName}
            </div>

            <div className="p-3 bg-white rounded-xl shadow-sm border border-slate-200 my-2">
              <QRCodeSVG
                id="smartstock-qr-svg"
                value={qrPayload}
                size={180}
                level="M"
                includeMargin={false}
              />
            </div>

            <h4 className="font-bold text-slate-900 text-lg leading-tight mt-1">
              {title}
            </h4>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {subtitle}
            </p>

            {/* Extra tags */}
            <div className="flex flex-wrap items-center justify-center gap-2 mt-3 pt-3 border-t border-slate-100 w-full text-xs">
              {type === 'PRODUCT' && (
                <>
                  <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded font-mono font-semibold">
                    SKU: {data.sku}
                  </span>
                  <span className="px-2.5 py-0.5 bg-emerald-100 text-emerald-800 rounded font-bold">
                    Price: ₹{data.selling_price}
                  </span>
                  {data.barcode && (
                    <span className="px-2.5 py-0.5 bg-blue-50 text-blue-700 rounded font-mono text-[11px]">
                      BC: {data.barcode}
                    </span>
                  )}
                </>
              )}

              {type === 'LOCATION' && (
                <>
                  <span className="px-2.5 py-0.5 bg-blue-100 text-blue-800 rounded font-mono font-bold">
                    LOC: {data.code}
                  </span>
                  <span className="px-2.5 py-0.5 bg-slate-100 text-slate-700 rounded">
                    Cap: {data.capacity} {data.capacity_unit}
                  </span>
                </>
              )}

              {type === 'BATCH' && (
                <>
                  <span className="px-2.5 py-0.5 bg-purple-100 text-purple-800 rounded font-mono font-bold">
                    {data.batch_number}
                  </span>
                  <span className="px-2.5 py-0.5 bg-amber-100 text-amber-800 rounded">
                    Rem: {data.current_quantity} Units
                  </span>
                </>
              )}
            </div>
          </div>

          <p className="text-[11px] text-slate-400 mt-3">
            Physical label size: 50mm × 50mm sticker or shelf card
          </p>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
          <button
            onClick={handleDownloadSvg}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-medium text-sm hover:bg-slate-100 transition active:scale-95"
          >
            <Download className="w-4 h-4" />
            Download SVG
          </button>
          <button
            onClick={handlePrint}
            className="flex-1 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 text-white font-medium text-sm hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition active:scale-95"
          >
            <Printer className="w-4 h-4" />
            Print Label
          </button>
        </div>

      </div>
    </div>
  );
}
