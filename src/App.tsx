/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Navbar } from './components/layout/Navbar';
import { Sidebar, ERPTab } from './components/layout/Sidebar';
import { SonarLoadingScreen, SonarPoweredBadge } from './components/common/SonarBrand';
import { DashboardView } from './components/erp/DashboardView';
import { POSBillingView } from './components/erp/POSBillingView';
import { SalesHistoryView } from './components/erp/SalesHistoryView';
import { ProductMasterView } from './components/erp/ProductMasterView';
import { CategoriesView } from './components/erp/CategoriesView';
import { InventoryView } from './components/erp/InventoryView';
import { ExchangeView } from './components/erp/ExchangeView';
import { KarigarView } from './components/erp/KarigarView';
import { RepairsView } from './components/erp/RepairsView';
import { CustomersView } from './components/erp/CustomersView';
import { SuppliersView } from './components/erp/SuppliersView';
import { MetalRatesView } from './components/erp/MetalRatesView';
import { AccountingView } from './components/erp/AccountingView';
import { ReportsView } from './components/erp/ReportsView';
import { AICopilotView } from './components/erp/AICopilotView';
import { BranchSettingsView } from './components/erp/BranchSettingsView';
import { StorefrontHome } from './components/storefront/StorefrontHome';
import { PlatformAdminView } from './components/admin/PlatformAdminView';
import { LoginModal } from './components/auth/LoginModal';
import { ShopOnboardingModal } from './components/onboarding/ShopOnboardingModal';

const MainLayout: React.FC = () => {
  const { activeMode, authLoading, canAccessReports, canProcessSales, canManageStock } = useAuth();
  const [activeTab, setActiveTab] = useState<ERPTab>('home');
  const [refreshKey, setRefreshKey] = useState(0);

  const handleRefresh = () => {
    setRefreshKey((prev) => prev + 1);
  };

  if (authLoading) {
    return <SonarLoadingScreen />;
  }

  if (activeMode === 'admin') {
    return (
      <div className="min-h-screen bg-[#050506] flex flex-col text-[#FAF7F0]">
        <Navbar onRefreshData={handleRefresh} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          <PlatformAdminView />
        </main>
        <footer className="border-t border-[#1E1E24] bg-[#0B0B0D] py-3 px-6 text-center no-print">
          <SonarPoweredBadge tone="dark" />
        </footer>
        <LoginModal />
        <ShopOnboardingModal />
      </div>
    );
  }

  if (activeMode === 'storefront') {
    return (
      <div className="min-h-screen bg-[#F7F5F0] flex flex-col">
        <Navbar onRefreshData={handleRefresh} />
        <main className="flex-1">
          <StorefrontHome />
        </main>
        <LoginModal />
        <ShopOnboardingModal />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F5F0] flex flex-col">
      <Navbar onRefreshData={handleRefresh} />
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        <Sidebar activeTab={activeTab} onTabChange={setActiveTab} />
        <main key={refreshKey} className="flex-1 p-4 sm:p-6 lg:p-8 overflow-y-auto max-w-7xl mx-auto w-full">
          {activeTab === 'home' && <DashboardView onNavigateTab={setActiveTab} />}
          {activeTab === 'products' && <ProductMasterView />}
          {activeTab === 'categories' && <CategoriesView />}
          {activeTab === 'stock' && (canManageStock ? <InventoryView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'sales' && (canProcessSales ? <POSBillingView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'sales_history' && (canProcessSales || canAccessReports ? <SalesHistoryView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'exchange' && (canProcessSales ? <ExchangeView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'karigar' && <KarigarView />}
          {activeTab === 'repairs' && (canProcessSales ? <RepairsView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'people' && <CustomersView />}
          {activeTab === 'suppliers' && (canAccessReports ? <SuppliersView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'money' && (canAccessReports ? <AccountingView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'ca_tax' && (canAccessReports ? <AccountingView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'rates' && <MetalRatesView />}
          {activeTab === 'reports' && (canAccessReports ? <ReportsView /> : <DashboardView onNavigateTab={setActiveTab} />)}
          {activeTab === 'ai_helper' && <AICopilotView />}
          {activeTab === 'settings' && <BranchSettingsView />}
          {activeTab === 'more' && <BranchSettingsView />}
        </main>
      </div>
      <LoginModal />
      <ShopOnboardingModal />
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <MainLayout />
    </AuthProvider>
  );
}
