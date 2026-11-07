import React, { useState } from 'react';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
  Store, Building2, Sparkles, FileSpreadsheet, PlusCircle,
  ArrowRight, CheckCircle2, ChevronRight, AlertCircle, ShoppingCart
} from 'lucide-react';

export default function ShopSetupWizard({ onSetupComplete, onNavigateToImport }) {
  const { user, refreshShops } = useAuth();
  
  // Step in Wizard: 1 = Create Shop (Step 3), 2 = Choose Inventory Setup Method (Step 4)
  const [wizardStep, setWizardStep] = useState(1);
  const [createdShop, setCreatedShop] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // Step 3 Form State
  const [shopName, setShopName] = useState('Sri Murugan Stores');
  const [shopType, setShopType] = useState('Grocery Store');
  const [customType, setCustomType] = useState('');
  const [ownerName, setOwnerName] = useState(user?.fullName || 'Harish V');
  const [shopAddress, setShopAddress] = useState('124 Bazaar Main Road, T. Nagar, Chennai');
  const [branchesCount, setBranchesCount] = useState(1);
  const [currency, setCurrency] = useState('INR (₹)');

  const shopTypes = [
    'Grocery Store',
    'Medical / Pharmacy',
    'Clothing Store',
    'Electronics Store',
    'Cosmetics Store',
    'Hardware Store',
    'General Department Store',
    'Other'
  ];

  const currencies = [
    'INR (₹)',
    'USD ($)',
    'EUR (€)',
    'GBP (£)',
    'AED (د.إ)',
    'SGD ($)'
  ];

  // Submit Step 3: Create Shop
  const handleCreateShop = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const data = await apiRequest('/shops', 'POST', {
        name: shopName,
        type: shopType,
        customType: shopType === 'Other' ? customType : null,
        ownerName,
        address: shopAddress,
        branchesCount: Number(branchesCount) || 1,
        currency
      });

      setCreatedShop(data.shop);
      localStorage.setItem('smartstock_shop_id', data.shop.id);
      await refreshShops();
      setWizardStep(2); // Advance to Step 4
    } catch (err) {
      setError(err.message || 'Failed to create shop');
    } finally {
      setLoading(false);
    }
  };

  // Submit Step 4: Choose Inventory Setup Method
  const handleSelectSetupMethod = async (method) => {
    setLoading(true);
    setError(null);

    try {
      if (method === 'IMPORT') {
        // Switch view to Import Inventory View
        onNavigateToImport && onNavigateToImport(createdShop);
        return;
      }

      await apiRequest(`/shops/${createdShop.id}/setup-method`, 'POST', { method });
      await refreshShops();
      onSetupComplete && onSetupComplete();
    } catch (err) {
      setError(err.message || 'Failed to apply setup method');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-6">
      <div className="max-w-3xl mx-auto w-full">
        
        {/* Step indicator breadcrumbs */}
        <div className="mb-8 text-center">
          <div className="inline-flex items-center gap-2 p-1 bg-white border border-slate-200 rounded-full shadow-xs text-xs font-medium text-slate-600 mb-4">
            <span className={`px-3 py-1 rounded-full ${wizardStep === 1 ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400'}`}>
              Step 1: Create Your Shop
            </span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
            <span className={`px-3 py-1 rounded-full ${wizardStep === 2 ? 'bg-emerald-600 text-white font-bold' : 'text-slate-400'}`}>
              Step 2: Inventory Setup Method
            </span>
          </div>
          <h1 className="text-3xl font-black text-slate-900 tracking-tight">
            {wizardStep === 1 ? 'Setup Your Business' : 'Choose Inventory Setup Method'}
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-lg mx-auto">
            {wizardStep === 1 
              ? 'Enter your shop details. The chosen shop type configures custom fields for your products.' 
              : `Configure inventory records for ${createdShop?.name || 'your new shop'}.`}
          </p>
        </div>

        {error && (
          <div className="p-4 mb-6 bg-rose-50 border border-rose-200 rounded-2xl text-xs text-rose-700 flex items-center gap-2 max-w-xl mx-auto">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 3: CREATE YOUR SHOP */}
        {wizardStep === 1 && (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 shadow-sm">
            <form onSubmit={handleCreateShop} className="space-y-5">
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Shop Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g. Sri Murugan Stores"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Shop Type *
                  </label>
                  <select
                    value={shopType}
                    onChange={(e) => setShopType(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium"
                  >
                    {shopTypes.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
              </div>

              {shopType === 'Other' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Specify Custom Business Type *
                  </label>
                  <input
                    type="text"
                    required
                    value={customType}
                    onChange={(e) => setCustomType(e.target.value)}
                    placeholder="e.g. Pet Supplies, Book Store, Bakery"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Owner Name
                  </label>
                  <input
                    type="text"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="Shop owner's name"
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                    Currency *
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {currencies.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Shop Physical Address
                </label>
                <textarea
                  rows={2}
                  value={shopAddress}
                  onChange={(e) => setShopAddress(e.target.value)}
                  placeholder="Street, Landmark, City, Pincode"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="w-full md:w-1/2">
                <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">
                  Number of Branches
                </label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={branchesCount}
                  onChange={(e) => setBranchesCount(e.target.value)}
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-end">
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm rounded-xl transition flex items-center gap-2 shadow-md shadow-emerald-600/20 active:scale-95"
                >
                  <span>{loading ? 'Creating Shop...' : 'Continue to Inventory Setup'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

            </form>
          </div>
        )}

        {/* STEP 4: CHOOSE AN INVENTORY SETUP METHOD */}
        {wizardStep === 2 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            
            {/* Option A: Start from Scratch */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col justify-between hover:border-slate-300 hover:shadow-md transition">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-700 flex items-center justify-center mb-4">
                  <PlusCircle className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-900 text-lg mb-1">Option A: Start from Scratch</h3>
                <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                  Start with a completely blank catalog and build your inventory manually.
                </p>
                <ul className="text-xs text-slate-600 space-y-2 mb-6">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Add products manually</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Create custom categories</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Map your storage locations</span>
                  </li>
                </ul>
              </div>

              <button
                onClick={() => handleSelectSetupMethod('SCRATCH')}
                disabled={loading}
                className="w-full py-2.5 px-4 bg-slate-800 hover:bg-slate-900 text-white font-semibold text-xs rounded-xl transition"
              >
                Select Option A
              </button>
            </div>

            {/* Option B: Import Existing Inventory */}
            <div className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col justify-between hover:border-blue-400 hover:shadow-md transition">
              <div>
                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-900 text-lg mb-1">Option B: Import CSV / Excel</h3>
                <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                  Upload an existing spreadsheet with column mapping and instant error validation.
                </p>
                <ul className="text-xs text-slate-600 space-y-2 mb-6">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Upload Excel or CSV file</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Interactive column mapping</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" />
                    <span>Preview & correct errors in-place</span>
                  </li>
                </ul>
              </div>

              <button
                onClick={() => handleSelectSetupMethod('IMPORT')}
                disabled={loading}
                className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl transition shadow-md shadow-blue-600/20"
              >
                Launch CSV Importer
              </button>
            </div>

            {/* Option C: Use Sample Inventory (Recommended) */}
            <div className="bg-gradient-to-b from-emerald-50/70 to-white rounded-3xl border-2 border-emerald-500 p-6 flex flex-col justify-between shadow-lg shadow-emerald-500/10 relative">
              <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 bg-emerald-600 text-white text-[10px] font-bold uppercase tracking-wider rounded-full shadow-xs">
                Recommended
              </div>

              <div>
                <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center mb-4 shadow-md shadow-emerald-600/30">
                  <Sparkles className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-900 text-lg mb-1">Option C: Use Sample Inventory</h3>
                <p className="text-xs text-slate-600 mb-4 leading-relaxed">
                  Explore with pre-configured products, physical racks, batches, and expiries tailored for {createdShop?.type || 'your shop'}.
                </p>
                <ul className="text-xs text-slate-600 space-y-2 mb-6">
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Pre-loaded realistic products</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Racks, Shelves & Pallet Layout</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Active, near-expiry & expired batches</span>
                  </li>
                </ul>
              </div>

              <button
                onClick={() => handleSelectSetupMethod('SAMPLE')}
                disabled={loading}
                className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition shadow-md shadow-emerald-600/30 active:scale-95"
              >
                {loading ? 'Populating Sample Catalog...' : 'Load Sample Catalog'}
              </button>
            </div>

          </div>
        )}

      </div>
    </div>
  );
}
