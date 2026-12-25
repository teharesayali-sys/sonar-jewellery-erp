import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { SONAR_BRAND, SonarLogo } from '../common/SonarBrand';
import {
  Store,
  Building2,
  Search,
  X,
  ShieldAlert,
  LogIn,
  LogOut,
  Plus,
} from 'lucide-react';

interface NavbarProps {
  onRefreshData?: () => void;
  onNavigateToItem?: (type: string, id: string) => void;
}

export const Navbar: React.FC<NavbarProps> = () => {
  const {
    currentUser,
    currentShop,
    activeShopSlug,
    activeMode,
    setActiveMode,
    isAuthenticated,
    isPlatformAdmin,
    setIsLoginModalOpen,
    setIsOnboardingModalOpen,
    logout,
  } = useAuth();

  const [rates, setRates] = useState<{ gold22k: number; silver925: number }>({
    gold22k: 6857,
    silver925: 87,
  });

  const [globalSearch, setGlobalSearch] = useState('');
  const [searchResults, setSearchResults] = useState<{
    products: any[];
    customers: any[];
    sales: any[];
    bookings: any[];
  } | null>(null);

  useEffect(() => {
    const loadRates = async () => {
      try {
        if (isAuthenticated && currentShop?.id && currentUser.role !== 'platform_admin') {
          const res = await api.getShopMetalRates(currentShop.id);
          if (res.rates) {
            setRates({ gold22k: res.rates.gold22k, silver925: res.rates.silver925 });
            return;
          }
        }
        const pub = await api.getPublicStore(activeShopSlug || 'new-tehare');
        if (pub.rates) {
          setRates({ gold22k: pub.rates.gold22k, silver925: pub.rates.silver925 });
        }
      } catch {
        // Keep last visible rate on transient failure
      }
    };
    loadRates();
  }, [isAuthenticated, currentShop?.id, currentUser.role, activeShopSlug]);

  const handleGlobalSearchChange = async (query: string) => {
    setGlobalSearch(query);
    if (!query.trim() || query.length < 2 || !isAuthenticated || !currentShop?.id) {
      setSearchResults(null);
      return;
    }

    const q = query.toLowerCase();
    try {
      const [prodRes, custRes, salesRes, bookRes] = await Promise.all([
        api.getShopProducts(currentShop.id).catch(() => ({ products: [] })),
        currentUser.role !== 'ca'
          ? api.getShopCustomers(currentShop.id).catch(() => ({ customers: [] }))
          : Promise.resolve({ customers: [] }),
        api.getShopSales(currentShop.id).catch(() => ({ sales: [] })),
        api.getShopBookings(currentShop.id).catch(() => ({ bookings: [] })),
      ]);

      setSearchResults({
        products: (prodRes.products || [])
          .filter(
            (p: any) =>
              p.name.toLowerCase().includes(q) ||
              p.sku.toLowerCase().includes(q) ||
              (p.barcode && p.barcode.includes(q)) ||
              (p.huid && p.huid.toLowerCase().includes(q))
          )
          .slice(0, 3),
        customers: (custRes.customers || [])
          .filter((c: any) => c.name.toLowerCase().includes(q) || c.phone.includes(q))
          .slice(0, 3),
        sales: (salesRes.sales || [])
          .filter((s: any) => s.invoiceNumber.toLowerCase().includes(q) || s.customerPhone.includes(q))
          .slice(0, 3),
        bookings: (bookRes.bookings || [])
          .filter(
            (b: any) =>
              b.bookingNumber.toLowerCase().includes(q) ||
              b.customerName.toLowerCase().includes(q) ||
              b.customerPhone.includes(q)
          )
          .slice(0, 3),
      });
    } catch {
      setSearchResults(null);
    }
  };

  const shopName = currentShop?.name || 'New Tehare Jewellers';
  const shopSlug = currentShop?.slug || activeShopSlug || 'new-tehare';

  return (
    <header className="sticky top-0 z-40 bg-[#0B0B0D] border-b border-[#282830] text-[#FAF7F0] shadow-md no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Brand Zone: Respects Multi-Tenant Separation */}
          <div className="flex items-center gap-4 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (activeMode === 'erp') setActiveMode('storefront');
                else if (isAuthenticated) setActiveMode(isPlatformAdmin ? 'admin' : 'erp');
                else setIsLoginModalOpen(true);
              }}
              className="flex items-center gap-2.5 text-left group cursor-pointer min-w-0"
            >
              <SonarLogo variant="mark" size="sm" />
              {activeMode === 'storefront' ? (
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-display font-bold text-[#FAF7F0] group-hover:text-[#E6C667] transition-colors truncate max-w-[190px] sm:max-w-xs">
                    {shopName}
                  </div>
                  <div className="hidden sm:block text-[10px] tracking-[0.12em] uppercase text-[#9A7B3E]">
                    Powered by {SONAR_BRAND.name}
                  </div>
                </div>
              ) : activeMode === 'admin' ? (
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-display text-base sm:text-lg font-bold tracking-[0.16em] text-[#FAF7F0] group-hover:text-[#E6C667] transition-colors whitespace-nowrap">
                    {SONAR_BRAND.name}
                  </span>
                  <span className="text-[#4B4B55] hidden sm:inline">|</span>
                  <span className="text-xs font-medium text-[#D4AF37] hidden sm:inline whitespace-nowrap">
                    Platform Administration
                  </span>
                </div>
              ) : (
                <div className="min-w-0 flex items-center gap-2">
                  <span className="font-display text-base sm:text-lg font-bold tracking-[0.16em] text-[#D4AF37] group-hover:text-[#E6C667] transition-colors whitespace-nowrap">
                    {SONAR_BRAND.name}
                  </span>
                  <span className="text-[#4B4B55] font-light">|</span>
                  <span className="text-xs sm:text-sm font-semibold text-[#FAF7F0] truncate max-w-[140px] sm:max-w-[220px]">
                    {shopName}
                  </span>
                </div>
              )}
            </button>

            {/* Daily Bullion Rates Ticker */}
            <div className="hidden xl:flex items-center gap-3 text-xs font-mono border-l border-[#282830] pl-4 text-[#C8C2B8] tabular-nums">
              <span>
                22K Gold <strong className="text-[#E6C667]">₹{rates.gold22k}/g</strong>
              </span>
              <span className="text-[#3C3C47]">·</span>
              <span>
                925 Silver <strong className="text-[#FAF7F0]">₹{rates.silver925}/g</strong>
              </span>
            </div>
          </div>

          {/* Center: Authenticated Global Search Bar */}
          {activeMode === 'erp' && isAuthenticated && (
            <div className="relative flex-1 max-w-md hidden md:block">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#9A7B3E]" />
                <input
                  type="text"
                  placeholder="Search item code, phone, bill, customer..."
                  value={globalSearch}
                  onChange={(e) => handleGlobalSearchChange(e.target.value)}
                  className="w-full bg-[#17171C] border border-[#2D2D36] rounded-lg pl-9 pr-8 py-1.5 text-xs text-[#FAF7F0] placeholder-[#8A857C] focus:outline-none focus:border-[#D4AF37]"
                />
                {globalSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setGlobalSearch('');
                      setSearchResults(null);
                    }}
                    className="absolute right-2.5 top-2 text-[#C8C2B8] hover:text-[#FAF7F0] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {searchResults && (
                <div className="absolute left-0 right-0 top-10 bg-[#0D0D10] border border-[#2D2D36] rounded-xl shadow-2xl p-3 z-50 space-y-3 max-h-96 overflow-y-auto text-xs">
                  {searchResults.products.length > 0 && (
                    <div>
                      <span className="text-[10px] font-mono uppercase text-[#D4AF37] font-bold block mb-1">
                        Products ({searchResults.products.length})
                      </span>
                      <div className="space-y-1">
                        {searchResults.products.map((p) => (
                          <div key={p.id} className="p-1.5 rounded bg-[#17171C] flex items-center justify-between gap-2">
                            <span className="font-medium text-[#FAF7F0] truncate">{p.name}</span>
                            <span className="font-mono text-[#C8C2B8] text-[11px] shrink-0 tabular-nums">
                              {p.sku} · ₹{(p.sellingPrice || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.customers.length > 0 && (
                    <div>
                      <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold block mb-1">
                        Customers ({searchResults.customers.length})
                      </span>
                      <div className="space-y-1">
                        {searchResults.customers.map((c) => (
                          <div key={c.id} className="p-1.5 rounded bg-[#17171C] flex items-center justify-between">
                            <span className="font-medium text-[#FAF7F0]">{c.name}</span>
                            <span className="font-mono text-[#C8C2B8] text-[11px] tabular-nums">{c.phone}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.sales.length > 0 && (
                    <div>
                      <span className="text-[10px] font-mono uppercase text-[#E6C667] font-bold block mb-1">
                        Bills ({searchResults.sales.length})
                      </span>
                      <div className="space-y-1">
                        {searchResults.sales.map((s) => (
                          <div key={s.id} className="p-1.5 rounded bg-[#17171C] flex items-center justify-between">
                            <span className="font-mono text-[#FAF7F0]">{s.invoiceNumber}</span>
                            <span className="font-mono text-[#C8C2B8] text-[11px] tabular-nums">
                              ₹{(s.grandTotal || 0).toLocaleString('en-IN')} ({s.customerName})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.bookings.length > 0 && (
                    <div>
                      <span className="text-[10px] font-mono uppercase text-[#D4AF37] font-bold block mb-1">
                        Store Visit Bookings ({searchResults.bookings.length})
                      </span>
                      <div className="space-y-1">
                        {searchResults.bookings.map((b) => (
                          <div key={b.id} className="p-1.5 rounded bg-[#17171C] flex items-center justify-between">
                            <span className="font-mono text-[#FAF7F0]">{b.bookingNumber}</span>
                            <span className="text-[#C8C2B8] text-[11px]">
                              {b.customerName} ({b.status})
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.products.length === 0 &&
                    searchResults.customers.length === 0 &&
                    searchResults.sales.length === 0 &&
                    searchResults.bookings.length === 0 && (
                      <div className="text-[#C8C2B8] text-center py-2">No matching records found.</div>
                    )}
                </div>
              )}
            </div>
          )}

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {isAuthenticated && activeMode === 'erp' && (
              <button
                type="button"
                onClick={() => {
                  api.setActiveShopSlug(shopSlug);
                  setActiveMode('storefront');
                }}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#17171C] text-[#FAF7F0] hover:bg-[#22222A] border border-[#2D2D36] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Store className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="hidden sm:inline">Customer Website</span>
              </button>
            )}

            {isAuthenticated && activeMode !== 'erp' && currentUser.role !== 'platform_admin' && (
              <button
                type="button"
                onClick={() => setActiveMode('erp')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg sonar-btn-gold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Shop Management</span>
              </button>
            )}

            {isPlatformAdmin && activeMode !== 'admin' && (
              <button
                type="button"
                onClick={() => setActiveMode('admin')}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#17171C] text-[#E6C667] border border-[#D4AF37]/40 hover:bg-[#22222A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Admin Console</span>
              </button>
            )}

            {!isAuthenticated ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsOnboardingModalOpen(true)}
                  className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#2D2D36] text-[#FAF7F0] hover:text-[#E6C667] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Register Shop</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsLoginModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg sonar-btn-gold text-xs cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>Staff Sign In</span>
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-2 px-3 py-1 rounded-lg bg-[#17171C] border border-[#2D2D36] text-xs whitespace-nowrap">
                  <span className="font-medium text-[#FAF7F0] max-w-[120px] truncate">{currentUser.name}</span>
                  <span className="text-[#9A7B3E]">·</span>
                  <span className="text-[11px] font-mono uppercase text-[#D4AF37]">
                    {currentUser.role.replace('_', ' ')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  title="Sign out"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#17171C] hover:bg-rose-950/60 border border-[#2D2D36] hover:border-rose-500/40 text-[#C8C2B8] hover:text-rose-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Sign Out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
