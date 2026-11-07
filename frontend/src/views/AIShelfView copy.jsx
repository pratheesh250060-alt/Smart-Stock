import React, { useState } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Sparkles, Camera, UploadCloud, CheckCircle2, AlertTriangle,
  Info, ArrowRight, ShieldCheck, Layers, MapPin
} from 'lucide-react';

export default function AIShelfView({ onSetupComplete }) {
  const { currentShop } = useAuth();

  const [preset, setPreset] = useState('standard-aisle');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);

  // Editable detection state for owner verification (Prompt Rule)
  const [sectionName, setSectionName] = useState('Section: AI Scanned Shelves');
  const [editableRacks, setEditableRacks] = useState([]);

  const handleStartAnalysis = async () => {
    setAnalyzing(true);
    setError(null);
    try {
      const res = await apiRequest('/vision/analyze-shelf-photo', 'POST', {
        samplePreset: preset,
        sectionName
      });

      setAnalysisResult(res);
      setSectionName(res.suggestedSectionName);
      setEditableRacks(res.detectedRacks);
    } catch (err) {
      setError(err.message || 'Vision analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleShelfChange = (rackIndex, shelfIndex, field, value) => {
    const updated = [...editableRacks];
    updated[rackIndex].shelves[shelfIndex][field] = value;
    setEditableRacks(updated);
  };

  const handleConfirmAndApply = async () => {
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/vision/apply-detected-shelves', 'POST', {
        sectionName,
        racks: editableRacks
      });
      setSuccess(true);
      setTimeout(() => {
        onSetupComplete && onSetupComplete();
      }, 1500);
    } catch (err) {
      setError(err.message || 'Failed to save confirmed shelf layout');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-8 max-w-5xl mx-auto space-y-6">
      
      {/* Header */}
      <div>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-bold mb-2">
          <Sparkles className="w-3.5 h-3.5 text-amber-600" />
          <span>Step 5: AI Computer Vision Assistant</span>
        </div>
        <h2 className="text-2xl font-black text-slate-900 tracking-tight">AI-Assisted Shelf Setup</h2>
        <p className="text-xs text-slate-500 mt-1 max-w-2xl">
          Upload or simulate photographs of your shop's physical aisles. Computer vision identifies visible tiers and suggests a storage structure for your review.
        </p>
      </div>

      {/* Strict Prompt Guardrail Alert Banner */}
      <div className="p-4 bg-amber-50/90 border border-amber-200 rounded-2xl flex items-start gap-3 text-xs text-amber-900">
        <Info className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
        <div className="space-y-1">
          <strong className="font-bold">Human Verification Required by SmartStock AI System:</strong>
          <p className="text-amber-800 leading-relaxed">
            AI detections are presented as suggestions only. Storage capacity cannot be assumed to be accurate from photographs alone. As the shop owner, you must verify rack names, shelf identifiers, and storage capacities below before saving.
          </p>
        </div>
      </div>

      {success && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>Storage structure verified and saved into shop layout!</span>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Preset / Upload Selector */}
      {!analysisResult && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-6">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2 uppercase tracking-wider">
              Select Shelf Photograph Source
            </label>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              
              <div
                onClick={() => setPreset('standard-aisle')}
                className={`p-4 rounded-2xl border-2 transition cursor-pointer ${
                  preset === 'standard-aisle' ? 'border-emerald-600 bg-emerald-50/50' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-slate-900 text-sm mb-1">Retail Grocery Gondola</div>
                <p className="text-xs text-slate-500">Multi-tier central aisle with top, eye-level, and base shelves.</p>
                <span className="mt-3 inline-block text-[10px] font-mono text-emerald-700 font-semibold">2 Racks • 5 Shelves</span>
              </div>

              <div
                onClick={() => setPreset('pharma-dispensary')}
                className={`p-4 rounded-2xl border-2 transition cursor-pointer ${
                  preset === 'pharma-dispensary' ? 'border-blue-600 bg-blue-50/50' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-slate-900 text-sm mb-1">Pharmacy Dispensary Racks</div>
                <p className="text-xs text-slate-500">Prescription tablet bays, bottle shelves, and bulk cartons.</p>
                <span className="mt-3 inline-block text-[10px] font-mono text-blue-700 font-semibold">2 Racks • 5 Tiers</span>
              </div>

              <div
                onClick={() => setPreset('pallet-warehouse')}
                className={`p-4 rounded-2xl border-2 transition cursor-pointer ${
                  preset === 'pallet-warehouse' ? 'border-amber-600 bg-amber-50/50' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="font-bold text-slate-900 text-sm mb-1">Heavy Pallet Bay</div>
                <p className="text-xs text-slate-500">Floor level pallets and heavy grain rack structures.</p>
                <span className="mt-3 inline-block text-[10px] font-mono text-amber-700 font-semibold">1 Bay • 2 Levels</span>
              </div>

            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-400">
              Uses simulated computer vision segmentation with confidence scoring.
            </span>
            <button
              onClick={handleStartAnalysis}
              disabled={analyzing}
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/30 transition flex items-center gap-2 active:scale-95"
            >
              <Sparkles className="w-4 h-4" />
              <span>{analyzing ? 'Analyzing Visible Racks...' : 'Analyze Shelf Photo'}</span>
            </button>
          </div>
        </div>
      )}

      {/* VERIFICATION & CONFIRMATION TABLE */}
      {analysisResult && (
        <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-xs space-y-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                AI Detection Results — Review & Edit
              </span>
              <h3 className="font-bold text-slate-900 text-lg mt-1">
                Confirm Physical Structure
              </h3>
            </div>

            <button
              onClick={() => { setAnalysisResult(null); setEditableRacks([]); }}
              className="text-xs text-slate-500 hover:text-slate-800 underline font-medium"
            >
              Analyze Different Image
            </button>
          </div>

          {/* Section Name Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
              Section Title for Detected Layout *
            </label>
            <input
              type="text"
              value={sectionName}
              onChange={(e) => setSectionName(e.target.value)}
              className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          {/* Detected Racks & Shelves Editable Table */}
          <div className="space-y-4">
            {editableRacks.map((rack, rIdx) => (
              <div key={rIdx} className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 bg-blue-100 text-blue-800 rounded-lg text-xs font-bold">Rack</span>
                    <input
                      type="text"
                      value={rack.rackName}
                      onChange={(e) => {
                        const updated = [...editableRacks];
                        updated[rIdx].rackName = e.target.value;
                        setEditableRacks(updated);
                      }}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold text-slate-800"
                    />
                  </div>
                  <span className="text-[11px] font-mono text-emerald-700 font-semibold bg-emerald-100/70 px-2 py-0.5 rounded">
                    Confidence: {Math.round(rack.confidence * 100)}%
                  </span>
                </div>

                {/* Shelves List */}
                <div className="space-y-2 pt-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 grid grid-cols-12 gap-2 px-2">
                    <span className="col-span-4">Shelf Name</span>
                    <span className="col-span-3">Location Code</span>
                    <span className="col-span-2">Capacity</span>
                    <span className="col-span-2">Unit</span>
                    <span className="col-span-1 text-right">Score</span>
                  </div>

                  {rack.shelves.map((sh, sIdx) => (
                    <div key={sIdx} className="grid grid-cols-12 gap-2 bg-white p-2.5 rounded-xl border border-slate-200 text-xs items-center">
                      <div className="col-span-4">
                        <input
                          type="text"
                          value={sh.name}
                          onChange={(e) => handleShelfChange(rIdx, sIdx, 'name', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-medium"
                        />
                      </div>
                      <div className="col-span-3">
                        <input
                          type="text"
                          value={sh.code}
                          onChange={(e) => handleShelfChange(rIdx, sIdx, 'code', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="number"
                          value={sh.estimatedCapacity}
                          onChange={(e) => handleShelfChange(rIdx, sIdx, 'estimatedCapacity', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-bold text-slate-800"
                        />
                      </div>
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={sh.unit}
                          onChange={(e) => handleShelfChange(rIdx, sIdx, 'unit', e.target.value)}
                          className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs"
                        />
                      </div>
                      <div className="col-span-1 text-right font-mono text-[10px] text-slate-400">
                        {Math.round(sh.confidence * 100)}%
                      </div>
                    </div>
                  ))}
                </div>

              </div>
            ))}
          </div>

          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <span className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Verified by store owner before writing to shop database
            </span>

            <button
              onClick={handleConfirmAndApply}
              disabled={saving}
              className="px-8 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-md shadow-emerald-600/30 transition active:scale-95"
            >
              {saving ? 'Creating Shelves...' : 'Verify & Create Shop Structure'}
            </button>
          </div>

        </div>
      )}

    </div>
  );
}
