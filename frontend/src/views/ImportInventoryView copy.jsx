import React, { useState } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  FileSpreadsheet, UploadCloud, CheckCircle2, AlertCircle, ArrowRight,
  Sparkles, Check, Edit2, AlertTriangle
} from 'lucide-react';

export default function ImportInventoryView({ onImportComplete }) {
  const { currentShop } = useAuth();

  const [step, setStep] = useState(1); // 1 = Upload, 2 = Map, 3 = Validate & Commit
  const [csvContent, setCsvContent] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  // Preview & Mapping
  const [headers, setHeaders] = useState([]);
  const [previewRows, setPreviewRows] = useState([]);
  const [totalRows, setTotalRows] = useState(0);
  const [targetFields, setTargetFields] = useState([]);
  const [mapping, setMapping] = useState({});

  // Validated rows
  const [validatedRows, setValidatedRows] = useState([]);
  const [errorCount, setErrorCount] = useState(0);
  const [validCount, setValidCount] = useState(0);

  // Sample CSV template for 1-click test
  const sampleCsvData = `Product Title,Brand Name,Product Category,Pack Size,SKU Code,UPC Barcode,Cost Rate,MRP Rate,Reorder Threshold,Assigned Shelf
Basmati Supreme,Royal Heritage,Rice and Grains,1 kg Pouch,RICE-BASM-1K,8901030099111,120,155,10,Rack A1 - Shelf 1
Cold Pressed Gingelly Oil,Idhayam,Edible Oils,500ml Bottle,OIL-GING-500,8901030099222,140,175,12,Rack C1 - Shelf 1
Whole Wheat Atta,Aashirvaad,Rice and Grains,5 kg Bag,ATTA-AASH-5K,8901030099333,220,265,15,Rack A2 - Pallet Bay
Milk Rusk Crunchy,Britannia,Snacks & Biscuits,200g Pack,RUSK-BRIT-200,8901030099444,35,48,25,Rack B1 - Shelf 1`;

  const handleLoadSample = () => {
    setCsvContent(sampleCsvData);
  };

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      setCsvContent(event.target.result);
    };
    reader.readAsText(file);
  };

  // Preview CSV
  const handlePreview = async () => {
    if (!csvContent.trim()) {
      setError('Please paste or upload CSV text');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('/import-export/preview-csv', 'POST', { csvContent });
      setHeaders(res.headers);
      setPreviewRows(res.previewRows);
      setTotalRows(res.totalRows);
      setTargetFields(res.targetFields);
      setMapping(res.suggestedMapping || {});
      setStep(2); // Go to mapping step
    } catch (err) {
      setError(err.message || 'Failed to parse CSV');
    } finally {
      setLoading(false);
    }
  };

  // Validate Mappings
  const handleValidate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest('/import-export/validate-import', 'POST', {
        rows: previewRows,
        mapping
      });

      setValidatedRows(res.validatedRows);
      setErrorCount(res.errorCount);
      setValidCount(res.validCount);
      setStep(3); // Go to validation & commit step
    } catch (err) {
      setError(err.message || 'Validation failed');
    } finally {
      setLoading(false);
    }
  };

  // Commit valid rows
  const handleCommit = async () => {
    setLoading(true);
    setError(null);
    try {
      const validRowsToImport = validatedRows.filter(r => r.isValid);
      const res = await apiRequest('/import-export/commit-import', 'POST', {
        rows: validRowsToImport
      });

      setSuccess(res.message);
      setTimeout(() => {
        onImportComplete && onImportComplete();
      }, 2000);
    } catch (err) {
      setError(err.message || 'Failed to commit import');
    } finally {
      setLoading(false);
    }
  };

  const updateMappingField = (targetKey, headerName) => {
    setMapping(prev => ({
      ...prev,
      [targetKey]: headerName
    }));
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-100 text-blue-800 text-xs font-bold mb-2">
          <FileSpreadsheet className="w-3.5 h-3.5 text-blue-600" />
          <span>Step 4 Option B: Inventory Spreadsheet Importer</span>
        </div>
        <h2 className="text-2xl font-black text-slate-900 tracking-tight">Import Existing Inventory</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          Upload your product spreadsheet, map column headers, validate for missing or erroneous data, and import directly into your catalog.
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

      {/* STEP 1: UPLOAD OR PASTE CSV */}
      {step === 1 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-bold text-slate-800 uppercase tracking-wider">
              1. Upload CSV or Paste Spreadsheet Text
            </label>
            <button
              onClick={handleLoadSample}
              className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Load Sample Template
            </button>
          </div>

          <div className="border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center hover:border-emerald-500 transition bg-slate-50/50">
            <UploadCloud className="w-10 h-10 text-slate-400 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-700">Choose CSV File from Device</p>
            <input
              type="file"
              accept=".csv, text/csv"
              onChange={handleFileUpload}
              className="mt-2 text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100 cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">Or Paste CSV Text Directly:</label>
            <textarea
              rows={8}
              value={csvContent}
              onChange={(e) => setCsvContent(e.target.value)}
              placeholder="Product Name,Category,SKU,Selling Price..."
              className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              onClick={handlePreview}
              disabled={loading || !csvContent.trim()}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs disabled:opacity-50"
            >
              <span>{loading ? 'Reading Spreadsheet...' : 'Continue to Column Mapping'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: COLUMN MAPPER */}
      {step === 2 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h3 className="font-bold text-slate-900 text-base">2. Map Spreadsheet Columns</h3>
              <p className="text-xs text-slate-500">Match your uploaded CSV columns to SmartStock catalog fields</p>
            </div>
            <button
              onClick={() => setStep(1)}
              className="text-xs text-slate-400 hover:text-slate-700 underline"
            >
              Change CSV
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {targetFields.map(f => (
              <div key={f.key} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                <div>
                  <div className="font-bold text-slate-800">
                    {f.label} {f.required && <span className="text-rose-500">*</span>}
                  </div>
                  <div className="text-[10px] font-mono text-slate-400">{f.key}</div>
                </div>

                <select
                  value={mapping[f.key] || ''}
                  onChange={(e) => updateMappingField(f.key, e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">— Skip Field —</option>
                  {headers.map(h => (
                    <option key={h} value={h}>{h}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex justify-end pt-4 border-t border-slate-100">
            <button
              onClick={handleValidate}
              disabled={loading || !mapping.name || !mapping.selling_price}
              className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs disabled:opacity-50"
            >
              <span>{loading ? 'Validating Data...' : 'Validate Imported Rows'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: PREVIEW, VALIDATE ERRORS & COMMIT */}
      {step === 3 && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h3 className="font-bold text-slate-900 text-base">3. Review & Validate Imported Data</h3>
              <p className="text-xs text-slate-500">
                Found {validCount} valid items and {errorCount} items with validation issues.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-emerald-100 text-emerald-800 rounded-full text-xs font-bold">
                {validCount} Ready
              </span>
              {errorCount > 0 && (
                <span className="px-3 py-1 bg-rose-100 text-rose-800 rounded-full text-xs font-bold">
                  {errorCount} Errors
                </span>
              )}
            </div>
          </div>

          {/* Validation Table */}
          <div className="overflow-x-auto border border-slate-200 rounded-2xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-400 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">Product Name</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">SKU</th>
                  <th className="py-2.5 px-3 text-right">Cost Price</th>
                  <th className="py-2.5 px-3 text-right">Retail Price</th>
                  <th className="py-2.5 px-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {validatedRows.map((r) => (
                  <tr key={r._rowId} className={r.isValid ? 'hover:bg-slate-50' : 'bg-rose-50/50'}>
                    <td className="py-2.5 px-3 text-slate-400 font-mono text-[10px]">{r._rowId}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-800">{r.name || '—'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{r.category || 'Uncategorized'}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-700">{r.sku || 'Auto-generated'}</td>
                    <td className="py-2.5 px-3 text-right font-medium text-slate-700">₹{r.purchase_price}</td>
                    <td className="py-2.5 px-3 text-right font-bold text-emerald-700">₹{r.selling_price}</td>
                    <td className="py-2.5 px-3">
                      {r.isValid ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold text-[11px]">
                          <Check className="w-3.5 h-3.5" /> Valid
                        </span>
                      ) : (
                        <span className="text-rose-600 font-semibold text-[11px] block">
                          {r.errors.join(', ')}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <button
              onClick={() => setStep(2)}
              className="text-xs text-slate-500 hover:text-slate-800 font-medium underline"
            >
              Adjust Column Mappings
            </button>

            <button
              onClick={handleCommit}
              disabled={loading || validCount === 0}
              className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/30 transition active:scale-95 disabled:opacity-50"
            >
              {loading ? 'Importing...' : `Commit ${validCount} Products to Catalog`}
            </button>
          </div>
        </div>
      )}

    </div>
  );
}
