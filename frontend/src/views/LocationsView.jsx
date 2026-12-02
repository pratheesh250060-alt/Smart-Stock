import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  MapPin, Plus, QrCode, Sparkles, FolderTree, Trash2, Edit3,
  CheckCircle2, AlertCircle, Layers, Box, Eye, X
} from 'lucide-react';
import QRModal from '../components/QRModal';

export default function LocationsView({ onNavigateToAiShelf }) {
  const { currentShop, canModule } = useAuth();

  const [sections, setSections] = useState([]);
  const [unassignedLocations, setUnassignedLocations] = useState([]);
  const [allLocations, setAllLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Modals
  const [isSectionModalOpen, setIsSectionModalOpen] = useState(false);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);
  const [selectedLocationForQr, setSelectedLocationForQr] = useState(null);
  const [selectedLocationForDetails, setSelectedLocationForDetails] = useState(null);
  const [deleting, setDeleting] = useState(null); // { type: 'section' | 'location', ...record }
  const [deleteLoading, setDeleteLoading] = useState(false);

  // Form states
  const [sectionName, setSectionName] = useState('');
  const [sectionDesc, setSectionDesc] = useState('');

  const [locSectionId, setLocSectionId] = useState('');
  const [locName, setLocName] = useState('');
  const [locCode, setLocCode] = useState('');
  const [locType, setLocType] = useState('Shelf');
  const [locCapacity, setLocCapacity] = useState('100');
  const [locUnit, setLocUnit] = useState('Units');

  const fetchLayout = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/locations');
      setSections(data.sections || []);
      setUnassignedLocations(data.unassignedLocations || []);
      setAllLocations(data.allLocations || []);
      if (data.sections?.length > 0 && !locSectionId) {
        setLocSectionId(data.sections[0].id);
      }
    } catch (err) {
      setError(err.message || 'Failed to fetch locations layout');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLayout();
  }, [currentShop]);

  const handleCreateSection = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/locations/sections', 'POST', {
        name: sectionName,
        description: sectionDesc
      });
      setSectionName('');
      setSectionDesc('');
      setIsSectionModalOpen(false);
      fetchLayout();
    } catch (err) {
      setError(err.message || 'Failed to add section');
    }
  };

  const handleCreateLocation = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/locations', 'POST', {
        sectionId: locSectionId ? Number(locSectionId) : null,
        name: locName,
        code: locCode || undefined,
        type: locType,
        capacity: Number(locCapacity) || 100,
        capacityUnit: locUnit
      });
      setLocName('');
      setLocCode('');
      setIsLocationModalOpen(false);
      fetchLayout();
    } catch (err) {
      setError(err.message || 'Failed to add location');
    }
  };

  const handleViewOccupancy = async (loc) => {
    try {
      const res = await apiRequest(`/locations/${loc.id}/occupancy`);
      setSelectedLocationForDetails(res);
    } catch (err) {
      setError(err.message || 'Failed to fetch shelf details');
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setDeleteLoading(true);
    setError(null);
    try {
      const endpoint = deleting.type === 'section'
        ? `/locations/sections/${deleting.id}`
        : `/locations/${deleting.id}`;
      const result = await apiRequest(endpoint, 'DELETE');
      setError(null);
      setNotice({ type: 'success', message: result.message || 'Deleted successfully' });
      setDeleting(null);
      fetchLayout();
    } catch (err) {
      setNotice({ type: 'error', message: err.message || 'Failed to delete' });
      setDeleting(null);
    } finally {
      setDeleteLoading(false);
    }
  };

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
            <span className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <MapPin className="w-5 h-5" />
            </span>
            Physical Shop Storage Structure
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Step 5: Define aisles, racks, and shelves with capacity limits and unique Location QR codes
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* AI Shelf Assistant Trigger */}
          <button
            onClick={onNavigateToAiShelf}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
          >
            <Sparkles className="w-4 h-4" />
            <span>AI Shelf Setup</span>
          </button>

          {canModule('locations', 'add') && (
            <>
              <button
                onClick={() => setIsSectionModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-xl text-xs font-semibold transition"
              >
                <Plus className="w-4 h-4" />
                <span>Add Section</span>
              </button>

              <button
                onClick={() => setIsLocationModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition"
              >
                <Plus className="w-4 h-4" />
                <span>Add Shelf / Rack</span>
              </button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border text-xs font-medium bg-emerald-50 border-emerald-200 text-emerald-800">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>{notice.message}</span>
          </div>
          <button onClick={() => setNotice(null)} className="p-1 rounded-lg hover:bg-black/5 transition">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {error && (
        <div className="p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-medium flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-500" />
          <span>{error}</span>
        </div>
      )}

      {/* Sections and Locations Layout Grid */}
      {loading ? (
        <div className="py-12 text-center text-slate-400 text-xs">
          <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
          Loading shop storage layout...
        </div>
      ) : sections.length === 0 && unassignedLocations.length === 0 ? (
        <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
          <MapPin className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">No Physical Structure Configured</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Organize your shop into Sections, Racks, and Shelves for easy QR scanning and stock picking.
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              onClick={() => setIsSectionModalOpen(true)}
              className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition"
            >
              Add Your First Section
            </button>
            <button
              onClick={onNavigateToAiShelf}
              className="px-4 py-2 bg-amber-500 text-white rounded-xl text-xs font-bold hover:bg-amber-600 transition flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Scan Photo with AI
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {sections.map(sec => (
            <div key={sec.id} className="bg-white rounded-3xl border border-slate-200 p-6 shadow-xs space-y-4">
              
              {/* Section Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 bg-blue-50 text-blue-600 rounded-xl">
                    <FolderTree className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">{sec.name}</h3>
                    <p className="text-xs text-slate-400 font-medium">{sec.description || 'Dedicated storage zone'}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                  {sec.locations?.length || 0} Storage Shelves
                  {canModule('locations', 'full') && (
                    <button
                      onClick={() => setDeleting({ type: 'section', id: sec.id, name: sec.name, extra: `${sec.locations?.length || 0} shelf(s) will become unassigned` })}
                      className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition"
                      title="Delete Section"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Shelves Grid */}
              {sec.locations?.length === 0 ? (
                <p className="text-xs text-slate-400 py-3 italic">No shelves added to this section yet.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {sec.locations.map(loc => {
                    const pct = loc.capacity > 0 ? Math.min(100, Math.round((loc.current_occupancy / loc.capacity) * 100)) : 0;
                    return (
                      <div 
                        key={loc.id}
                        className="p-4 bg-slate-50/70 rounded-2xl border border-slate-200 hover:border-slate-300 transition space-y-3"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold uppercase rounded">
                              {loc.type}
                            </span>
                            <h4 className="font-bold text-slate-900 text-sm mt-1">{loc.name}</h4>
                            <span className="text-[11px] font-mono text-slate-500">{loc.code}</span>
                          </div>

                          <div className="flex items-center gap-1">
                            {canModule('locations', 'full') && (
                              <button
                                onClick={() => setDeleting({ type: 'location', id: loc.id, name: loc.name, extra: `${loc.code} · ${loc.type}` })}
                                className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-rose-50 hover:border-rose-200 text-slate-400 hover:text-rose-600 transition"
                                title="Delete Location"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => setSelectedLocationForQr(loc)}
                              className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 transition"
                              title="Generate Location QR Label"
                            >
                              <QrCode className="w-4 h-4 text-emerald-600" />
                            </button>
                            <button
                              onClick={() => handleViewOccupancy(loc)}
                              className="p-1.5 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-700 transition"
                              title="View Shelf Items"
                            >
                              <Eye className="w-4 h-4 text-blue-600" />
                            </button>
                          </div>
                        </div>

                        {/* Occupancy bar */}
                        <div>
                          <div className="flex justify-between text-[11px] font-semibold text-slate-700 mb-1">
                            <span>Occupancy</span>
                            <span className={pct >= 90 ? 'text-rose-600 font-bold' : 'text-slate-800'}>
                              {pct}% ({loc.current_occupancy} / {loc.capacity} {loc.capacity_unit})
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
                            <div 
                              className={`h-full ${pct >= 90 ? 'bg-rose-500' : 'bg-emerald-600'}`} 
                              style={{ width: `${pct}%` }} 
                            />
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-400 flex justify-between pt-1 border-t border-slate-200/60">
                          <span>{loc.stored_product_types || 0} product lines</span>
                          <span className="text-emerald-700 font-semibold cursor-pointer hover:underline" onClick={() => handleViewOccupancy(loc)}>
                            Inspect Stored Stock
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          ))}
        </div>
      )}

      {/* Delete Confirmation */}
      {deleting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100">
            <div className="p-6 space-y-3">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-rose-50 text-rose-600 rounded-xl">
                  <Trash2 className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-slate-900 text-base">
                  {deleting.type === 'section' ? 'Delete Section' : 'Delete Location'}
                </h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {deleting.type === 'section'
                  ? `Delete section "${deleting.name}"? Its shelves are preserved and will become unassigned. No stock or history is lost.`
                  : `Delete location "${deleting.name}"? Locations holding stock cannot be deleted — transfer the stock first.`}
              </p>
              {deleting.extra && <div className="text-[11px] text-slate-400 font-mono">{deleting.extra}</div>}
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
              <button
                onClick={() => setDeleting(null)}
                disabled={deleteLoading}
                className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-100 transition disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleteLoading}
                className="py-2.5 px-5 rounded-xl bg-rose-600 text-white font-bold text-xs hover:bg-rose-700 shadow-md shadow-rose-600/20 transition active:scale-95 disabled:opacity-60 flex items-center gap-2"
              >
                {deleteLoading ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add Section */}
      {isSectionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900 text-base">Add Shop Section</h3>
              <button onClick={() => setIsSectionModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateSection} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Section Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Section A: Rice and Grains"
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
                <input
                  type="text"
                  placeholder="e.g. Bulk grains and rice racks"
                  value={sectionDesc}
                  onChange={(e) => setSectionDesc(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSectionModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800"
                >
                  Save Section
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add Location / Shelf */}
      {isLocationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-slate-900 text-base">Add Storage Location (Shelf / Rack)</h3>
              <button onClick={() => setIsLocationModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateLocation} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Parent Section *</label>
                <select
                  value={locSectionId}
                  onChange={(e) => setLocSectionId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-semibold"
                >
                  {sections.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Location Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Shelf A1-01"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Location Code</label>
                  <input
                    type="text"
                    placeholder="e.g. LOC-A1-S1"
                    value={locCode}
                    onChange={(e) => setLocCode(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Type *</label>
                  <select
                    value={locType}
                    onChange={(e) => setLocType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  >
                    <option value="Shelf">Shelf</option>
                    <option value="Rack">Rack</option>
                    <option value="Bin">Bin</option>
                    <option value="Pallet">Pallet</option>
                    <option value="Cold Storage">Cold Storage</option>
                    <option value="Counter">Checkout Counter</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Storage Capacity *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={locCapacity}
                    onChange={(e) => setLocCapacity(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Capacity Unit *</label>
                  <input
                    type="text"
                    required
                    value={locUnit}
                    onChange={(e) => setLocUnit(e.target.value)}
                    placeholder="e.g. Bags, Boxes, Units"
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsLocationModalOpen(false)}
                  className="px-4 py-2 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700"
                >
                  Save Location
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Shelf Occupancy Inspection (Step 8B QR details preview) */}
      {selectedLocationForDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 space-y-4">
            <div className="flex justify-between items-start border-b border-slate-100 pb-3">
              <div>
                <span className="px-2 py-0.5 bg-blue-100 text-blue-800 text-[10px] font-bold rounded uppercase">
                  {selectedLocationForDetails.location.type}
                </span>
                <h3 className="font-bold text-slate-900 text-base mt-1">
                  {selectedLocationForDetails.location.name}
                </h3>
                <p className="text-xs text-slate-400 font-mono">
                  Code: {selectedLocationForDetails.location.code} • Section: {selectedLocationForDetails.location.section_name}
                </p>
              </div>
              <button onClick={() => setSelectedLocationForDetails(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
              <div className="flex justify-between font-semibold text-slate-800 mb-1">
                <span>Occupancy Rate</span>
                <span>{selectedLocationForDetails.occupancyPercentage}%</span>
              </div>
              <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden my-1">
                <div 
                  className="h-full bg-blue-600" 
                  style={{ width: `${selectedLocationForDetails.occupancyPercentage}%` }} 
                />
              </div>
              <div className="flex justify-between text-[11px] text-slate-500">
                <span>Stored: {selectedLocationForDetails.totalOccupied} {selectedLocationForDetails.location.capacity_unit}</span>
                <span>Capacity: {selectedLocationForDetails.location.capacity} {selectedLocationForDetails.location.capacity_unit}</span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="font-bold text-xs text-slate-800">Stored Product Lines:</div>
              {selectedLocationForDetails.items?.length === 0 ? (
                <p className="text-xs text-slate-400 italic py-2">No products currently stored on this shelf.</p>
              ) : (
                <div className="max-h-48 overflow-y-auto space-y-1.5 divide-y divide-slate-100">
                  {selectedLocationForDetails.items.map(it => (
                    <div key={it.product_id} className="pt-1.5 flex justify-between items-center text-xs">
                      <div>
                        <div className="font-semibold text-slate-900">{it.product_name}</div>
                        <div className="text-[10px] font-mono text-slate-400">{it.sku}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-blue-700">{it.quantity} Units</div>
                        <div className="text-[10px] text-slate-400">₹{it.selling_price} each</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setSelectedLocationForDetails(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Location QR Code Modal (Step 8B) */}
      {selectedLocationForQr && (
        <QRModal
          isOpen={!!selectedLocationForQr}
          onClose={() => setSelectedLocationForQr(null)}
          data={selectedLocationForQr}
          type="LOCATION"
          shopName={currentShop?.name}
        />
      )}

    </div>
  );
}
