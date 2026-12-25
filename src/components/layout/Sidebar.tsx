import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { SONAR_BRAND, SonarLogo } from '../common/SonarBrand';
import {
  Home,
  Gem,
  Package,
  Receipt,
  Users,
  Banknote,
  Bot,
  MoreHorizontal,
  Sparkles,
  Layers,
  Repeat,
  Hammer,
  Wrench,
  BarChart3,
  Scale,
  Settings,
  Truck,
  ShieldAlert,
} from 'lucide-react';

export type ERPTab =
  | 'home'
  | 'products'
  | 'stock'
  | 'sales'
  | 'sales_history'
  | 'people'
  | 'money'
  | 'ai_helper'
  | 'more'
  | 'categories'
  | 'karigar'
  | 'exchange'
  | 'repairs'
  | 'reports'
  | 'ca_tax'
  | 'rates'
  | 'settings'
  | 'suppliers';

interface SidebarProps {
  activeTab: ERPTab;
  onTabChange: (tab: ERPTab) => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, onTabChange }) => {
  const {
    currentUser,
    currentShop,
    canAccessReports,
    canProcessSales,
    canManageStock,
    canEditSettings,
    isPlatformAdmin,
    setActiveMode,
  } = useAuth();
  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const roleLabels: Record<string, string> = {
    owner: 'Shop Owner',
    manager: 'Manager',
    salesperson: 'Sales Person',
    ca: 'CA / Accountant',
    platform_admin: 'Platform Admin',
    customer: 'Customer',
  };

  const isCa = currentUser.role === 'ca';
  const isOwnerOrManager = currentUser.role === 'owner' || currentUser.role === 'manager' || isPlatformAdmin;

  const NAV_ITEMS: Array<{
    id: ERPTab;
    label: string;
    icon: React.ElementType;
    visible: boolean;
  }> = [
    { id: 'home', label: 'Home', icon: Home, visible: true },
    { id: 'products', label: 'Products', icon: Gem, visible: !isCa },
    { id: 'stock', label: 'Stock', icon: Package, visible: canManageStock },
    { id: 'sales', label: 'Sales (POS)', icon: Receipt, visible: canProcessSales },
    { id: 'sales_history', label: 'Invoices & Returns', icon: Receipt, visible: canProcessSales || isCa },
    { id: 'people', label: 'Customers', icon: Users, visible: !isCa },
    { id: 'money', label: 'CA / Money', icon: Banknote, visible: canAccessReports },
    { id: 'ai_helper', label: 'AI Intelligence', icon: Bot, visible: true },
    { id: 'more', label: 'More', icon: MoreHorizontal, visible: true },
  ];

  const MORE_SUBVIEWS: Array<{
    id: ERPTab;
    label: string;
    icon: React.ElementType;
    visible: boolean;
  }> = [
    { id: 'categories', label: 'Categories', icon: Layers, visible: isOwnerOrManager },
    { id: 'karigar', label: 'Karigar Work', icon: Hammer, visible: isOwnerOrManager },
    { id: 'exchange', label: 'Old Gold Exchange', icon: Repeat, visible: canProcessSales },
    { id: 'repairs', label: 'Repairs', icon: Wrench, visible: canProcessSales },
    { id: 'suppliers', label: 'Suppliers & Purchases', icon: Truck, visible: canAccessReports },
    { id: 'ca_tax', label: 'CA / Tax & Ledgers', icon: Scale, visible: canAccessReports },
    { id: 'reports', label: 'Reports & P&L', icon: BarChart3, visible: canAccessReports },
    { id: 'rates', label: 'Live Metal Rates', icon: Sparkles, visible: true },
    { id: 'settings', label: 'Shop Settings & Security', icon: Settings, visible: canEditSettings },
  ];

  const isMoreSubActive =
    showMoreMenu ||
    activeTab === 'more' ||
    activeTab === 'categories' ||
    activeTab === 'karigar' ||
    activeTab === 'exchange' ||
    activeTab === 'repairs' ||
    activeTab === 'suppliers' ||
    activeTab === 'ca_tax' ||
    activeTab === 'reports' ||
    activeTab === 'rates' ||
    activeTab === 'settings';

  return (
    <>
      {/* Mobile Quick Navigation Bar */}
      <div className="lg:hidden bg-[#0B0B0D] border-b border-[#282830] px-3 py-2 no-print">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {NAV_ITEMS.filter((item) => item.visible).map((item) => {
            const isSelected = activeTab === item.id || (item.id === 'more' && isMoreSubActive);
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'more') {
                    setShowMoreMenu((prev) => !prev);
                  } else {
                    setShowMoreMenu(false);
                    onTabChange(item.id);
                  }
                }}
                className={`flex items-center gap-1.5 px-3 py-2 text-xs rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#D4AF37] text-[#050506] font-bold'
                    : 'bg-[#17171C] text-[#C8C2B8] border border-[#282830]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {showMoreMenu && (
          <div className="mt-2 pt-2 border-t border-[#22222A] grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {MORE_SUBVIEWS.filter((sub) => sub.visible).map((sub) => {
              const SubIcon = sub.icon;
              const isSubActive = activeTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => {
                    setShowMoreMenu(false);
                    onTabChange(sub.id);
                  }}
                  className={`flex items-center gap-2 px-2.5 py-2 text-xs rounded-lg text-left cursor-pointer ${
                    isSubActive
                      ? 'bg-[#D4AF37]/20 text-[#E6C667] border border-[#D4AF37]/40 font-semibold'
                      : 'bg-[#17171C] text-[#C8C2B8]'
                  }`}
                >
                  <SubIcon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{sub.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop Obsidian Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#0B0B0D] border-r border-[#282830] flex-col shrink-0 min-h-[calc(100vh-4rem)] no-print">
        {/* Shop & Staff Identity Card */}
        <div className="p-4 border-b border-[#22222A] bg-[#050506]/70">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-[#17171C] border border-[#D4AF37]/45 flex items-center justify-center text-[#E6C667] font-display font-bold text-sm shrink-0">
              {currentUser.name.charAt(0)}
            </div>
            <div className="overflow-hidden">
              <h4 className="text-xs font-semibold text-[#FAF7F0] truncate">{currentUser.name}</h4>
              <div className="text-[11px] text-[#D4AF37] font-medium truncate">
                {currentShop?.name || 'New Tehare Jewellers'}
              </div>
              <div className="text-[10px] text-[#9A948A] font-mono mt-0.5">
                {roleLabels[currentUser.role] || currentUser.role}
              </div>
            </div>
          </div>
        </div>

        {/* Main Navigation List */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.filter((item) => item.visible).map((item) => {
            const isSelected =
              activeTab === item.id ||
              (item.id === 'products' && activeTab === 'categories') ||
              (item.id === 'sales' && activeTab === 'exchange') ||
              (item.id === 'people' && (activeTab === 'karigar' || activeTab === 'suppliers')) ||
              (item.id === 'money' && (activeTab === 'ca_tax' || activeTab === 'reports')) ||
              (item.id === 'more' && (activeTab === 'repairs' || activeTab === 'rates' || activeTab === 'settings'));

            const Icon = item.icon;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'more') {
                    setShowMoreMenu(!showMoreMenu);
                  } else {
                    setShowMoreMenu(false);
                    onTabChange(item.id);
                  }
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  isSelected
                    ? 'bg-[#D4AF37]/15 text-[#E6C667] border border-[#D4AF37]/40 font-semibold'
                    : 'text-[#C8C2B8] hover:text-[#FAF7F0] hover:bg-[#17171C] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isSelected ? 'text-[#D4AF37]' : 'text-[#8A857C]'}`} />
                <span className="truncate">{item.label}</span>
                {item.id === 'ai_helper' && (
                  <span className="ml-auto text-[10px] font-mono text-[#D4AF37]">AI</span>
                )}
              </button>
            );
          })}

          {isMoreSubActive && (
            <div className="pt-3 mt-3 border-t border-[#22222A] space-y-1 pl-1">
              <span className="text-[10px] font-mono uppercase text-[#8A857C] px-2 block font-semibold tracking-wider">
                Shop Modules
              </span>
              {MORE_SUBVIEWS.filter((sub) => sub.visible).map((sub) => {
                const SubIcon = sub.icon;
                const isSubActive = activeTab === sub.id;

                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => onTabChange(sub.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      isSubActive
                        ? 'bg-[#D4AF37]/15 text-[#E6C667] font-semibold'
                        : 'text-[#9E988E] hover:text-[#FAF7F0] hover:bg-[#17171C]'
                    }`}
                  >
                    <SubIcon className={`w-3.5 h-3.5 shrink-0 ${isSubActive ? 'text-[#D4AF37]' : 'text-[#7C776E]'}`} />
                    <span className="truncate">{sub.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isPlatformAdmin && (
            <div className="pt-4 mt-4 border-t border-[#D4AF37]/25">
              <button
                type="button"
                onClick={() => setActiveMode('admin')}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 text-xs font-semibold rounded-lg bg-[#17171C] text-[#E6C667] border border-[#D4AF37]/35 hover:bg-[#22222A] transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span className="truncate">Platform Admin Console</span>
              </button>
            </div>
          )}
        </nav>

        {/* Quiet Brand Footer */}
        <div className="p-4 border-t border-[#1E1E24] bg-[#050506]/60">
          <SonarLogo variant="lockup" size="xs" subtitle={SONAR_BRAND.positioning} tone="dark" />
        </div>
      </aside>
    </>
  );
};
