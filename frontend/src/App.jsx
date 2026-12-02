import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import ScannerModal from './components/ScannerModal';

// Views
import WelcomeView from './views/WelcomeView';
import ShopSetupWizard from './views/ShopSetupWizard';
import DashboardView from './views/DashboardView';
import ProductsView from './views/ProductsView';
import AddProductModal from './views/AddProductModal';
import StockInView from './views/StockInView';
import StockOutView from './views/StockOutView';
import TransferView from './views/TransferView';
import ReturnsAdjustView from './views/ReturnsAdjustView';
import InventoryHistoryView from './views/InventoryHistoryView';
import LocationsView from './views/LocationsView';
import AIShelfView from './views/AIShelfView';
import CategoriesView from './views/CategoriesView';
import BatchesView from './views/BatchesView';
import PricingView from './views/PricingView';
import AlertsView from './views/AlertsView';
import ReportsView from './views/ReportsView';
import AIAnalyticsView from './views/AIAnalyticsView';
import StaffView from './views/StaffView';
import SettingsView from './views/SettingsView';
import ImportInventoryView from './views/ImportInventoryView';
import QRManagementView from './views/QRManagementView';
import BillingView from './views/BillingView';
import BillingHistoryView from './views/BillingHistoryView';
import SelfScanVerificationView from './views/SelfScanVerificationView';
import CustomersView from './views/CustomersView';
import BranchesView from './views/BranchesView';
import SuppliersView from './views/SuppliersView';
import PurchasesView from './views/PurchasesView';
import GSTReportsView from './views/GSTReportsView';

const VIEW_PERMISSIONS = {
  DASHBOARD: ['dashboard', 'view'],
  PRODUCTS: ['products', 'view'],
  STOCK_IN: ['inventory', 'add'],
  STOCK_OUT: ['inventory', 'edit'],
  TRANSFER: ['inventory', 'edit'],
  RETURNS_ADJUST: ['inventory', 'edit'],
  HISTORY: ['inventory', 'view'],
  LOCATIONS: ['locations', 'view'],
  AI_SHELF: ['locations', 'add'],
  CATEGORIES: ['products', 'view'],
  BATCHES: ['batches', 'view'],
  PRICING: ['products', 'view'],
  ALERTS: ['expiry', 'view'],
  REPORTS: ['reports', 'view'],
  AI_ANALYTICS: ['ai', 'view'],
  STAFF: ['staff', 'view'],
  SETTINGS: ['settings', 'view'],
  IMPORT_INVENTORY: ['products', 'add'],
  QR_MANAGEMENT: ['products', 'view'],
  POS: ['billing', 'add'],
  BILLING_HISTORY: ['billing', 'view'],
  SELF_SCAN: ['billing', 'edit'],
  CUSTOMERS: ['customers', 'view'],
  BRANCHES: ['settings', 'view'],
  SUPPLIERS: ['products', 'view'],
  PURCHASES: ['inventory', 'view'],
  GST_REPORTS: ['reports', 'view']
};

function AppContent() {
  const { user, token, loading, currentShop, canModule } = useAuth();
  const [activeView, setActiveView] = useState('DASHBOARD');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [selectedProductForAction, setSelectedProductForAction] = useState(null);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-900 flex items-center justify-center text-white">
        <div className="text-center space-y-3">
          <div className="w-10 h-10 border-3 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold tracking-wider uppercase text-emerald-400">Loading SmartStock AI...</p>
        </div>
      </div>
    );
  }

  // 1. Not Authenticated -> Show Welcome & Auth (Step 1 & 2)
  if (!token || !user) {
    return <WelcomeView onLoginSuccess={() => setActiveView('DASHBOARD')} />;
  }

  // 2. Authenticated, but no shop exists or user clicked 'CREATE_SHOP' -> Show Shop Setup Wizard (Step 3 & 4)
  if (!currentShop || activeView === 'CREATE_SHOP') {
    return (
      <ShopSetupWizard
        onSetupComplete={() => setActiveView('DASHBOARD')}
        onNavigateToImport={() => setActiveView('IMPORT_INVENTORY')}
      />
    );
  }

  const canAccessView = (viewName) => {
    const required = VIEW_PERMISSIONS[viewName];
    if (!required) return true;
    return canModule(required[0], required[1]);
  };
  const view = canAccessView(activeView) ? activeView : 'DASHBOARD';

  // Handlers for Scanner Action triggers
  const handleScannerAction = (action, item) => {
    setSelectedProductForAction(item);
    if (action === 'STOCK_IN') {
      setActiveView('STOCK_IN');
    } else if (action === 'STOCK_OUT') {
      setActiveView('STOCK_OUT');
    } else if (action === 'TRANSFER') {
      setActiveView('TRANSFER');
    } else if (action === 'VIEW_LOCATION') {
      setActiveView('LOCATIONS');
    }
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans">
      
      {/* Step 14: Left Navigation Sidebar */}
      <Sidebar 
        activeView={view} 
        onNavigate={(nextView) => {
          if (nextView === 'ADD_PRODUCT') {
            setIsAddProductModalOpen(true);
          } else if (canAccessView(nextView)) {
            setActiveView(nextView);
          }
        }} 
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        
        {/* Top Header */}
        <Header 
          activeView={view}
          onNavigate={(nextView) => {
            if (canAccessView(nextView)) setActiveView(nextView);
          }}
          onOpenScanner={() => setIsScannerOpen(true)}
        />

        {/* Scrollable View Container */}
        <main className="flex-1 overflow-y-auto">
          {view === 'DASHBOARD' && (
            <DashboardView 
              onNavigate={(view) => setActiveView(view)}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {view === 'PRODUCTS' && (
            <ProductsView 
              onNavigate={(view) => setActiveView(view)}
              onTriggerStockIn={(prod) => {
                setSelectedProductForAction(prod);
                setActiveView('STOCK_IN');
              }}
              onTriggerStockOut={(prod) => {
                setSelectedProductForAction(prod);
                setActiveView('STOCK_OUT');
              }}
            />
          )}

          {view === 'STOCK_IN' && (
            <StockInView 
              preselectedProduct={selectedProductForAction}
              onComplete={() => setActiveView('PRODUCTS')}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {view === 'STOCK_OUT' && (
            <StockOutView 
              preselectedProduct={selectedProductForAction}
              onComplete={() => setActiveView('PRODUCTS')}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {view === 'TRANSFER' && (
            <TransferView 
              preselectedProduct={selectedProductForAction}
              onComplete={() => setActiveView('LOCATIONS')}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {view === 'RETURNS_ADJUST' && (
            <ReturnsAdjustView 
              onComplete={() => setActiveView('HISTORY')}
            />
          )}

          {view === 'HISTORY' && (
            <InventoryHistoryView />
          )}

          {view === 'LOCATIONS' && (
            <LocationsView 
              onNavigateToAiShelf={() => setActiveView('AI_SHELF')}
            />
          )}

          {view === 'AI_SHELF' && (
            <AIShelfView 
              onSetupComplete={() => setActiveView('LOCATIONS')}
            />
          )}

          {view === 'CATEGORIES' && (
            <CategoriesView />
          )}

          {view === 'BATCHES' && (
            <BatchesView />
          )}

          {view === 'PRICING' && (
            <PricingView />
          )}

          {view === 'ALERTS' && (
            <AlertsView 
              onTriggerStockIn={(p) => {
                setSelectedProductForAction(p);
                setActiveView('STOCK_IN');
              }}
              onTriggerDisposal={() => {
                setActiveView('RETURNS_ADJUST');
              }}
            />
          )}

          {view === 'REPORTS' && (
            <ReportsView />
          )}

          {view === 'AI_ANALYTICS' && (
            <AIAnalyticsView />
          )}

          {view === 'STAFF' && (
            <StaffView />
          )}

          {view === 'SETTINGS' && (
            <SettingsView />
          )}

          {view === 'IMPORT_INVENTORY' && (
            <ImportInventoryView 
              onImportComplete={() => setActiveView('PRODUCTS')}
            />
          )}

          {view === 'QR_MANAGEMENT' && (
            <QRManagementView />
          )}

          {view === 'POS' && (
            <BillingView />
          )}

          {view === 'BILLING_HISTORY' && (
            <BillingHistoryView />
          )}

          {view === 'SELF_SCAN' && (
            <SelfScanVerificationView />
          )}

          {view === 'CUSTOMERS' && (
            <CustomersView />
          )}

          {view === 'BRANCHES' && (
            <BranchesView />
          )}

          {view === 'SUPPLIERS' && (
            <SuppliersView />
          )}

          {view === 'PURCHASES' && (
            <PurchasesView />
          )}

          {view === 'GST_REPORTS' && (
            <GSTReportsView />
          )}
        </main>

      </div>

      {/* Global Live Camera / Barcode Scanner Modal (Step 8) */}
      {isScannerOpen && (
        <ScannerModal
          isOpen={isScannerOpen}
          onClose={() => setIsScannerOpen(false)}
          onActionSelect={handleScannerAction}
        />
      )}

      {/* Add Product Modal (Step 7) */}
      {isAddProductModalOpen && (
        <AddProductModal
          isOpen={isAddProductModalOpen}
          onClose={() => setIsAddProductModalOpen(false)}
          onProductCreated={() => setActiveView('PRODUCTS')}
        />
      )}

    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
