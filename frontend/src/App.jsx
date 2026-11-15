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
import CustomersView from './views/CustomersView';
import BranchesView from './views/BranchesView';
import SuppliersView from './views/SuppliersView';
import PurchasesView from './views/PurchasesView';
import GSTReportsView from './views/GSTReportsView';

function AppContent() {
  const { user, token, loading, currentShop, allShops } = useAuth();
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
        activeView={activeView} 
        onNavigate={(view) => {
          if (view === 'ADD_PRODUCT') {
            setIsAddProductModalOpen(true);
          } else {
            setActiveView(view);
          }
        }} 
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col h-screen overflow-hidden">
        
        {/* Top Header */}
        <Header 
          activeView={activeView}
          onNavigate={(view) => setActiveView(view)}
          onOpenScanner={() => setIsScannerOpen(true)}
        />

        {/* Scrollable View Container */}
        <main className="flex-1 overflow-y-auto">
          {activeView === 'DASHBOARD' && (
            <DashboardView 
              onNavigate={(view) => setActiveView(view)}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {activeView === 'PRODUCTS' && (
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

          {activeView === 'STOCK_IN' && (
            <StockInView 
              preselectedProduct={selectedProductForAction}
              onComplete={() => setActiveView('PRODUCTS')}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {activeView === 'STOCK_OUT' && (
            <StockOutView 
              preselectedProduct={selectedProductForAction}
              onComplete={() => setActiveView('PRODUCTS')}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {activeView === 'TRANSFER' && (
            <TransferView 
              preselectedProduct={selectedProductForAction}
              onComplete={() => setActiveView('LOCATIONS')}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {activeView === 'RETURNS_ADJUST' && (
            <ReturnsAdjustView 
              onComplete={() => setActiveView('HISTORY')}
            />
          )}

          {activeView === 'HISTORY' && (
            <InventoryHistoryView />
          )}

          {activeView === 'LOCATIONS' && (
            <LocationsView 
              onNavigateToAiShelf={() => setActiveView('AI_SHELF')}
            />
          )}

          {activeView === 'AI_SHELF' && (
            <AIShelfView 
              onSetupComplete={() => setActiveView('LOCATIONS')}
            />
          )}

          {activeView === 'CATEGORIES' && (
            <CategoriesView />
          )}

          {activeView === 'BATCHES' && (
            <BatchesView />
          )}

          {activeView === 'PRICING' && (
            <PricingView />
          )}

          {activeView === 'ALERTS' && (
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

          {activeView === 'REPORTS' && (
            <ReportsView />
          )}

          {activeView === 'AI_ANALYTICS' && (
            <AIAnalyticsView />
          )}

          {activeView === 'STAFF' && (
            <StaffView />
          )}

          {activeView === 'SETTINGS' && (
            <SettingsView />
          )}

          {activeView === 'IMPORT_INVENTORY' && (
            <ImportInventoryView 
              onImportComplete={() => setActiveView('PRODUCTS')}
            />
          )}

          {activeView === 'QR_MANAGEMENT' && (
            <QRManagementView />
          )}

          {activeView === 'POS' && (
            <BillingView />
          )}

          {activeView === 'BILLING_HISTORY' && (
            <BillingHistoryView />
          )}

          {activeView === 'CUSTOMERS' && (
            <CustomersView />
          )}

          {activeView === 'BRANCHES' && (
            <BranchesView />
          )}

          {activeView === 'SUPPLIERS' && (
            <SuppliersView />
          )}

          {activeView === 'PURCHASES' && (
            <PurchasesView />
          )}

          {activeView === 'GST_REPORTS' && (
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
