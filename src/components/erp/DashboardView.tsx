import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { generateLiveBusinessInsights } from '../../services/aiIntelligence';
import { SonarLogo } from '../common/SonarBrand';
import {
  AIBusinessInsight,
  Product,
  CustomerBooking,
  Sale,
  Customer,
  KarigarJob,
  RepairJob,
  MetalRates,
} from '../../types';
import {
  ShoppingCart,
  Gem,
  UserPlus,
  Truck,
  Hammer,
  Repeat,
  Wrench,
  Receipt,
  Sparkles,
  Calendar,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Package,
  ArrowUpRight,
  ArrowDownRight,
  ArrowRightLeft,
  History,
  IndianRupee,
} from 'lucide-react';
import { ERPTab } from '../layout/Sidebar';

interface DashboardViewProps {
  onNavigateTab: (tab: ERPTab) => void;
}

const DEFAULT_RATES: MetalRates = {
  id: 'default',
  orgId: 'shop_tehare',
  gold24k: 7480,
  gold22k: 6857,
  gold18k: 5610,
  gold14k: 4363,
  silver999: 94,
  silver925: 87,
  platinum950: 3150,
  updatedAt: new Date().toISOString(),
  updatedBy: 'System',
};

export const DashboardView: React.FC<DashboardViewProps> = ({ onNavigateTab }) => {
  const { currentShop, currentUser, canViewCosts, canManageStock, canProcessSales, canAccessReports } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [karigarJobs, setKarigarJobs] = useState<KarigarJob[]>([]);
  const [repairs, setRepairs] = useState<RepairJob[]>([]);
  const [rates, setRates] = useState<MetalRates>(DEFAULT_RATES);
  const [insights, setInsights] = useState<AIBusinessInsight[]>([]);
  const [inventorySummary, setInventorySummary] = useState<Awaited<ReturnType<typeof api.getInventorySummary>> | null>(null);
  const [updatingBookingId, setUpdatingBookingId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const isCa = currentUser.role === 'ca';
      const [
        prodRes,
        salesRes,
        bookingsRes,
        custRes,
        karigarRes,
        repairsRes,
        ratesRes,
        invSummaryRes,
      ] = await Promise.all([
        api.getShopProducts(shopId).catch(() => ({ products: [] })),
        api.getShopSales(shopId).catch(() => ({ sales: [] })),
        !isCa ? api.getShopBookings(shopId).catch(() => ({ bookings: [] })) : Promise.resolve({ bookings: [] }),
        !isCa ? api.getShopCustomers(shopId).catch(() => ({ customers: [] })) : Promise.resolve({ customers: [] }),
        currentUser.role !== 'salesperson' && !isCa
          ? api.getShopKarigarJobs(shopId).catch(() => ({ jobs: [] }))
          : Promise.resolve({ jobs: [] }),
        !isCa ? api.getShopRepairs(shopId).catch(() => ({ repairs: [] })) : Promise.resolve({ repairs: [] }),
        api.getShopMetalRates(shopId).catch(() => ({ rates: DEFAULT_RATES })),
        api.getInventorySummary(shopId).catch(() => null),
      ]);

      const prods = prodRes.products || [];
      const sls = salesRes.sales || [];
      const custs = custRes.customers || [];
      const jobs = karigarRes.jobs || [];
      const reps = repairsRes.repairs || [];
      const liveRates = ratesRes.rates || DEFAULT_RATES;

      setProducts(prods);
      setSales(sls);
      setBookings(bookingsRes.bookings || []);
      setCustomers(custs);
      setKarigarJobs(jobs);
      setRepairs(reps);
      setRates(liveRates);
      setInventorySummary(invSummaryRes);
      setInsights(
        generateLiveBusinessInsights({
          products: prods,
          sales: sls,
          customers: custs,
          karigarJobs: jobs,
          repairs: reps,
          rates: liveRates,
          shopName: currentShop?.name,
        })
      );
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to load shop dashboard.');
    } finally {
      setLoading(false);
    }
  }, [shopId, currentUser.role, currentShop?.name]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleBookingStatus = async (bookingId: string, status: string) => {
    setUpdatingBookingId(bookingId);
    try {
      await api.updateBookingStatus(shopId, bookingId, status);
      await loadDashboard();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update booking.');
    } finally {
      setUpdatingBookingId(null);
    }
  };

  const activeSales = sales.filter((s: any) => !s.saleStatus || s.saleStatus === 'completed');
  const todayStr = new Date().toISOString().split('T')[0];
  const todaySales = activeSales.filter((s) => String(s.date).startsWith(todayStr));
  const todaySalesAmount = todaySales.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
  const totalCustomerDues = activeSales.reduce((acc, s) => acc + (s.balanceDue || 0), 0);

  const pendingKarigarCount = karigarJobs.filter(
    (j) => j.status !== 'completed' && j.status !== 'delivered'
  ).length;

  const pendingBookings = bookings.filter(
    (b) => b.status === 'requested' || b.status === 'accepted' || b.status === 'reserved' || b.status === 'customer_visiting'
  );

  const availableProductsCount = products.filter((p) => p.status === 'available' && (p.stockCount ?? 1) > 0).length;
  const activeRepairsCount = repairs.filter((r) => r.status !== 'delivered' && r.status !== 'cancelled').length;

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E6E1D6]">
        <div className="flex items-center gap-3">
          <SonarLogo variant="mark" size="md" className="hidden sm:inline-flex" />
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display text-stone-950 tracking-tight">
              Namaste, {currentShop?.name || 'New Tehare Jewellers'}
            </h1>
            <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
              SONAR · Live showroom operations for {currentUser.name}
            </p>
          </div>
        </div>

        {/* Live Gold Rate Banner */}
        <div className="flex items-center gap-2.5 bg-[#0B0B0D] border border-[#D4AF37]/35 px-4 py-2.5 rounded-xl text-xs font-mono text-[#FAF7F0] tabular-nums shadow-xs">
          <span className="text-[#C8C2B8]">Gold 22K</span>
          <span className="font-bold text-[#E6C667] text-sm">₹{rates.gold22k}/g</span>
          <span className="text-[#3C3C47]">|</span>
          <span className="text-[#C8C2B8]">Silver 925</span>
          <span className="font-bold text-[#FAF7F0]">₹{rates.silver925}/g</span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Shop Overview Metrics */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold text-stone-700 uppercase font-mono tracking-wider">
          Today&apos;s Shop {loading ? '· Syncing...' : ''}
        </h2>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {canViewCosts ? (
            <div
              onClick={() => onNavigateTab(canProcessSales ? 'sales' : 'reports')}
              className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
            >
              <span className="text-[11px] text-stone-500 font-medium block">Today&apos;s Sales</span>
              <div className="text-lg sm:text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
                ₹{todaySalesAmount.toLocaleString('en-IN')}
              </div>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                {todaySales.length} bills today
              </span>
            </div>
          ) : (
            <div
              onClick={() => onNavigateTab('products')}
              className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
            >
              <span className="text-[11px] text-stone-500 font-medium block">Available Stock</span>
              <div className="text-lg sm:text-xl font-bold font-mono text-emerald-700 tabular-nums mt-1">
                {availableProductsCount}
              </div>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                Ready for counter
              </span>
            </div>
          )}

          <div
            onClick={() => onNavigateTab(canProcessSales ? 'sales' : 'reports')}
            className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
          >
            <span className="text-[11px] text-stone-500 font-medium block">Today&apos;s Bills</span>
            <div className="text-lg sm:text-xl font-bold font-mono text-stone-900 mt-1">
              {todaySales.length}
            </div>
            <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
              {activeSales.length} completed bills
            </span>
          </div>

          <div
            onClick={() => onNavigateTab(currentUser.role === 'ca' ? 'reports' : 'people')}
            className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
          >
            <span className="text-[11px] text-stone-500 font-medium block">Customers</span>
            <div className="text-lg sm:text-xl font-bold font-mono text-stone-900 mt-1">
              {customers.length}
            </div>
            <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
              Registered patrons
            </span>
          </div>

          <div
            onClick={() => onNavigateTab(canProcessSales ? 'sales' : 'home')}
            className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
          >
            <span className="text-[11px] text-amber-900 font-medium block">Online Bookings</span>
            <div className="text-lg sm:text-xl font-bold font-mono text-amber-800 mt-1">
              {pendingBookings.length}
            </div>
            <span className="text-[10px] text-amber-700 font-mono mt-0.5 block">
              Awaiting visit
            </span>
          </div>

          {canViewCosts ? (
            <div
              onClick={() => onNavigateTab('money')}
              className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
            >
              <span className="text-[11px] text-stone-500 font-medium block">Customer Dues</span>
              <div className="text-lg sm:text-xl font-bold font-mono text-amber-700 mt-1">
                ₹{totalCustomerDues.toLocaleString('en-IN')}
              </div>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                Pending payments
              </span>
            </div>
          ) : (
            <div
              onClick={() => onNavigateTab('repairs')}
              className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
            >
              <span className="text-[11px] text-stone-500 font-medium block">Active Repairs</span>
              <div className="text-lg sm:text-xl font-bold font-mono text-amber-700 mt-1">
                {activeRepairsCount}
              </div>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                In workshop / ready
              </span>
            </div>
          )}

          {currentUser.role !== 'salesperson' && currentUser.role !== 'ca' ? (
            <div
              onClick={() => onNavigateTab('karigar')}
              className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
            >
              <span className="text-[11px] text-stone-500 font-medium block">Karigar Work</span>
              <div className="text-lg sm:text-xl font-bold font-mono text-stone-900 mt-1">
                {pendingKarigarCount}
              </div>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                Active job orders
              </span>
            </div>
          ) : (
            <div
              onClick={() => onNavigateTab('rates')}
              className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-xs hover:border-amber-400 transition-all cursor-pointer"
            >
              <span className="text-[11px] text-stone-500 font-medium block">24K Gold Rate</span>
              <div className="text-lg sm:text-xl font-bold font-mono text-stone-900 mt-1">
                ₹{rates.gold24k}
              </div>
              <span className="text-[10px] text-stone-400 font-mono mt-0.5 block">
                Per gram benchmark
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Quick Actions */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold text-stone-700 uppercase font-mono tracking-wider">
          Quick Actions
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {canProcessSales && (
            <button
              onClick={() => onNavigateTab('sales')}
              className="p-3.5 sonar-btn-gold rounded-xl shadow-xs text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <ShoppingCart className="w-5 h-5 shrink-0 text-[#050506]" />
              <div>
                <span className="block text-sm font-bold text-[#050506]">+ New Sale</span>
                <span className="text-[10px] text-[#2B2412] font-medium">Bill jewellery item</span>
              </div>
            </button>
          )}

          {canManageStock && currentUser.role !== 'salesperson' && (
            <button
              onClick={() => onNavigateTab('products')}
              className="p-3.5 bg-white hover:bg-stone-50 text-stone-900 border border-stone-200 rounded-xl shadow-xs transition-all font-semibold text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <Gem className="w-5 h-5 text-amber-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold">+ Add Product</span>
                <span className="text-[10px] text-stone-500 font-normal">Add piece to catalog</span>
              </div>
            </button>
          )}

          {currentUser.role !== 'ca' && (
            <button
              onClick={() => onNavigateTab('people')}
              className="p-3.5 bg-white hover:bg-stone-50 text-stone-900 border border-stone-200 rounded-xl shadow-xs transition-all font-semibold text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <UserPlus className="w-5 h-5 text-emerald-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold">+ Add Customer</span>
                <span className="text-[10px] text-stone-500 font-normal">Save patron info</span>
              </div>
            </button>
          )}

          {currentUser.role !== 'salesperson' && currentUser.role !== 'ca' && (
            <button
              onClick={() => onNavigateTab('karigar')}
              className="p-3.5 bg-white hover:bg-stone-50 text-stone-900 border border-stone-200 rounded-xl shadow-xs transition-all font-semibold text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <Hammer className="w-5 h-5 text-indigo-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold">+ Karigar Work</span>
                <span className="text-[10px] text-stone-500 font-normal">Issue metal &amp; design</span>
              </div>
            </button>
          )}

          {canProcessSales && (
            <button
              onClick={() => onNavigateTab('exchange')}
              className="p-3.5 bg-white hover:bg-stone-50 text-stone-900 border border-stone-200 rounded-xl shadow-xs transition-all font-semibold text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <Repeat className="w-5 h-5 text-amber-700 shrink-0" />
              <div>
                <span className="block text-sm font-bold">+ Old Gold Exchange</span>
                <span className="text-[10px] text-stone-500 font-normal">Test purity &amp; value</span>
              </div>
            </button>
          )}

          {canAccessReports && (
            <button
              onClick={() => onNavigateTab('suppliers')}
              className="p-3.5 bg-white hover:bg-stone-50 text-stone-900 border border-stone-200 rounded-xl shadow-xs transition-all font-semibold text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <Truck className="w-5 h-5 text-blue-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold">+ Add Purchase</span>
                <span className="text-[10px] text-stone-500 font-normal">Supplier bullion bill</span>
              </div>
            </button>
          )}

          {canProcessSales && (
            <button
              onClick={() => onNavigateTab('repairs')}
              className="p-3.5 bg-white hover:bg-stone-50 text-stone-900 border border-stone-200 rounded-xl shadow-xs transition-all font-semibold text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <Wrench className="w-5 h-5 text-rose-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold">+ New Repair</span>
                <span className="text-[10px] text-stone-500 font-normal">Take repair ticket</span>
              </div>
            </button>
          )}

          {canAccessReports && (
            <button
              onClick={() => onNavigateTab('money')}
              className="p-3.5 bg-white hover:bg-stone-50 text-stone-900 border border-stone-200 rounded-xl shadow-xs transition-all font-semibold text-xs flex items-center gap-2.5 cursor-pointer text-left"
            >
              <Receipt className="w-5 h-5 text-stone-600 shrink-0" />
              <div>
                <span className="block text-sm font-bold">+ CA / Expenses</span>
                <span className="text-[10px] text-stone-500 font-normal">GST &amp; shop costs</span>
              </div>
            </button>
          )}
        </div>
      </section>

      {/* SONAR Live Inventory Snapshot */}
      <section className="bg-[#0B0B0D] text-[#FAF7F0] rounded-xl p-4 sm:p-5 border border-[#D4AF37]/30 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#22222A] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-[#D4AF37]/15 border border-[#D4AF37]/30">
              <Package className="w-4 h-4 text-[#E6C667]" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[#FAF7F0] font-display tracking-wide">
                Inventory Snapshot
              </h2>
              <p className="text-[11px] text-[#C8C2B8]">
                Live stock, alerts, valuation &amp; recent movements for {currentShop?.name || 'your showroom'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => onNavigateTab('products')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#18181D] hover:bg-[#23232B] text-[#FAF7F0] border border-[#32323C] cursor-pointer"
            >
              Product Master
            </button>
            <button
              onClick={() => onNavigateTab('stock')}
              className="px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25 text-[#E6C667] border border-[#D4AF37]/40 cursor-pointer"
            >
              Manage Stock →
            </button>
          </div>
        </div>

        {/* Low / Out-of-stock alert banner */}
        {inventorySummary && (inventorySummary.lowStockCount > 0 || inventorySummary.outOfStockCount > 0) && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-amber-950/50 border border-amber-500/40 text-xs">
            <div className="flex items-center gap-2 text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                {inventorySummary.outOfStockCount > 0 && (
                  <strong className="text-rose-300">{inventorySummary.outOfStockCount} out of stock</strong>
                )}
                {inventorySummary.outOfStockCount > 0 && inventorySummary.lowStockCount > 0 && ' · '}
                {inventorySummary.lowStockCount > 0 && (
                  <strong className="text-amber-300">{inventorySummary.lowStockCount} low stock</strong>
                )}{' '}
                item{(inventorySummary.outOfStockCount + inventorySummary.lowStockCount) === 1 ? '' : 's'} need replenishment.
              </span>
            </div>
            <button
              onClick={() => onNavigateTab('stock')}
              className="text-[11px] font-semibold text-[#E6C667] hover:text-[#FAF7F0] cursor-pointer whitespace-nowrap"
            >
              Review alerts →
            </button>
          </div>
        )}

        {/* Inventory KPI Cards */}
        <div className={`grid grid-cols-2 gap-3 ${canViewCosts ? 'lg:grid-cols-6' : 'lg:grid-cols-4'}`}>
          <div
            onClick={() => onNavigateTab('products')}
            className="bg-[#121216] border border-[#26262E] hover:border-[#D4AF37]/50 rounded-xl p-3.5 cursor-pointer transition-colors"
          >
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#C8C2B8] block">
              Active Products
            </span>
            <div className="text-xl font-bold font-mono text-[#FAF7F0] tabular-nums mt-1">
              {inventorySummary ? inventorySummary.totalActiveProducts : '—'}
            </div>
            <span className="text-[10px] text-[#8E8A80] font-mono mt-0.5 block">
              {inventorySummary && inventorySummary.totalArchivedProducts > 0
                ? `${inventorySummary.totalArchivedProducts} archived`
                : 'In live catalog'}
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('stock')}
            className="bg-[#121216] border border-[#26262E] hover:border-[#D4AF37]/50 rounded-xl p-3.5 cursor-pointer transition-colors"
          >
            <span className="text-[10px] font-mono uppercase tracking-wider text-[#C8C2B8] block">
              Total Stock Qty
            </span>
            <div className="text-xl font-bold font-mono text-[#FAF7F0] tabular-nums mt-1">
              {inventorySummary ? inventorySummary.totalStockQuantity : '—'}
            </div>
            <span className="text-[10px] text-[#8E8A80] font-mono mt-0.5 block">
              {inventorySummary ? `${inventorySummary.totalNetWeight.toFixed(2)}g net metal` : 'Units on hand'}
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('stock')}
            className="bg-[#121216] border border-[#26262E] hover:border-amber-500/50 rounded-xl p-3.5 cursor-pointer transition-colors"
          >
            <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300 block">
              Low Stock
            </span>
            <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${(inventorySummary?.lowStockCount || 0) > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {inventorySummary ? inventorySummary.lowStockCount : '—'}
            </div>
            <span className="text-[10px] text-[#8E8A80] font-mono mt-0.5 block">
              At or below threshold
            </span>
          </div>

          <div
            onClick={() => onNavigateTab('stock')}
            className="bg-[#121216] border border-[#26262E] hover:border-rose-500/50 rounded-xl p-3.5 cursor-pointer transition-colors"
          >
            <span className="text-[10px] font-mono uppercase tracking-wider text-rose-300 block">
              Out of Stock
            </span>
            <div className={`text-xl font-bold font-mono tabular-nums mt-1 ${(inventorySummary?.outOfStockCount || 0) > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
              {inventorySummary ? inventorySummary.outOfStockCount : '—'}
            </div>
            <span className="text-[10px] text-[#8E8A80] font-mono mt-0.5 block">
              Zero units left
            </span>
          </div>

          {canViewCosts && (
            <>
              <div
                onClick={() => onNavigateTab('stock')}
                className="bg-[#121216] border border-[#26262E] hover:border-[#D4AF37]/50 rounded-xl p-3.5 cursor-pointer transition-colors"
              >
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#C8C2B8] flex items-center gap-1">
                  <IndianRupee className="w-3 h-3 text-[#C8C2B8]" />
                  Purchase Cost
                </span>
                <div className="text-lg sm:text-xl font-bold font-mono text-[#FAF7F0] tabular-nums mt-1">
                  {inventorySummary && inventorySummary.actualPurchaseCost !== null
                    ? `₹${Math.round(inventorySummary.actualPurchaseCost).toLocaleString('en-IN')}`
                    : '—'}
                </div>
                <span className="text-[10px] text-[#8E8A80] font-mono mt-0.5 block">
                  Actual recorded cost
                </span>
              </div>

              <div
                onClick={() => onNavigateTab('stock')}
                className="bg-[#17140B] border border-[#D4AF37]/40 hover:border-[#E6C667] rounded-xl p-3.5 cursor-pointer transition-colors"
              >
                <span className="text-[10px] font-mono uppercase tracking-wider text-[#E6C667] flex items-center gap-1">
                  <IndianRupee className="w-3 h-3 text-[#E6C667]" />
                  Est. Live Value
                </span>
                <div className="text-lg sm:text-xl font-bold font-mono text-[#E6C667] tabular-nums mt-1">
                  {inventorySummary && inventorySummary.estimatedInventoryValue !== null
                    ? `₹${Math.round(inventorySummary.estimatedInventoryValue).toLocaleString('en-IN')}`
                    : '—'}
                </div>
                <span className="text-[10px] text-[#C8C2B8] font-mono mt-0.5 block">
                  {inventorySummary?.valuationHasLiveRates
                    ? inventorySummary.ratesUpdatedAt
                      ? `Live rate · ${new Date(inventorySummary.ratesUpdatedAt).toLocaleDateString('en-IN')}`
                      : 'Based on live metal rates'
                    : 'Live rates not set'}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Recently Added Products & Recent Stock Movements */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Recently Added Products */}
          <div className="bg-[#111115] border border-[#24242C] rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#202028] pb-2">
              <div className="flex items-center gap-2">
                <Gem className="w-3.5 h-3.5 text-[#D4AF37]" />
                <h3 className="text-xs font-bold text-[#FAF7F0] uppercase font-mono tracking-wider">
                  Recently Added Products
                </h3>
              </div>
              <button
                onClick={() => onNavigateTab('products')}
                className="text-[11px] text-[#E6C667] hover:text-[#FAF7F0] cursor-pointer font-medium"
              >
                View all →
              </button>
            </div>

            {!inventorySummary || inventorySummary.recentlyAddedProducts.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#8E8A80]">
                No products in inventory yet.
              </div>
            ) : (
              <div className="divide-y divide-[#1E1E26]">
                {inventorySummary.recentlyAddedProducts.slice(0, 5).map((p: any) => {
                  const qty = Number(p.stockCount ?? 0);
                  const threshold = Number(p.lowStockThreshold ?? 2);
                  const isOut = qty === 0;
                  const isLow = qty > 0 && qty <= threshold;
                  return (
                    <div
                      key={p.id}
                      onClick={() => onNavigateTab('products')}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-[#18181F] -mx-1.5 px-1.5 rounded-lg transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#FAF7F0] truncate">{p.name}</div>
                        <div className="text-[10px] text-[#A8A399] font-mono truncate">
                          {p.sku} · {p.category} · {p.purity || '—'} · {Number(p.netWeight ?? p.grossWeight ?? 0).toFixed(2)}g
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded shrink-0 ${
                          isOut
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : isLow
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                            : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                        }`}
                      >
                        {qty} in stock
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent Stock Movements */}
          <div className="bg-[#111115] border border-[#24242C] rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#202028] pb-2">
              <div className="flex items-center gap-2">
                <History className="w-3.5 h-3.5 text-[#D4AF37]" />
                <h3 className="text-xs font-bold text-[#FAF7F0] uppercase font-mono tracking-wider">
                  Recent Stock Movements
                </h3>
              </div>
              <button
                onClick={() => onNavigateTab('stock')}
                className="text-[11px] text-[#E6C667] hover:text-[#FAF7F0] cursor-pointer font-medium"
              >
                Full history →
              </button>
            </div>

            {!inventorySummary || inventorySummary.recentMovements.length === 0 ? (
              <div className="py-5 text-center text-xs text-[#8E8A80]">
                No stock movements recorded yet.
              </div>
            ) : (
              <div className="divide-y divide-[#1E1E26]">
                {inventorySummary.recentMovements.slice(0, 5).map((m: any) => {
                  const delta = Number(m.quantity ?? 0);
                  const isPos = delta > 0;
                  const isNeg = delta < 0;
                  return (
                    <div
                      key={m.id}
                      onClick={() => onNavigateTab('stock')}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs cursor-pointer hover:bg-[#18181F] -mx-1.5 px-1.5 rounded-lg transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 ${
                            isPos
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : isNeg
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-[#D4AF37]/15 text-[#E6C667]'
                          }`}
                        >
                          {isPos ? (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          ) : isNeg ? (
                            <ArrowDownRight className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowRightLeft className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-semibold text-[#FAF7F0] truncate">
                            {m.productName}
                          </div>
                          <div className="text-[10px] text-[#A8A399] font-mono truncate">
                            {(m.movementType || 'move').replace(/_/g, ' ')} · {m.previousStock ?? 0} → {m.newStock ?? 0} · {m.performedBy || 'Staff'}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-mono font-bold tabular-nums shrink-0 ${
                          isPos ? 'text-emerald-400' : isNeg ? 'text-rose-400' : 'text-[#E6C667]'
                        }`}
                      >
                        {isPos ? `+${delta}` : delta}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Two Columns: Online Bookings & Karigar Work / Repairs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-600" />
              <h3 className="text-sm font-bold text-stone-900 font-display">
                Customer Online Bookings
              </h3>
            </div>
            {canProcessSales && (
              <button
                onClick={() => onNavigateTab('sales')}
                className="text-xs text-amber-700 hover:text-amber-800 font-semibold cursor-pointer"
              >
                View All ({bookings.length})
              </button>
            )}
          </div>

          {bookings.length === 0 ? (
            <div className="py-8 text-center text-stone-400 text-xs">
              No online store bookings yet.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 space-y-2">
              {bookings.slice(0, 4).map((b) => (
                <div key={b.id} className="pt-2.5 first:pt-0 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-amber-900">{b.bookingNumber}</span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-medium uppercase">
                        {b.status}
                      </span>
                    </div>
                    <div className="font-semibold text-stone-900 mt-0.5">{b.customerName}</div>
                    <div className="text-[11px] text-stone-500">
                      Reserved: {b.productName} · Visit: {b.visitDate}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {b.status === 'requested' && canProcessSales && (
                      <button
                        disabled={updatingBookingId === b.id}
                        onClick={() => handleBookingStatus(b.id, 'accepted')}
                        className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded text-[11px] font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        Accept
                      </button>
                    )}
                    {canProcessSales && (
                      <button
                        onClick={() => onNavigateTab('sales')}
                        className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      >
                        Open POS →
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Karigar Work or Recent Repairs */}
        <div className="bg-white rounded-xl border border-stone-200 p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
            <div className="flex items-center gap-2">
              <Hammer className="w-4 h-4 text-indigo-600" />
              <h3 className="text-sm font-bold text-stone-900 font-display">
                {currentUser.role !== 'salesperson' && currentUser.role !== 'ca'
                  ? 'Karigar Work in Progress'
                  : 'Recent Bills & Repair Desk'}
              </h3>
            </div>
            {currentUser.role !== 'salesperson' && currentUser.role !== 'ca' ? (
              <button
                onClick={() => onNavigateTab('karigar')}
                className="text-xs text-amber-700 hover:text-amber-800 font-semibold cursor-pointer"
              >
                Manage ({karigarJobs.length})
              </button>
            ) : (
              <button
                onClick={() => onNavigateTab('repairs')}
                className="text-xs text-amber-700 hover:text-amber-800 font-semibold cursor-pointer"
              >
                Repairs ({repairs.length})
              </button>
            )}
          </div>

          {currentUser.role !== 'salesperson' && currentUser.role !== 'ca' ? (
            karigarJobs.length === 0 ? (
              <div className="py-8 text-center text-stone-400 text-xs">No karigar work orders recorded yet.</div>
            ) : (
              <div className="divide-y divide-stone-100 space-y-2">
                {karigarJobs.slice(0, 4).map((job) => (
                  <div key={job.id} className="pt-2 first:pt-0 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-stone-900">{job.designName}</div>
                      <div className="text-[11px] text-stone-500 mt-0.5">
                        Karigar: <span className="font-medium text-stone-800">{job.karigarName}</span> · Issued:{' '}
                        {job.issuedMetalWeight}g ({job.purity})
                      </div>
                      <div className="text-[10px] text-stone-400 font-mono mt-0.5">Due: {job.dueDate}</div>
                    </div>

                    <span
                      className={`text-[10px] px-2 py-0.5 rounded font-mono font-semibold uppercase ${
                        job.status === 'ready' || job.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : job.hasAnomaly
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {job.status.replace('_', ' ')}
                    </span>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="divide-y divide-stone-100 space-y-2">
              {repairs.slice(0, 4).map((r) => (
                <div key={r.id} className="pt-2 first:pt-0 flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-stone-900">{r.itemDescription}</div>
                    <div className="text-[11px] text-stone-500">
                      {r.repairNumber} · {r.customerName}
                    </div>
                  </div>
                  <span className="text-[10px] px-2 py-0.5 rounded font-mono font-semibold uppercase bg-amber-100 text-amber-800">
                    {r.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
              {repairs.length === 0 && (
                <div className="py-8 text-center text-stone-400 text-xs">No active repair tickets.</div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* AI Suggestions */}
      <section className="bg-[#0B0B0D] text-[#FAF7F0] rounded-xl p-4 sm:p-5 border border-[#282830] shadow-sm space-y-3">
        <div className="flex items-center justify-between border-b border-[#22222A] pb-2.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <h3 className="text-xs font-bold text-[#E6C667] uppercase font-mono tracking-wider">
              SONAR AI Intelligence · {currentShop?.name || 'New Tehare Jewellers'}
            </h3>
          </div>
          <button
            onClick={() => onNavigateTab('ai_helper')}
            className="text-xs text-[#D4AF37] hover:text-[#FAF7F0] font-medium cursor-pointer"
          >
            Open AI Command Centre →
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {insights.slice(0, 3).map((ins) => (
            <div
              key={ins.id}
              className="bg-[#141418] p-3.5 rounded-lg border border-[#282830] text-xs space-y-2 flex flex-col justify-between"
            >
              <div>
                <span className="text-[10px] font-mono uppercase text-[#D4AF37]">
                  {ins.category}
                </span>
                <h4 className="font-semibold text-[#FAF7F0] mt-1 leading-snug">{ins.title}</h4>
                <p className="text-[11px] text-[#C8C2B8] mt-1 leading-relaxed">{ins.summary}</p>
              </div>
              <div className="pt-2 border-t border-[#22222A] text-[11px] text-[#E6C667]">
                <span className="font-semibold text-[#FAF7F0]">Tip: </span>
                {ins.recommendation}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
