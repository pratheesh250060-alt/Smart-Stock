import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  BarChart3, Download, Layers, MapPin, Boxes, TrendingUp,
  FileSpreadsheet, Sparkles, AlertCircle
} from 'lucide-react';

export default function ReportsView() {
  const { currentShop } = useAuth();
  const [activeReport, setActiveReport] = useState('PRODUCT_STOCK'); // 'PRODUCT_STOCK', 'LOCATION_STOCK', 'BATCH_STOCK', 'VELOCITY'
  const [reportData, setReportData] = useState([]);
  const [velocityData, setVelocityData] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchReport = async () => {
    setLoading(true);
    try {
      if (activeReport === 'PRODUCT_STOCK') {
        const res = await apiRequest('/reports/product-stock');
        setReportData(res.report || []);
      } else if (activeReport === 'LOCATION_STOCK') {
        const res = await apiRequest('/reports/location-stock');
        setReportData(res.report || []);
      } else if (activeReport === 'BATCH_STOCK') {
        const res = await apiRequest('/reports/batch-stock');
        setReportData(res.report || []);
      } else if (activeReport === 'VELOCITY') {
        const res = await apiRequest('/reports/velocity');
        setVelocityData(res);
      }
    } catch (e) {
      console.error('Failed to load report:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [currentShop, activeReport]);

  const handleExportCsv = () => {
    if (activeReport === 'VELOCITY') return;
    if (reportData.length === 0) return;

    let headers = [];
    let rows = [];

    if (activeReport === 'PRODUCT_STOCK') {
      headers = ['Product Code', 'Product Name', 'Category', 'SKU', 'Available Stock', 'Purchase Price', 'Total Cost Value', 'Selling Price', 'Total Retail Value', 'Stock Status'];
      rows = reportData.map(r => [
        r.product_code, `"${r.name}"`, `"${r.category_name || ''}"`, r.sku, r.total_stock, r.purchase_price, r.total_cost_value, r.selling_price, r.total_retail_value, r.stock_status
      ]);
    } else if (activeReport === 'LOCATION_STOCK') {
      headers = ['Location Code', 'Location Name', 'Section', 'Type', 'Current Occupancy', 'Capacity', 'Occupancy %', 'Unit', 'Product Count'];
      rows = reportData.map(r => [
        r.code, `"${r.name}"`, `"${r.section_name || ''}"`, r.type, r.current_occupancy, r.capacity, `${r.occupancy_percentage}%`, r.capacity_unit, r.unique_product_count
      ]);
    } else if (activeReport === 'BATCH_STOCK') {
      headers = ['Batch Number', 'Product Name', 'SKU', 'Remaining Qty', 'Purchase Cost', 'Batch Valuation', 'Expiry Date', 'Days Until Expiry', 'Status'];
      rows = reportData.map(r => [
        r.batch_number, `"${r.product_name}"`, r.sku, r.current_quantity, r.purchase_price, r.batch_valuation, r.expiry_date || 'N/A', r.days_until_expiry || 'N/A', r.expiry_status
      ]);
    }

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `smartstock_report_${activeReport.toLowerCase()}_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-cyan-100 text-cyan-700 rounded-xl">
              <BarChart3 className="w-5 h-5" />
            </span>
            Reports & Inventory Analytics
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 12: Multi-dimensional reports for products, storage racks, batches, and real transaction velocity
          </p>
        </div>

        {activeReport !== 'VELOCITY' && (
          <button
            onClick={handleExportCsv}
            disabled={reportData.length === 0}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold shadow-xs transition"
          >
            <Download className="w-4 h-4 text-emerald-400" />
            <span>Export Report (CSV)</span>
          </button>
        )}
      </div>

      {/* Report Selector Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => setActiveReport('PRODUCT_STOCK')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
            activeReport === 'PRODUCT_STOCK' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Boxes className="w-4 h-4" />
          <span>Product-Wise Stock</span>
        </button>

        <button
          onClick={() => setActiveReport('LOCATION_STOCK')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
            activeReport === 'LOCATION_STOCK' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <MapPin className="w-4 h-4" />
          <span>Location Occupancy</span>
        </button>

        <button
          onClick={() => setActiveReport('BATCH_STOCK')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
            activeReport === 'BATCH_STOCK' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Batch & Expiry Valuation</span>
        </button>

        <button
          onClick={() => setActiveReport('VELOCITY')}
          className={`px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 transition ${
            activeReport === 'VELOCITY' ? 'bg-emerald-600 text-white shadow-xs' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Fast & Slow Moving Analytics</span>
        </button>
      </div>

      {/* REPORT CONTENT BODY */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-12 text-center text-slate-400 text-xs">Generating report data...</div>
        ) : (
          <>
            {/* 1. PRODUCT-WISE STOCK REPORT */}
            {activeReport === 'PRODUCT_STOCK' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-5 font-bold">Product</th>
                      <th className="py-3 px-4 font-bold">Category</th>
                      <th className="py-3 px-4 font-bold">SKU</th>
                      <th className="py-3 px-4 font-bold text-center">Available Stock</th>
                      <th className="py-3 px-4 font-bold text-right">Cost Value</th>
                      <th className="py-3 px-4 font-bold text-right">Retail Value</th>
                      <th className="py-3 px-5 font-bold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportData.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-5 font-bold text-slate-900">{r.name}</td>
                        <td className="py-3.5 px-4 text-slate-600">{r.category_name || 'Unassigned'}</td>
                        <td className="py-3.5 px-4 font-mono text-slate-700">{r.sku}</td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-900">{r.total_stock}</td>
                        <td className="py-3.5 px-4 text-right font-medium text-slate-700">₹{Number(r.total_cost_value || 0).toLocaleString()}</td>
                        <td className="py-3.5 px-4 text-right font-bold text-emerald-700">₹{Number(r.total_retail_value || 0).toLocaleString()}</td>
                        <td className="py-3.5 px-5 text-right">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            r.stock_status === 'LOW_STOCK' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {r.stock_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 2. LOCATION-WISE OCCUPANCY REPORT */}
            {activeReport === 'LOCATION_STOCK' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-5 font-bold">Location</th>
                      <th className="py-3 px-4 font-bold">Section</th>
                      <th className="py-3 px-4 font-bold">Type</th>
                      <th className="py-3 px-4 font-bold">Stored Units</th>
                      <th className="py-3 px-4 font-bold">Max Capacity</th>
                      <th className="py-3 px-4 font-bold">Occupancy %</th>
                      <th className="py-3 px-5 font-bold text-right">Product Lines</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportData.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-5 font-bold text-slate-900">
                          {l.name}
                          <span className="text-[10px] font-mono text-slate-400 block">{l.code}</span>
                        </td>
                        <td className="py-3.5 px-4 text-slate-600">{l.section_name || 'Main Area'}</td>
                        <td className="py-3.5 px-4"><span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] font-semibold">{l.type}</span></td>
                        <td className="py-3.5 px-4 font-bold text-slate-900">{l.current_occupancy} {l.capacity_unit}</td>
                        <td className="py-3.5 px-4 text-slate-600">{l.capacity} {l.capacity_unit}</td>
                        <td className="py-3.5 px-4">
                          <span className={`font-bold ${l.occupancy_percentage >= 85 ? 'text-rose-600' : 'text-slate-800'}`}>
                            {l.occupancy_percentage}%
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right font-medium text-slate-700">{l.unique_product_count} types</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 3. BATCH & EXPIRY VALUATION REPORT */}
            {activeReport === 'BATCH_STOCK' && (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-5 font-bold">Batch Number</th>
                      <th className="py-3 px-4 font-bold">Product</th>
                      <th className="py-3 px-4 font-bold">Shelf Location</th>
                      <th className="py-3 px-4 font-bold text-center">Remaining</th>
                      <th className="py-3 px-4 font-bold text-right">Batch Valuation</th>
                      <th className="py-3 px-4 font-bold">Expiry Date</th>
                      <th className="py-3 px-5 font-bold text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportData.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/70 transition">
                        <td className="py-3.5 px-5 font-mono font-bold text-slate-900">{b.batch_number}</td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900">{b.product_name}</div>
                          <div className="text-[10px] font-mono text-slate-400">{b.sku}</div>
                        </td>
                        <td className="py-3.5 px-4 text-slate-700">{b.location_name || 'Unassigned'}</td>
                        <td className="py-3.5 px-4 text-center font-bold text-slate-900">{b.current_quantity}</td>
                        <td className="py-3.5 px-4 text-right font-bold text-emerald-700">₹{Number(b.batch_valuation || 0).toLocaleString()}</td>
                        <td className="py-3.5 px-4 text-slate-700">{b.expiry_date || 'No Expiry'}</td>
                        <td className="py-3.5 px-5 text-right">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            b.expiry_status === 'EXPIRED' ? 'bg-rose-100 text-rose-800' :
                            b.expiry_status === 'NEAR_EXPIRY' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                          }`}>
                            {b.expiry_status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* 4. FAST & SLOW MOVING ANALYTICS (Rule: Computed strictly from real transaction data) */}
            {activeReport === 'VELOCITY' && (
              <div className="p-8 space-y-6">
                
                {/* Rule Guardrail banner */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-600 flex items-start gap-2.5">
                  <Sparkles className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong>Data Integrity Notice:</strong> SmartStock AI computes movement velocity <strong>strictly from actual recorded sales/dispatches</strong>. No synthetic or invented sales numbers are displayed.
                  </div>
                </div>

                {!velocityData?.hasData ? (
                  <div className="py-12 text-center text-slate-400 text-xs space-y-2">
                    <p className="font-semibold text-slate-700">{velocityData?.message || 'No recorded dispatches yet.'}</p>
                    <p>Record Stock Out / Sales transactions to generate historical velocity statistics.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    
                    {/* Fast Moving Items */}
                    <div className="p-5 bg-emerald-50/50 rounded-2xl border border-emerald-200 space-y-3">
                      <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                        <TrendingUp className="w-4 h-4 text-emerald-600" />
                        <span>Top Fast-Moving Products</span>
                      </div>
                      <div className="space-y-2">
                        {velocityData.fastMoving?.map((p, idx) => (
                          <div key={p.id} className="p-3 bg-white rounded-xl border border-emerald-100 flex justify-between items-center text-xs">
                            <div className="flex items-center gap-2.5">
                              <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold text-[10px]">
                                {idx + 1}
                              </span>
                              <div>
                                <div className="font-bold text-slate-900">{p.name}</div>
                                <div className="text-[10px] text-slate-400 font-mono">{p.sku}</div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-black text-emerald-700">{p.total_dispatched_units} units dispatched</div>
                              <div className="text-[10px] text-slate-400">₹{p.total_dispatched_value} sales</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Slow Moving Items */}
                    <div className="p-5 bg-amber-50/50 rounded-2xl border border-amber-200 space-y-3">
                      <div className="flex items-center gap-2 text-amber-900 font-bold text-sm">
                        <Boxes className="w-4 h-4 text-amber-600" />
                        <span>Slow-Moving Products (Capital Idle)</span>
                      </div>
                      <div className="space-y-2">
                        {velocityData.slowMoving?.map((p) => (
                          <div key={p.id} className="p-3 bg-white rounded-xl border border-amber-100 flex justify-between items-center text-xs">
                            <div>
                              <div className="font-bold text-slate-900">{p.name}</div>
                              <div className="text-[10px] text-slate-400 font-mono">{p.sku}</div>
                            </div>
                            <div className="text-right">
                              <div className="font-bold text-amber-800">{p.current_stock} units in stock</div>
                              <div className="text-[10px] text-slate-400">{p.total_dispatched_units || 0} lifetime dispatches</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                  </div>
                )}

              </div>
            )}
          </>
        )}
      </div>

    </div>
  );
}
