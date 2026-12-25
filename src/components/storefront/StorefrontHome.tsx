import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api, PublicStoreData } from '../../services/api';
import { Product } from '../../types';
import { calculateProductPrice } from '../../services/aiIntelligence';
import { ProductDetailModal } from './ProductDetailModal';
import { AIBudgetOptimizerModal } from './AIBudgetOptimizerModal';
import { VisualSearchModal } from './VisualSearchModal';
import { AIShoppingAssistantModal } from './AIShoppingAssistantModal';
import { DigitalPassportModal } from './DigitalPassportModal';
import { AppointmentModal } from './AppointmentModal';
import { TrackRepairModal } from './TrackRepairModal';
import { CustomerBookingTrackerModal } from './CustomerBookingTrackerModal';
import { SonarPoweredBadge } from '../common/SonarBrand';
import {
  Sparkles,
  Camera,
  Bot,
  Award,
  Calendar,
  Wrench,
  Search,
  Store,
  Bookmark,
  AlertCircle,
  Gem,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';

export const StorefrontHome: React.FC = () => {
  const { activeShopSlug, setActiveMode, isAuthenticated, setIsLoginModalOpen } = useAuth();
  const slug = activeShopSlug || 'new-tehare';

  const [storeData, setStoreData] = useState<PublicStoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [storeError, setStoreError] = useState<string | null>(null);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMyBookings, setShowMyBookings] = useState(false);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [showBudgetOptimizer, setShowBudgetOptimizer] = useState(false);
  const [showVisualSearch, setShowVisualSearch] = useState(false);
  const [showAIAssistant, setShowAIAssistant] = useState(false);
  const [showPassportModal, setShowPassportModal] = useState(false);
  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [showRepairModal, setShowRepairModal] = useState(false);
  const [appointmentProduct, setAppointmentProduct] = useState<Product | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [heroImageFailed, setHeroImageFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setStoreError(null);
    api
      .getPublicStore(slug)
      .then((data) => {
        if (active) setStoreData(data);
      })
      .catch((err: any) => {
        if (active) setStoreError(err.message || 'Unable to load storefront.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const rates = storeData?.rates || {
    gold24k: 7480,
    gold22k: 6857,
    gold18k: 5610,
    gold14k: 4363,
    silver999: 94,
    silver925: 87,
    platinum950: 3150,
  };
  const allProducts: Product[] = (storeData?.products || []) as Product[];
  const shopName = storeData?.settings?.storeName || storeData?.shop?.name || 'New Tehare Jewellers';
  const shopCity = storeData?.shop?.city || 'Mumbai';
  const shopAddress = storeData?.settings?.address || storeData?.shop?.address || 'Zaveri Bazaar';
  const shopPhone = storeData?.settings?.phone || storeData?.shop?.phone || '';

  const filteredProducts = allProducts.filter((p) => {
    const isVisible = p.showOnline !== false && p.status === 'available';
    const matchesCat =
      activeCategory === 'all' ||
      p.category === activeCategory ||
      (activeCategory === 'bridal' && p.collection === 'Bridal');
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.subcategory || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.collection && p.collection.toLowerCase().includes(searchQuery.toLowerCase()));
    return isVisible && matchesCat && matchesSearch;
  });

  const handleBookViewing = (prod: Product) => {
    setSelectedProduct(null);
    setAppointmentProduct(prod);
    setShowAppointmentModal(true);
  };

  if (storeError) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6 bg-[var(--sonar-canvas)]">
        <div className="bg-white border border-[#E6E1D6] rounded-2xl p-8 max-w-md text-center space-y-3 shadow-sm">
          <AlertCircle className="w-10 h-10 text-[#B5892E] mx-auto" />
          <h2 className="text-lg font-bold text-stone-900">Showroom Unavailable</h2>
          <p className="text-xs text-stone-600">{storeError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--sonar-canvas)] text-stone-900 font-sans flex flex-col">
      {/* Top Banner Notice */}
      <div className="bg-[#0B0B0D] text-[#FAF7F0] text-xs py-2 px-4 border-b border-[#282830]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#D4AF37] font-semibold shrink-0">
              Live Benchmark
            </span>
            <span className="text-[#4B4539]">·</span>
            <span className="font-mono text-[#C8C2B8] tabular-nums truncate">
              22K Gold ₹{rates.gold22k}/g · 925 Silver ₹{rates.silver925}/g · Pt 950 ₹{rates.platinum950}/g
            </span>
          </div>

          <div className="flex items-center flex-wrap gap-3 text-[11px] text-[#A8A095]">
            <button
              onClick={() => setShowMyBookings(true)}
              className="text-[#E6C667] hover:text-[#FAF7F0] font-semibold cursor-pointer flex items-center gap-1 whitespace-nowrap transition-colors"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>Track My Booking</span>
            </button>
            <span className="text-[#282830]">|</span>
            <span className="text-[#C8C2B8] truncate max-w-[200px]">Showroom: {shopName}</span>
            <span className="text-[#282830]">|</span>
            <button
              onClick={() => (isAuthenticated ? setActiveMode('erp') : setIsLoginModalOpen(true))}
              className="text-[#D4AF37] hover:text-[#E6C667] underline underline-offset-2 font-semibold cursor-pointer whitespace-nowrap transition-colors"
            >
              Staff ERP Access
            </button>
          </div>
        </div>
      </div>

      {/* Hero Showcase Section */}
      <section className="relative bg-[#050506] text-[#FAF7F0] overflow-hidden py-14 sm:py-20 border-b border-[#D4AF37]/25">
        {!heroImageFailed && (
          <div className="absolute inset-0 opacity-20 mix-blend-luminosity">
            <img
              src="/src/assets/images/hero_bridal_jewellery_1791279259716.jpg"
              alt={`${shopName} Luxury Jewellery`}
              referrerPolicy="no-referrer"
              onError={() => setHeroImageFailed(true)}
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#050506] via-[#050506]/90 to-[#050506]/65 pointer-events-none" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl space-y-4">
            <div className="flex items-center gap-2.5 text-[#D4AF37] text-[11px] font-mono uppercase tracking-[0.18em]">
              <Store className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>{shopName}</span>
              <span className="text-[#6E6556]">·</span>
              <span className="text-[#C8C2B8]">Book Online. Collect From Store.</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-bold font-display tracking-tight text-[#FAF7F0] leading-[1.1]">
              Reserve Luxury Jewellery Online.
              <br />
              <span className="text-[#D4AF37]">Collect At Our Showroom.</span>
            </h1>

            <p className="text-sm sm:text-base text-[#C8C2B8] leading-relaxed max-w-2xl">
              Zero advance payment required. Reserve authentic 100% BIS Hallmarked bridal sets, certified solitaires, and artisan silver from our vault. Visit {shopName} in {shopCity} to inspect, try on, pay, and collect.
            </p>

            <div className="pt-2 flex flex-wrap gap-2.5">
              <button
                onClick={() => {
                  setAppointmentProduct(null);
                  setShowAppointmentModal(true);
                }}
                className="sonar-btn-gold px-4 py-2.5 rounded-lg text-xs cursor-pointer flex items-center gap-1.5 shadow-md whitespace-nowrap"
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Book Showroom Visit (Free Pass)</span>
              </button>

              <button
                onClick={() => setShowBudgetOptimizer(true)}
                className="px-4 py-2.5 rounded-lg bg-[#121216] hover:bg-[#1B1B22] text-[#FAF7F0] font-medium text-xs transition-colors cursor-pointer flex items-center gap-1.5 border border-[#282830] hover:border-[#D4AF37]/45 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>AI Budget Optimizer</span>
              </button>

              <button
                onClick={() => setShowVisualSearch(true)}
                className="px-4 py-2.5 rounded-lg bg-[#121216] hover:bg-[#1B1B22] text-[#FAF7F0] font-medium text-xs transition-colors cursor-pointer flex items-center gap-1.5 border border-[#282830] hover:border-[#D4AF37]/45 whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Visual Photo Search</span>
              </button>

              <button
                onClick={() => setShowAIAssistant(true)}
                className="px-4 py-2.5 rounded-lg bg-[#121216] hover:bg-[#1B1B22] text-[#FAF7F0] font-medium text-xs transition-colors cursor-pointer flex items-center gap-1.5 border border-[#282830] hover:border-[#D4AF37]/45 whitespace-nowrap"
              >
                <Bot className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>AI Concierge</span>
              </button>

              <button
                onClick={() => setShowPassportModal(true)}
                className="px-4 py-2.5 rounded-lg bg-[#121216] hover:bg-[#1B1B22] text-[#FAF7F0] font-medium text-xs transition-colors cursor-pointer flex items-center gap-1.5 border border-[#282830] hover:border-[#D4AF37]/45 whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Verify Jewellery Passport</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5-Step Shopping Model Strip */}
      <section className="bg-[#EFECE4] border-b border-[#E6E1D6] py-4 px-4">
        <div className="max-w-7xl mx-auto">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center text-xs">
            <div className="p-2.5 rounded-lg bg-white border border-[#E6E1D6]">
              <span className="font-mono font-bold text-[#9A7B3E] block text-[10px]">STEP 1</span>
              <span className="font-semibold text-stone-900 block mt-0.5">Browse Online</span>
              <span className="text-[10px] text-stone-500">Live metal rates</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#E6E1D6]">
              <span className="font-mono font-bold text-[#9A7B3E] block text-[10px]">STEP 2</span>
              <span className="font-semibold text-stone-900 block mt-0.5">Book with Token</span>
              <span className="text-[10px] text-stone-500">Zero deposit hold</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#E6E1D6]">
              <span className="font-mono font-bold text-[#9A7B3E] block text-[10px]">STEP 3</span>
              <span className="font-semibold text-stone-900 block mt-0.5">Visit Showroom</span>
              <span className="text-[10px] text-stone-500">{shopCity}</span>
            </div>
            <div className="p-2.5 rounded-lg bg-white border border-[#E6E1D6]">
              <span className="font-mono font-bold text-[#9A7B3E] block text-[10px]">STEP 4</span>
              <span className="font-semibold text-stone-900 block mt-0.5">Inspect &amp; Try On</span>
              <span className="text-[10px] text-stone-500">BIS HUID verified</span>
            </div>
            <div className="p-2.5 rounded-lg bg-[#0D0D10] text-[#FAF7F0] border border-[#D4AF37]/45 shadow-xs col-span-2 sm:col-span-1">
              <span className="font-mono font-bold text-[#D4AF37] block text-[10px]">STEP 5</span>
              <span className="font-semibold block mt-0.5">Pay &amp; Collect</span>
              <span className="text-[10px] text-[#C8C2B8]">In-store pickup only</span>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Services Strip */}
      <section className="bg-white border-b border-[#E6E1D6] py-4 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-xs">
            <button
              onClick={() => setShowBudgetOptimizer(true)}
              className="p-3 rounded-xl bg-[#FAF8F4] hover:bg-[#F4EFE4] border border-[#E6E1D6] hover:border-[#D4AF37]/60 transition-colors text-left flex items-start gap-3 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#B5892E] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-stone-900 block">AI Budget Pairing</span>
                <span className="text-[11px] text-stone-500">Live vault ensemble matching</span>
              </div>
            </button>

            <button
              onClick={() => setShowPassportModal(true)}
              className="p-3 rounded-xl bg-[#FAF8F4] hover:bg-[#F4EFE4] border border-[#E6E1D6] hover:border-[#D4AF37]/60 transition-colors text-left flex items-start gap-3 cursor-pointer"
            >
              <Award className="w-4 h-4 text-[#B5892E] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-stone-900 block">Digital Passport</span>
                <span className="text-[11px] text-stone-500">BIS HUID verified authenticity</span>
              </div>
            </button>

            <button
              onClick={() => setShowMyBookings(true)}
              className="p-3 rounded-xl bg-[#FAF8F4] hover:bg-[#F4EFE4] border border-[#E6E1D6] hover:border-[#D4AF37]/60 transition-colors text-left flex items-start gap-3 cursor-pointer"
            >
              <Bookmark className="w-4 h-4 text-[#B5892E] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-stone-900 block">Track Store Booking</span>
                <span className="text-[11px] text-stone-500">Verify with token &amp; PIN</span>
              </div>
            </button>

            <button
              onClick={() => setShowRepairModal(true)}
              className="p-3 rounded-xl bg-[#FAF8F4] hover:bg-[#F4EFE4] border border-[#E6E1D6] hover:border-[#D4AF37]/60 transition-colors text-left flex items-start gap-3 cursor-pointer"
            >
              <Wrench className="w-4 h-4 text-[#B5892E] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-stone-900 block">Track Repair Job</span>
                <span className="text-[11px] text-stone-500">Check restoration progress</span>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* Catalog Grid */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 flex-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#E6E1D6]">
          <div>
            <h2 className="text-xl font-bold font-display text-stone-900">
              Browse Showroom Vault Inventory
            </h2>
            <p className="text-xs text-stone-500">
              Available for immediate reservation &amp; physical collection at {shopName}.
            </p>
          </div>

          <div className="relative min-w-[260px]">
            <Search className="w-4 h-4 absolute left-3 top-2.5 text-stone-400" />
            <input
              type="text"
              placeholder="Search necklace, ring, solitaire..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white border border-[#D8D0C0] rounded-lg pl-9 pr-3 py-1.5 text-xs font-medium text-stone-900 focus:outline-none focus:ring-1 focus:ring-[#D4AF37] focus:border-[#D4AF37]"
            />
          </div>
        </div>

        {/* Categories Tab Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'all', label: 'All Articles' },
            { id: 'gold', label: 'Gold (22K/18K)' },
            { id: 'silver', label: 'Silver 925' },
            { id: 'diamond', label: 'Diamond Solitaires' },
            { id: 'platinum', label: 'Platinum 950' },
            { id: 'gemstone', label: 'Precious Gemstones' },
            { id: 'one_gram', label: '1-Gram Jewellery' },
            { id: 'bridal', label: 'Bridal Sets' },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setActiveCategory(cat.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                activeCategory === cat.id
                  ? 'bg-[#0B0B0D] text-[#E6C667] font-semibold border border-[#D4AF37]/40 shadow-xs'
                  : 'bg-white text-stone-600 hover:text-stone-900 border border-[#E6E1D6] hover:border-[#D4AF37]/40'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs text-stone-500 font-mono">
            Loading showroom catalog...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="py-12 text-center text-xs text-stone-500">
            No matching jewellery pieces available in this category right now.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
            {filteredProducts.map((p) => {
              const computed = calculateProductPrice(
                p.netWeight || 0,
                p.category,
                p.purity,
                p.makingChargeType,
                p.makingChargeValue,
                p.wastagePercent,
                p.stoneCharges,
                rates
              );
              const priceDisplay = p.sellingPrice ?? computed.totalSellingPrice;
              const isBrokenImage = !p.imageUrl || failedImages[p.id];

              return (
                <div
                  key={p.id}
                  className="bg-white rounded-xl border border-[#E6E1D6] hover:border-[#D4AF37] transition-all p-3.5 space-y-3 shadow-xs hover:shadow-md flex flex-col justify-between group"
                >
                  <div className="space-y-2 cursor-pointer" onClick={() => setSelectedProduct(p)}>
                    <div className="aspect-4/3 bg-[#111115] rounded-lg overflow-hidden relative flex items-center justify-center">
                      {!isBrokenImage ? (
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedImages((prev) => ({ ...prev, [p.id]: true }))}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-[#D4AF37]/75 gap-1.5">
                          <Gem className="w-8 h-8" />
                          <span className="text-[10px] font-mono uppercase tracking-wider text-[#C8C2B8]">
                            {p.category}
                          </span>
                        </div>
                      )}
                      <div className="absolute bottom-2 left-2 bg-[#0B0B0D]/85 text-[#FAF7F0] text-[10px] font-mono px-1.5 py-0.5 rounded border border-[#D4AF37]/25">
                        {p.purity}
                      </div>
                      {p.huid && (
                        <div className="absolute top-2 right-2 bg-[#D4AF37] text-[#050506] font-bold text-[10px] font-mono px-1.5 py-0.5 rounded shadow-xs">
                          HUID: {p.huid}
                        </div>
                      )}
                    </div>

                    <div>
                      <span className="text-[10px] font-mono text-stone-500 uppercase">{p.sku}</span>
                      <h4 className="text-xs font-bold text-stone-900 line-clamp-1 group-hover:text-[#9A7B3E] transition-colors">
                        {p.name}
                      </h4>
                      <div className="text-[11px] text-stone-500 font-mono mt-0.5 tabular-nums">
                        {p.netWeight ? `Net: ${p.netWeight}g · ` : ''}
                        {p.collection || 'Showroom Exclusive'}
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-stone-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold font-mono text-stone-900 tabular-nums">
                          {p.showPriceOnline === false || priceDisplay === null
                            ? 'Price on Request'
                            : `₹${Number(priceDisplay).toLocaleString('en-IN')}`}
                        </div>
                        <span className="text-[10px] text-stone-400">Live showroom price</span>
                      </div>

                      {p.allowBooking !== false && (
                        <button
                          onClick={() => handleBookViewing(p)}
                          className="sonar-btn-gold px-2.5 py-1.5 rounded-lg text-[11px] flex items-center gap-1 cursor-pointer shadow-xs whitespace-nowrap"
                        >
                          <Calendar className="w-3 h-3" />
                          <span>Book Viewing</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Storefront Footer */}
      <footer className="bg-[#050506] text-[#C8C2B8] border-t border-[#D4AF37]/25 py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-6 text-xs">
          <div className="space-y-1.5">
            <div className="font-display text-base font-bold text-[#FAF7F0] tracking-wide">
              {shopName}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#A8A095]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{shopAddress}, {shopCity}</span>
              </span>
              {shopPhone && (
                <span className="inline-flex items-center gap-1.5 font-mono">
                  <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{shopPhone}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>In-Store Collection Only · Zero Advance Deposit</span>
              </span>
            </div>
          </div>

          <div className="pt-3 md:pt-0 border-t md:border-t-0 border-[#282830]">
            <SonarPoweredBadge tone="dark" />
          </div>
        </div>
      </footer>

      {/* Modals */}
      {selectedProduct && (
        <ProductDetailModal
          product={selectedProduct}
          rates={rates}
          onClose={() => setSelectedProduct(null)}
          onBookAppointment={handleBookViewing}
        />
      )}

      {showBudgetOptimizer && (
        <AIBudgetOptimizerModal
          products={allProducts}
          onClose={() => setShowBudgetOptimizer(false)}
          onSelectProduct={(p) => setSelectedProduct(p)}
        />
      )}

      {showVisualSearch && (
        <VisualSearchModal
          products={allProducts}
          onClose={() => setShowVisualSearch(false)}
          onSelectProduct={(p) => setSelectedProduct(p)}
        />
      )}

      {showAIAssistant && (
        <AIShoppingAssistantModal
          shopSlug={slug}
          shopName={shopName}
          products={allProducts}
          onClose={() => setShowAIAssistant(false)}
          onSelectProduct={(p) => setSelectedProduct(p)}
        />
      )}

      {showPassportModal && (
        <DigitalPassportModal shopSlug={slug} onClose={() => setShowPassportModal(false)} />
      )}

      {showAppointmentModal && (
        <AppointmentModal
          shopSlug={slug}
          shopName={shopName}
          shopAddress={shopAddress}
          shopCity={shopCity}
          shopPhone={shopPhone}
          rates={rates}
          onClose={() => setShowAppointmentModal(false)}
          preselectedProduct={appointmentProduct}
        />
      )}

      {showRepairModal && (
        <TrackRepairModal shopSlug={slug} shopAddress={shopAddress} onClose={() => setShowRepairModal(false)} />
      )}

      {showMyBookings && (
        <CustomerBookingTrackerModal
          shopSlug={slug}
          shopName={shopName}
          onClose={() => setShowMyBookings(false)}
        />
      )}
    </div>
  );
};
