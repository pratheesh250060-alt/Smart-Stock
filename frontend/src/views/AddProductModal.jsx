import React, { useState, useEffect } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  X, PlusCircle, AlertCircle, Info, Sparkles, Tag,
  Layers, Package, DollarSign, MapPin
} from 'lucide-react';

export default function AddProductModal({ isOpen, onClose, onProductCreated }) {
  const { currentShop, t } = useAuth();
  const shopType = currentShop?.type || 'Grocery Store';

  const [categories, setCategories] = useState([]);
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Common Product Master Fields (Step 7)
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [variant, setVariant] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [minStockLevel, setMinStockLevel] = useState('5');
  const [gstRate, setGstRate] = useState('0');
  const [hsnCode, setHsnCode] = useState('');
  const [taxCategory, setTaxCategory] = useState('');
  const [taxInclusive, setTaxInclusive] = useState('DEFAULT');
  const [gstEffectiveFrom, setGstEffectiveFrom] = useState('');
  const [defaultLocationId, setDefaultLocationId] = useState('');

  // Dynamic Shop-Specific Fields (Step 7)
  const [groceryWeight, setGroceryWeight] = useState('');
  const [groceryUom, setGroceryUom] = useState('kg');
  const [groceryPackType, setGroceryPackType] = useState('Pouch / Bag');

  const [pharmaStrength, setPharmaStrength] = useState('');
  const [pharmaManufacturer, setPharmaManufacturer] = useState('');
  const [pharmaPrescriptionReq, setPharmaPrescriptionReq] = useState(false);
  const [pharmaColdChain, setPharmaColdChain] = useState(false);

  const [clothingSize, setClothingSize] = useState('');
  const [clothingColor, setClothingColor] = useState('');
  const [clothingMaterial, setClothingMaterial] = useState('');
  const [clothingFit, setClothingFit] = useState('Regular Fit');

  const [elecModel, setElecModel] = useState('');
  const [elecWarranty, setElecWarranty] = useState('12 Months');
  const [elecSerialReq, setElecSerialReq] = useState(false);

  const [cosmeticShade, setCosmeticShade] = useState('');
  const [cosmeticVolume, setCosmeticVolume] = useState('');

  const [hwMaterial, setHwMaterial] = useState('');
  const [hwDimensions, setHwDimensions] = useState('');

  // Fetch categories & locations
  useEffect(() => {
    if (!isOpen) return;
    const fetchData = async () => {
      try {
        const catRes = await apiRequest('/categories');
        setCategories(catRes.categories || []);
        if (catRes.categories?.length > 0) {
          setCategoryId(catRes.categories[0].id);
        }

        const locRes = await apiRequest('/locations');
        setLocations(locRes.allLocations || []);
        if (locRes.allLocations?.length > 0) {
          setDefaultLocationId(locRes.allLocations[0].id);
        }
      } catch (e) {
        console.error('Failed to load categories/locations:', e);
      }
    };
    fetchData();
  }, [currentShop]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    // Build shop-specific attributes payload
    let shopSpecific = {};
    if (shopType === 'Grocery Store') {
      shopSpecific = { weight: groceryWeight, uom: groceryUom, pack_type: groceryPackType };
    } else if (shopType === 'Medical / Pharmacy') {
      shopSpecific = { strength: pharmaStrength, manufacturer: pharmaManufacturer, prescription_req: pharmaPrescriptionReq, cold_chain: pharmaColdChain };
    } else if (shopType === 'Clothing Store') {
      shopSpecific = { size: clothingSize, color: clothingColor, material: clothingMaterial, fit: clothingFit };
    } else if (shopType === 'Electronics Store') {
      shopSpecific = { model: elecModel, warranty: elecWarranty, serial_tracking: elecSerialReq };
    } else if (shopType === 'Cosmetics Store') {
      shopSpecific = { shade: cosmeticShade, volume: cosmeticVolume };
    } else if (shopType === 'Hardware Store') {
      shopSpecific = { material: hwMaterial, dimensions: hwDimensions };
    }

    try {
      await apiRequest('/products', 'POST', {
        name,
        brand,
        categoryId: categoryId ? Number(categoryId) : null,
        variant,
        sku: sku || undefined,
        barcode: barcode || undefined,
        purchasePrice: Number(purchasePrice) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        minStockLevel: Number(minStockLevel) || 5,
        gstRate: Number(gstRate) || 0,
        hsnCode: hsnCode || undefined,
        taxCategory: taxCategory || undefined,
        taxInclusive: taxInclusive === 'DEFAULT' ? undefined : (taxInclusive === 'INCLUSIVE' ? true : false),
        gstEffectiveFrom: gstEffectiveFrom || undefined,
        defaultLocationId: defaultLocationId ? Number(defaultLocationId) : null,
        shopSpecificFields: shopSpecific
      });

      onProductCreated && onProductCreated();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create product');
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full overflow-hidden border border-slate-100 flex flex-col max-h-[92vh]">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">Add New Product Master</h3>
              <p className="text-xs text-slate-500">Configured for {shopType}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          
          {/* Important Step 7 Callout */}
          <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-2xl flex items-start gap-2.5 text-xs text-amber-800">
            <Info className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong>Rule Notice:</strong> Registering a product creates its master catalog entry with <strong>0 initial stock</strong>. Initial physical quantities must be received through a separate <strong>Stock In</strong> transaction.
            </div>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form id="add-product-form" onSubmit={handleSubmit} className="space-y-4">
            
            {/* Row 1: Name and Brand */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ponni Boiled Rice"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Brand / Manufacturer
                </label>
                <input
                  type="text"
                  placeholder="e.g. Sri Murugan Supreme"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* Row 2: Category, Variant & Location */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Category
                </label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                >
                  <option value="">Unassigned</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Variant / Packaging
                </label>
                <input
                  type="text"
                  placeholder="e.g. 5 kg Bag, Size L"
                  value={variant}
                  onChange={(e) => setVariant(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Default Storage Location
                </label>
                <select
                  value={defaultLocationId}
                  onChange={(e) => setDefaultLocationId(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                >
                  <option value="">Select Shelf / Rack</option>
                  {locations.map(l => (
                    <option key={l.id} value={l.id}>{l.name} ({l.code})</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 3: SKU, Barcode */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Custom SKU (Auto-generated if blank)
                </label>
                <input
                  type="text"
                  placeholder="e.g. RICE-PONNI-5KG"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Existing Barcode (EAN / UPC)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 8901030010011"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* Row 4: Pricing & Min Stock */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 p-4 bg-slate-50/70 rounded-2xl border border-slate-100">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Purchase Price (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={purchasePrice}
                  onChange={(e) => setPurchasePrice(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Selling Price (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="0.00"
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  Min Stock Level
                </label>
                <input
                  type="number"
                  min="0"
                  value={minStockLevel}
                  onChange={(e) => setMinStockLevel(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1 uppercase tracking-wider">
                  {t('gst.rate')}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  list="gst-rate-options"
                  value={gstRate}
                  onChange={(e) => setGstRate(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                <datalist id="gst-rate-options">
                  {[0, 0.25, 1.5, 3, 5, 12, 18, 28, 40].map((r) => <option key={r} value={r} />)}
                </datalist>
              </div>
            </div>

            {/* GST CONFIGURATION (HSN / tax category / pricing mode / effective date) */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-slate-50/70 rounded-xl border border-slate-100 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">{t('gst.hsn')}</label>
                <input
                  type="text"
                  placeholder={t('gst.hsnPlaceholder')}
                  value={hsnCode}
                  onChange={(e) => setHsnCode(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">{t('gst.taxCategory')}</label>
                <input
                  type="text"
                  placeholder={t('gst.taxCategoryPlaceholder')}
                  value={taxCategory}
                  onChange={(e) => setTaxCategory(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">{t('gst.pricingMode')}</label>
                <select
                  value={taxInclusive}
                  onChange={(e) => setTaxInclusive(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                >
                  <option value="DEFAULT">{t('gst.useShopDefault')}</option>
                  <option value="EXCLUSIVE">{t('gst.taxExclusive')}</option>
                  <option value="INCLUSIVE">{t('gst.taxInclusive')}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">{t('gst.effectiveFrom')}</label>
                <input
                  type="date"
                  value={gstEffectiveFrom}
                  onChange={(e) => setGstEffectiveFrom(e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            {/* SHOP TYPE SPECIFIC ATTRIBUTES (Step 7 Examples) */}
            <div className="pt-2">
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-2 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Shop-Specific Fields ({shopType})</span>
              </div>

              {shopType === 'Grocery Store' && (
                <div className="grid grid-cols-3 gap-3 p-3 bg-emerald-50/50 rounded-xl border border-emerald-100 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Weight / Volume</label>
                    <input
                      type="text"
                      placeholder="e.g. 5 kg"
                      value={groceryWeight}
                      onChange={(e) => setGroceryWeight(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Unit of Measure</label>
                    <select
                      value={groceryUom}
                      onChange={(e) => setGroceryUom(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    >
                      <option value="kg">kg (Kilogram)</option>
                      <option value="g">g (Grams)</option>
                      <option value="L">L (Litres)</option>
                      <option value="ml">ml (Millilitres)</option>
                      <option value="pcs">pcs (Pieces)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Package Type</label>
                    <input
                      type="text"
                      placeholder="e.g. Foil Pouch"
                      value={groceryPackType}
                      onChange={(e) => setGroceryPackType(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
              )}

              {shopType === 'Medical / Pharmacy' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-blue-50/50 rounded-xl border border-blue-100 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Drug Strength</label>
                    <input
                      type="text"
                      placeholder="e.g. 650mg, 10ml"
                      value={pharmaStrength}
                      onChange={(e) => setPharmaStrength(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Pharma Mfg</label>
                    <input
                      type="text"
                      placeholder="e.g. Micro Labs"
                      value={pharmaManufacturer}
                      onChange={(e) => setPharmaManufacturer(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-4">
                    <input
                      type="checkbox"
                      id="rx-req"
                      checked={pharmaPrescriptionReq}
                      onChange={(e) => setPharmaPrescriptionReq(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <label htmlFor="rx-req" className="text-[11px] font-medium text-slate-700">Prescription (Rx)</label>
                  </div>
                  <div className="flex items-center gap-2 pt-4">
                    <input
                      type="checkbox"
                      id="cold-req"
                      checked={pharmaColdChain}
                      onChange={(e) => setPharmaColdChain(e.target.checked)}
                      className="rounded text-blue-600"
                    />
                    <label htmlFor="cold-req" className="text-[11px] font-medium text-slate-700">Cold Chain (2-8°C)</label>
                  </div>
                </div>
              )}

              {shopType === 'Clothing Store' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 bg-purple-50/50 rounded-xl border border-purple-100 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Size</label>
                    <input
                      type="text"
                      placeholder="e.g. 32, M, 40"
                      value={clothingSize}
                      onChange={(e) => setClothingSize(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Colour</label>
                    <input
                      type="text"
                      placeholder="e.g. Navy Blue"
                      value={clothingColor}
                      onChange={(e) => setClothingColor(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Material / Fabric</label>
                    <input
                      type="text"
                      placeholder="e.g. 100% Cotton"
                      value={clothingMaterial}
                      onChange={(e) => setClothingMaterial(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Fit</label>
                    <input
                      type="text"
                      placeholder="e.g. Slim Fit"
                      value={clothingFit}
                      onChange={(e) => setClothingFit(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
              )}

              {shopType === 'Electronics Store' && (
                <div className="grid grid-cols-3 gap-3 p-3 bg-cyan-50/50 rounded-xl border border-cyan-100 text-xs">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Model Number</label>
                    <input
                      type="text"
                      placeholder="e.g. A2442-PRO"
                      value={elecModel}
                      onChange={(e) => setElecModel(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Warranty Period</label>
                    <input
                      type="text"
                      placeholder="e.g. 12 Months"
                      value={elecWarranty}
                      onChange={(e) => setElecWarranty(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-2 pt-4">
                    <input
                      type="checkbox"
                      id="serial-req"
                      checked={elecSerialReq}
                      onChange={(e) => setElecSerialReq(e.target.checked)}
                      className="rounded text-cyan-600"
                    />
                    <label htmlFor="serial-req" className="text-[11px] font-medium text-slate-700">Track Serial Numbers</label>
                  </div>
                </div>
              )}
            </div>

          </form>

        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-slate-50 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-slate-300 text-slate-700 font-medium text-xs hover:bg-slate-100 transition"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="add-product-form"
            disabled={loading}
            className="py-2.5 px-6 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700 shadow-md shadow-emerald-600/20 transition active:scale-95"
          >
            {loading ? 'Registering...' : 'Save Product Master'}
          </button>
        </div>

      </div>
    </div>
  );
}
