import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, Boxes, PlusCircle, FolderTree, QrCode,
  MapPin, Layers, DollarSign, Bell, BarChart3, Users, Settings,
  ChevronDown, ChevronRight, ArrowDownLeft, ArrowUpRight, ArrowRightLeft,
  RotateCcw, History, Sparkles, SlidersHorizontal, HardDriveDownload
} from 'lucide-react';

export default function Sidebar({ activeView, onNavigate }) {
  const { can, isOwner, unreadAlertsCount } = useAuth();
  const [inventoryOpen, setInventoryOpen] = useState(true);
  const [productsOpen, setProductsOpen] = useState(true);
  const [locationsOpen, setLocationsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const navItemClass = (viewId) => `
    flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer
    ${activeView === viewId 
      ? 'bg-emerald-600 text-white font-semibold shadow-xs shadow-emerald-600/30' 
      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'}
  `;

  const subItemClass = (viewId) => `
    flex items-center gap-2 pl-8 pr-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer
    ${activeView === viewId 
      ? 'text-emerald-700 bg-emerald-50/80 font-bold' 
      : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'}
  `;

  return (
    <aside className="w-64 bg-white border-r border-slate-200 h-screen sticky top-0 flex flex-col z-20 flex-shrink-0">
      
      {/* Brand Logo & Tagline (Step 1) */}
      <div className="p-5 border-b border-slate-100 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-500 text-white flex items-center justify-center font-black text-lg shadow-sm">
          S
        </div>
        <div>
          <div className="font-extrabold text-slate-900 text-base tracking-tight flex items-center gap-1.5">
            SMARTSTOCK <span className="text-emerald-600 font-black text-xs px-1.5 py-0.5 bg-emerald-50 rounded">AI</span>
          </div>
          <p className="text-[10px] text-slate-400 font-medium">Smart Inventory. Better Control.</p>
        </div>
      </div>

      {/* Navigation Links (Step 14) */}
      <nav className="flex-1 overflow-y-auto p-4 space-y-1.5 text-xs">
        
        {/* Dashboard */}
        <div 
          onClick={() => onNavigate('DASHBOARD')}
          className={navItemClass('DASHBOARD')}
        >
          <LayoutDashboard className="w-4 h-4 flex-shrink-0" />
          <span>Dashboard</span>
        </div>

        {/* INVENTORY GROUP */}
        <div>
          <button
            onClick={() => setInventoryOpen(!inventoryOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl font-medium transition"
          >
            <div className="flex items-center gap-3">
              <Boxes className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>Inventory</span>
            </div>
            {inventoryOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {inventoryOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              <div onClick={() => onNavigate('PRODUCTS')} className={subItemClass('PRODUCTS')}>
                <span>All Products</span>
              </div>
              {can('stock_in') && (
                <div onClick={() => onNavigate('STOCK_IN')} className={subItemClass('STOCK_IN')}>
                  <ArrowDownLeft className="w-3 h-3 text-emerald-600" />
                  <span>Stock In</span>
                </div>
              )}
              {can('stock_out') && (
                <div onClick={() => onNavigate('STOCK_OUT')} className={subItemClass('STOCK_OUT')}>
                  <ArrowUpRight className="w-3 h-3 text-rose-500" />
                  <span>Stock Out</span>
                </div>
              )}
              {can('stock_in') && (
                <div onClick={() => onNavigate('TRANSFER')} className={subItemClass('TRANSFER')}>
                  <ArrowRightLeft className="w-3 h-3 text-blue-500" />
                  <span>Stock Transfer</span>
                </div>
              )}
              <div onClick={() => onNavigate('RETURNS_ADJUST')} className={subItemClass('RETURNS_ADJUST')}>
                <RotateCcw className="w-3 h-3 text-amber-500" />
                <span>Returns & Adjustments</span>
              </div>
              <div onClick={() => onNavigate('HISTORY')} className={subItemClass('HISTORY')}>
                <History className="w-3 h-3 text-slate-400" />
                <span>Inventory History</span>
              </div>
            </div>
          )}
        </div>

        {/* PRODUCTS GROUP */}
        <div>
          <button
            onClick={() => setProductsOpen(!productsOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl font-medium transition"
          >
            <div className="flex items-center gap-3">
              <PlusCircle className="w-4 h-4 text-indigo-500 flex-shrink-0" />
              <span>Products</span>
            </div>
            {productsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {productsOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              {can('add_products') && (
                <div onClick={() => onNavigate('ADD_PRODUCT')} className={subItemClass('ADD_PRODUCT')}>
                  <span>+ Add Product</span>
                </div>
              )}
              <div onClick={() => onNavigate('CATEGORIES')} className={subItemClass('CATEGORIES')}>
                <FolderTree className="w-3 h-3 text-slate-400" />
                <span>Product Categories</span>
              </div>
              <div onClick={() => onNavigate('QR_MANAGEMENT')} className={subItemClass('QR_MANAGEMENT')}>
                <QrCode className="w-3 h-3 text-slate-400" />
                <span>Barcode / QR Labels</span>
              </div>
            </div>
          )}
        </div>

        {/* LOCATIONS GROUP */}
        <div>
          <button
            onClick={() => setLocationsOpen(!locationsOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl font-medium transition"
          >
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-blue-500 flex-shrink-0" />
              <span>Locations</span>
            </div>
            {locationsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {locationsOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              <div onClick={() => onNavigate('LOCATIONS')} className={subItemClass('LOCATIONS')}>
                <span>View All Locations</span>
              </div>
              <div onClick={() => onNavigate('AI_SHELF')} className={subItemClass('AI_SHELF')}>
                <Sparkles className="w-3 h-3 text-amber-500" />
                <span>AI Shelf Setup</span>
              </div>
            </div>
          )}
        </div>

        {/* BATCHES AND EXPIRY */}
        <div onClick={() => onNavigate('BATCHES')} className={navItemClass('BATCHES')}>
          <Layers className="w-4 h-4 flex-shrink-0 text-purple-500" />
          <span>Batches & Expiry</span>
        </div>

        {/* PRICING */}
        <div onClick={() => onNavigate('PRICING')} className={navItemClass('PRICING')}>
          <DollarSign className="w-4 h-4 flex-shrink-0 text-emerald-500" />
          <span>Pricing & Margins</span>
        </div>

        {/* ALERTS */}
        <div onClick={() => onNavigate('ALERTS')} className={`${navItemClass('ALERTS')} justify-between`}>
          <div className="flex items-center gap-3">
            <Bell className="w-4 h-4 flex-shrink-0 text-amber-500" />
            <span>Alerts</span>
          </div>
          {unreadAlertsCount > 0 && (
            <span className="px-1.5 py-0.5 bg-rose-500 text-white text-[10px] font-bold rounded-full">
              {unreadAlertsCount}
            </span>
          )}
        </div>

        {/* REPORTS & ANALYTICS */}
        {can('view_reports') && (
          <div onClick={() => onNavigate('REPORTS')} className={navItemClass('REPORTS')}>
            <BarChart3 className="w-4 h-4 flex-shrink-0 text-cyan-600" />
            <span>Reports & Analytics</span>
          </div>
        )}

        {/* STAFF MANAGEMENT */}
        {(isOwner || can('manage_staff')) && (
          <div onClick={() => onNavigate('STAFF')} className={navItemClass('STAFF')}>
            <Users className="w-4 h-4 flex-shrink-0 text-rose-500" />
            <span>Staff Management</span>
          </div>
        )}

        {/* SETTINGS */}
        <div>
          <button
            onClick={() => setSettingsOpen(!settingsOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl font-medium transition"
          >
            <div className="flex items-center gap-3">
              <Settings className="w-4 h-4 text-slate-500 flex-shrink-0" />
              <span>Settings</span>
            </div>
            {settingsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {settingsOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              <div onClick={() => onNavigate('SETTINGS')} className={subItemClass('SETTINGS')}>
                <SlidersHorizontal className="w-3 h-3 text-slate-400" />
                <span>Shop Details & Rules</span>
              </div>
              <div onClick={() => onNavigate('IMPORT_INVENTORY')} className={subItemClass('IMPORT_INVENTORY')}>
                <HardDriveDownload className="w-3 h-3 text-slate-400" />
                <span>Import Inventory (CSV)</span>
              </div>
            </div>
          )}
        </div>

      </nav>

      {/* Footer Info */}
      <div className="p-4 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-400 text-center">
        SmartStock v3.0 • Multi-Shop Platform
      </div>

    </aside>
  );
}
