import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  LayoutDashboard, Boxes, PlusCircle, FolderTree, QrCode,
  MapPin, Layers, DollarSign, Bell, BarChart3, Users, Settings,
  ChevronDown, ChevronRight, ArrowDownLeft, ArrowUpRight, ArrowRightLeft,
  RotateCcw, History, Sparkles, SlidersHorizontal, HardDriveDownload, Brain,
  ShoppingCart, ReceiptText, UserRound, Building, Truck, PackagePlus, FileSpreadsheet, ScanLine
} from 'lucide-react';

export default function Sidebar({ activeView, onNavigate }) {
  const { canModule, unreadAlertsCount, t, language } = useAuth();
  const [inventoryOpen, setInventoryOpen] = useState(true);
  const [productsOpen, setProductsOpen] = useState(true);
  const [locationsOpen, setLocationsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(true);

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
      
      {/* Brand Logo & Tagline */}
      <div className="p-5 border-b border-slate-100 flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-700 to-teal-500 text-white flex items-center justify-center font-black text-lg shadow-sm">
          S
        </div>
        <div>
          <div className="font-extrabold text-slate-900 text-base tracking-tight flex items-center gap-1.5">
            SMARTSTOCK <span className="text-emerald-600 font-black text-xs px-1.5 py-0.5 bg-emerald-50 rounded">AI</span>
          </div>
          <p className="text-[10px] text-slate-400 font-medium">{t('auth.tagline')}</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-4 space-y-1.5 text-xs">
        
        <div onClick={() => onNavigate('DASHBOARD')} className={navItemClass('DASHBOARD')}>
          <LayoutDashboard className="w-4 h-4 flex-shrink-0" />
          <span>{t('nav.dashboard')}</span>
        </div>

        {/* INVENTORY GROUP */}
        <div>
          <button
            onClick={() => setInventoryOpen(!inventoryOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl font-medium transition"
          >
            <div className="flex items-center gap-3">
              <Boxes className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              <span>{t('nav.inventory')}</span>
            </div>
            {inventoryOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {inventoryOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              {canModule('products', 'view') && (
                <div onClick={() => onNavigate('PRODUCTS')} className={subItemClass('PRODUCTS')}>
                  <span>{t('nav.allProducts')}</span>
                </div>
              )}
              {canModule('inventory', 'add') && (
                <div onClick={() => onNavigate('STOCK_IN')} className={subItemClass('STOCK_IN')}>
                  <ArrowDownLeft className="w-3 h-3 text-emerald-600" />
                  <span>{t('nav.stockIn')}</span>
                </div>
              )}
              {canModule('inventory', 'edit') && (
                <div onClick={() => onNavigate('STOCK_OUT')} className={subItemClass('STOCK_OUT')}>
                  <ArrowUpRight className="w-3 h-3 text-rose-500" />
                  <span>{t('nav.stockOut')}</span>
                </div>
              )}
              {canModule('inventory', 'edit') && (
                <div onClick={() => onNavigate('TRANSFER')} className={subItemClass('TRANSFER')}>
                  <ArrowRightLeft className="w-3 h-3 text-blue-500" />
                  <span>{t('nav.stockTransfer')}</span>
                </div>
              )}
              {canModule('inventory', 'edit') && (
                <div onClick={() => onNavigate('RETURNS_ADJUST')} className={subItemClass('RETURNS_ADJUST')}>
                  <RotateCcw className="w-3 h-3 text-amber-500" />
                  <span>{t('nav.returns')}</span>
                </div>
              )}
              {canModule('inventory', 'view') && (
                <div onClick={() => onNavigate('HISTORY')} className={subItemClass('HISTORY')}>
                  <History className="w-3 h-3 text-slate-400" />
                  <span>{t('nav.history')}</span>
                </div>
              )}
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
              <span>{t('nav.products')}</span>
            </div>
            {productsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {productsOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              {canModule('products', 'add') && (
                <div onClick={() => onNavigate('ADD_PRODUCT')} className={subItemClass('ADD_PRODUCT')}>
                  <span>{t('nav.addProduct')}</span>
                </div>
              )}
              {canModule('products', 'view') && (
                <div onClick={() => onNavigate('CATEGORIES')} className={subItemClass('CATEGORIES')}>
                  <FolderTree className="w-3 h-3 text-slate-400" />
                  <span>{t('nav.categories')}</span>
                </div>
              )}
              {canModule('products', 'view') && (
                <div onClick={() => onNavigate('QR_MANAGEMENT')} className={subItemClass('QR_MANAGEMENT')}>
                  <QrCode className="w-3 h-3 text-slate-400" />
                  <span>{t('nav.qrLabels')}</span>
                </div>
              )}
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
              <span>{t('nav.locations')}</span>
            </div>
            {locationsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {locationsOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              {canModule('locations', 'view') && (
                <div onClick={() => onNavigate('LOCATIONS')} className={subItemClass('LOCATIONS')}>
                  <span>{t('nav.viewLocations')}</span>
                </div>
              )}
              {canModule('locations', 'add') && (
                <div onClick={() => onNavigate('AI_SHELF')} className={subItemClass('AI_SHELF')}>
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>{t('nav.aiShelf')}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {canModule('batches', 'view') && (
          <div onClick={() => onNavigate('BATCHES')} className={navItemClass('BATCHES')}>
            <Layers className="w-4 h-4 flex-shrink-0 text-purple-500" />
            <span>{t('nav.batches')}</span>
          </div>
        )}

        {canModule('products', 'view') && (
          <div onClick={() => onNavigate('PRICING')} className={navItemClass('PRICING')}>
            <DollarSign className="w-4 h-4 flex-shrink-0 text-emerald-500" />
            <span>{t('nav.pricing')}</span>
          </div>
        )}

        {/* BILLING / POS GROUP */}
        {(canModule('billing', 'view') || canModule('customers', 'view') || canModule('inventory', 'view') || canModule('products', 'view')) && (
          <div>
            <button
              onClick={() => setBillingOpen(!billingOpen)}
              className="w-full flex items-center justify-between px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl font-medium transition"
            >
              <div className="flex items-center gap-3">
                <ShoppingCart className="w-4 h-4 text-teal-600 flex-shrink-0" />
                <span>{t('nav.billing')}</span>
              </div>
              {billingOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>

            {billingOpen && (
              <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
                {canModule('billing', 'add') && (
                  <div onClick={() => onNavigate('POS')} className={subItemClass('POS')}>
                    <span>{t('nav.pos')}</span>
                  </div>
                )}
                {canModule('billing', 'edit') && (
                  <div onClick={() => onNavigate('SELF_SCAN')} className={subItemClass('SELF_SCAN')}>
                    <ScanLine className="w-3 h-3 text-emerald-500" />
                    <span>{t('nav.selfScan')}</span>
                  </div>
                )}
                {canModule('billing', 'view') && (
                  <div onClick={() => onNavigate('BILLING_HISTORY')} className={subItemClass('BILLING_HISTORY')}>
                    <ReceiptText className="w-3 h-3 text-slate-400" />
                    <span>{t('nav.billingHistory')}</span>
                  </div>
                )}
                {canModule('customers', 'view') && (
                  <div onClick={() => onNavigate('CUSTOMERS')} className={subItemClass('CUSTOMERS')}>
                    <UserRound className="w-3 h-3 text-slate-400" />
                    <span>{t('nav.customers')}</span>
                  </div>
                )}
                {canModule('products', 'view') && (
                  <div onClick={() => onNavigate('SUPPLIERS')} className={subItemClass('SUPPLIERS')}>
                    <Truck className="w-3 h-3 text-slate-400" />
                    <span>{t('nav.suppliers')}</span>
                  </div>
                )}
                {canModule('inventory', 'view') && (
                  <div onClick={() => onNavigate('PURCHASES')} className={subItemClass('PURCHASES')}>
                    <PackagePlus className="w-3 h-3 text-slate-400" />
                    <span>{t('nav.purchases')}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {canModule('expiry', 'view') && (
          <div onClick={() => onNavigate('ALERTS')} className={`${navItemClass('ALERTS')} justify-between`}>
            <div className="flex items-center gap-3">
              <Bell className="w-4 h-4 flex-shrink-0 text-amber-500" />
              <span>{t('nav.alerts')}</span>
            </div>
            {unreadAlertsCount > 0 && (
              <span className="px-1.5 py-0.5 bg-rose-500 text-white text-[10px] font-bold rounded-full">
                {unreadAlertsCount}
              </span>
            )}
          </div>
        )}

        {canModule('reports', 'view') && (
          <div onClick={() => onNavigate('REPORTS')} className={navItemClass('REPORTS')}>
            <BarChart3 className="w-4 h-4 flex-shrink-0 text-cyan-600" />
            <span>{t('nav.reports')}</span>
          </div>
        )}

        {canModule('reports', 'view') && (
          <div onClick={() => onNavigate('GST_REPORTS')} className={navItemClass('GST_REPORTS')}>
            <FileSpreadsheet className="w-4 h-4 flex-shrink-0 text-teal-700" />
            <span>{t('nav.gstReports')}</span>
          </div>
        )}

        {(canModule('ai', 'view') || canModule('reports', 'view')) && (
          <div onClick={() => onNavigate('AI_ANALYTICS')} className={navItemClass('AI_ANALYTICS')}>
            <Brain className="w-4 h-4 flex-shrink-0 text-violet-600" />
            <span>{t('nav.aiAnalytics')}</span>
          </div>
        )}

        {canModule('staff', 'view') && (
          <div onClick={() => onNavigate('STAFF')} className={navItemClass('STAFF')}>
            <Users className="w-4 h-4 flex-shrink-0 text-rose-500" />
            <span>{t('nav.staff')}</span>
          </div>
        )}

        <div>
          <button
            onClick={() => setSettingsOpen(!settingsOpen)}
            className="w-full flex items-center justify-between px-3 py-2 text-slate-600 hover:text-slate-900 hover:bg-slate-50 rounded-xl font-medium transition"
          >
            <div className="flex items-center gap-3">
              <Settings className="w-4 h-4 text-slate-500 flex-shrink-0" />
              <span>{t('nav.settings')}</span>
            </div>
            {settingsOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </button>

          {settingsOpen && (
            <div className="mt-1 space-y-0.5 animate-in fade-in duration-150">
              {canModule('settings', 'view') && (
                <div onClick={() => onNavigate('SETTINGS')} className={subItemClass('SETTINGS')}>
                  <SlidersHorizontal className="w-3 h-3 text-slate-400" />
                  <span>{t('nav.shopDetails')}</span>
                </div>
              )}
              {canModule('settings', 'view') && (
                <div onClick={() => onNavigate('BRANCHES')} className={subItemClass('BRANCHES')}>
                  <Building className="w-3 h-3 text-slate-400" />
                  <span>{t('nav.branches')}</span>
                </div>
              )}
              {canModule('products', 'add') && (
                <div onClick={() => onNavigate('IMPORT_INVENTORY')} className={subItemClass('IMPORT_INVENTORY')}>
                  <HardDriveDownload className="w-3 h-3 text-slate-400" />
                  <span>{t('nav.import')}</span>
                </div>
              )}
            </div>
          )}
        </div>

      </nav>

      <div className="p-4 border-t border-slate-100 bg-slate-50/50 text-[11px] text-slate-400 text-center">
        SmartStock v3.0 · {(language || 'en').toUpperCase()}
      </div>

    </aside>
  );
}
