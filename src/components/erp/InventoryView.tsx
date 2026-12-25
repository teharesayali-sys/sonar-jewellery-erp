import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { InventoryMovement, Product } from '../../types';
import { BarcodeLabelModal } from '../common/Code128Barcode';
import { BarcodeScannerModal } from './BarcodeScannerModal';
import {
  Package,
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  ArrowLeftRight,
  History,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Search,
  Download,
  ScanBarcode,
  Barcode,
  X,
  Info,
  ShieldAlert,
} from 'lucide-react';

const LOCATION_LABELS: Record<string, string> = {
  main_counter: 'Main Counter',
  display_window: 'Display Window',
  safe_locker: 'Safe / Locker',
  workshop: 'Workshop',
  karigar: 'With Karigar',
  repair_section: 'Repair Desk',
  branch_transfer: 'Branch Transfer',
  sold_counter: 'Sold / Dispatched',
  new_entry: 'Opening Entry',
  duplicate: 'Cloned SKU',
  csv_import: 'CSV Import',
};

const MOVEMENT_BADGES: Record<string, string> = {
  initial: 'bg-blue-950 text-blue-300 border-blue-500/30',
  stock_in: 'bg-emerald-950 text-emerald-300 border-emerald-500/30',
  stock_out: 'bg-rose-950 text-rose-300 border-rose-500/30',
  adjustment: 'bg-amber-950 text-amber-300 border-amber-500/30',
  transfer: 'bg-indigo-950 text-indigo-300 border-indigo-500/30',
  sale: 'bg-purple-950 text-purple-300 border-purple-500/30',
  return: 'bg-teal-950 text-teal-300 border-teal-500/30',
  archive: 'bg-stone-800 text-stone-300 border-stone-600/40',
  restore: 'bg-cyan-950 text-cyan-300 border-cyan-500/30',
  import: 'bg-sky-950 text-sky-300 border-sky-500/30',
};

export const InventoryView: React.FC = () => {
  const { currentShop, currentUser, canViewCosts } = useAuth();
  const shopId = currentShop?.id || 'shop_tehare';
  const canAdjust =
    currentUser.role === 'owner' ||
    currentUser.role === 'manager' ||
    currentUser.role === 'platform_admin';
  const canExport = canAdjust || currentUser.role === 'ca';

  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [products, setProducts] = useState<Product[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');
  const [historyTypeFilter, setHistoryTypeFilter] = useState('all');

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [opProduct, setOpProduct] = useState<Product | null>(null);
  const [opType, setOpType] = useState<'stock_in' | 'stock_out' | 'adjustment' | 'transfer'>('stock_in');
  const [opQty, setOpQty] = useState<number>(1);
  const [opTargetStock, setOpTargetStock] = useState<number>(0);
  const [opLocation, setOpLocation] = useState('main_counter');
  const [opStatus, setOpStatus] = useState('available');
  const [opReason, setOpReason] = useState('');
  const [opReference, setOpReference] = useState('');
  const [opNotes, setOpNotes] = useState('');
  const [opError, setOpError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [barcodeProduct, setBarcodeProduct] = useState<Product | null>(null);
  const [showScanner, setShowScanner] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [prodRes, movRes, sumRes] = await Promise.all([
        api.getShopProducts(shopId, { includeArchived: false }),
        api.getInventoryMovements(shopId, { limit: 250 }),
        api.getInventorySummary(shopId),
      ]);
      setProducts((prodRes.products || []) as Product[]);
      setMovements((movRes.movements || []) as InventoryMovement[]);
      setSummary(sumRes);
    } catch (err: any) {
      setBanner({ type: 'error', msg: err.message || 'Failed to load inventory data.' });
    } finally {
      setLoading(false);
    }
  }, [shopId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const openStockOp = (p: Product, type: 'stock_in' | 'stock_out' | 'adjustment' | 'transfer') => {
    setOpProduct(p);
    setOpType(type);
    setOpQty(1);
    setOpTargetStock(p.stockCount);
    setOpLocation(p.location || 'main_counter');
    setOpStatus(p.status || 'available');
    setOpReason(
      type === 'stock_in'
        ? 'Fresh supplier delivery'
        : type === 'stock_out'
        ? 'Showroom display / manual dispatch'
        : type === 'adjustment'
        ? 'Physical stock audit recount'
        : 'Counter / tray relocation'
    );
    setOpReference('');
    setOpNotes('');
    setOpError(null);
  };

  const previewNextStock = useMemo(() => {
    if (!opProduct) return 0;
    if (opType === 'stock_in') return opProduct.stockCount + (Number(opQty) || 0);
    if (opType === 'stock_out') return opProduct.stockCount - (Number(opQty) || 0);
    if (opType === 'adjustment') return Number(opTargetStock) || 0;
    return opProduct.stockCount;
  }, [opProduct, opType, opQty, opTargetStock]);

  const handleSubmitStockOp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!opProduct) return;
    setOpError(null);
    if (!opReason.trim()) {
      setOpError('Please enter a reason for this stock movement.');
      return;
    }
    if (previewNextStock < 0) {
      setOpError(`Invalid operation: stock cannot become negative (${previewNextStock}).`);
      return;
    }
    setSubmitting(true);
    try {
      await api.adjustInventoryStock(shopId, {
        productId: opProduct.id,
        movementType: opType,
        quantity: opType === 'stock_in' || opType === 'stock_out' ? Math.floor(Number(opQty)) : undefined,
        newStockCount: opType === 'adjustment' ? Math.floor(Number(opTargetStock)) : undefined,
        toLocation: opType === 'transfer' ? opLocation : opProduct.location,
        toStatus: opType === 'transfer' ? opStatus : undefined,
        reason: opReason.trim(),
        referenceId: opReference.trim(),
        notes: opNotes.trim(),
      });
      setBanner({
        type: 'success',
        msg: `Updated ${opProduct.sku}: stock ${opProduct.stockCount} → ${previewNextStock} pcs (${opType.replace('_', ' ')}).`,
      });
      setOpProduct(null);
      await loadAll();
    } catch (err: any) {
      setOpError(err.message || 'Stock operation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredStock = useMemo(() => {
    return products.filter((p) => {
      if (categoryFilter !== 'all' && p.category.toLowerCase() !== categoryFilter) return false;
      if (locationFilter !== 'all' && p.location !== locationFilter) return false;
      if (stockFilter === 'low_stock' && !(p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold ?? 2))) return false;
      if (stockFilter === 'out_of_stock' && p.stockCount !== 0) return false;
      if (stockFilter === 'healthy' && p.stockCount <= (p.lowStockThreshold ?? 2)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !p.name.toLowerCase().includes(q) &&
          !p.sku.toLowerCase().includes(q) &&
          !(p.barcode || '').toLowerCase().includes(q) &&
          !(p.huid || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [products, categoryFilter, locationFilter, stockFilter, searchQuery]);

  const filteredMovements = useMemo(() => {
    return movements.filter((m) => {
      if (historyTypeFilter !== 'all' && (m.movementType || 'transfer') !== historyTypeFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !m.productName.toLowerCase().includes(q) &&
          !m.sku.toLowerCase().includes(q) &&
          !m.reason.toLowerCase().includes(q) &&
          !m.performedBy.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [movements, historyTypeFilter, searchQuery]);

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      {/* Header */}
      <div className="bg-[#0B0B0D] border border-[#282830] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 text-[#FAF7F0]">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#D4AF37]">
            SONAR · Live Vault &amp; Stock Ledger
          </div>
          <h1 className="text-xl sm:text-2xl font-bold font-display mt-0.5 tracking-tight">
            Inventory Operations &amp; Valuation
          </h1>
          <p className="text-xs text-[#9A948A] mt-0.5">
            Atomic stock-in, stock-out, adjustments, tray transfers &amp; immutable audit history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowScanner(true)}
            className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#E6C667] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            Scan Item
          </button>

          {canExport && (
            <button
              type="button"
              onClick={async () => {
                try {
                  await api.downloadInventoryCsv(shopId, false);
                } catch (err: any) {
                  setBanner({ type: 'error', msg: err.message || 'Failed to export CSV.' });
                }
              }}
              className="px-3 py-2 rounded-lg bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#FAF7F0] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              Export CSV
            </button>
          )}
        </div>
      </div>

      {/* Valuation & Stock Summary Cards */}
      {summary && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-4 text-[#FAF7F0]">
              <span className="text-[10px] font-mono uppercase text-[#9A948A]">Active Products</span>
              <div className="text-2xl font-bold font-mono text-[#FAF7F0] mt-1">
                {summary.totalActiveProducts}
              </div>
              <span className="text-[10px] text-[#9A948A] font-mono">
                {summary.totalNetWeight}g net metal
              </span>
            </div>

            <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-4 text-[#FAF7F0]">
              <span className="text-[10px] font-mono uppercase text-[#9A948A]">Total Stock Qty</span>
              <div className="text-2xl font-bold font-mono text-[#FAF7F0] mt-1">
                {summary.totalStockQuantity}
              </div>
              <span className="text-[10px] text-[#9A948A] font-mono">
                {summary.totalFineWeight}g fine weight
              </span>
            </div>

            {canViewCosts ? (
              <>
                <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-4 text-[#FAF7F0]">
                  <span className="text-[10px] font-mono uppercase text-[#9A948A]">Actual Purchase Cost</span>
                  <div className="text-xl font-bold font-mono text-[#C8C2B8] mt-1 tabular-nums">
                    ₹{Number(summary.actualPurchaseCost || 0).toLocaleString('en-IN')}
                  </div>
                  <span className="text-[10px] text-[#9A948A]">Recorded cost basis</span>
                </div>

                <div className="bg-[#0D0D10] border border-[#D4AF37]/40 rounded-xl p-4 text-[#FAF7F0]">
                  <span className="text-[10px] font-mono uppercase text-[#D4AF37]">Est. Live Valuation</span>
                  <div className="text-xl font-bold font-mono text-[#E6C667] mt-1 tabular-nums">
                    ₹{Number(summary.estimatedInventoryValue || 0).toLocaleString('en-IN')}
                  </div>
                  <span className="text-[10px] text-[#9A948A]">
                    {summary.valuationHasLiveRates ? 'Live metal rate + making + stones' : 'Fallback: product selling price'}
                  </span>
                </div>
              </>
            ) : (
              <div className="col-span-2 bg-[#0D0D10] border border-[#282830] rounded-xl p-4 flex items-center gap-2 text-xs text-[#9A948A]">
                <ShieldAlert className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <span>Purchase cost and valuation figures are restricted to Owner, Manager &amp; CA roles.</span>
              </div>
            )}

            <div className="bg-[#0D0D10] border border-[#282830] rounded-xl p-4 text-[#FAF7F0] flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono uppercase text-[#9A948A]">Stock Alerts</span>
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
              </div>
              <div className="flex items-center gap-3 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setTab('stock');
                    setStockFilter('low_stock');
                  }}
                  className="text-left cursor-pointer"
                >
                  <div className="text-lg font-bold font-mono text-amber-400">{summary.lowStockCount}</div>
                  <span className="text-[10px] text-[#9A948A]">Low Stock</span>
                </button>
                <span className="h-7 w-px bg-[#282830]" />
                <button
                  type="button"
                  onClick={() => {
                    setTab('stock');
                    setStockFilter('out_of_stock');
                  }}
                  className="text-left cursor-pointer"
                >
                  <div className="text-lg font-bold font-mono text-rose-400">{summary.outOfStockCount}</div>
                  <span className="text-[10px] text-[#9A948A]">Out of Stock</span>
                </button>
              </div>
            </div>
          </div>

          {canViewCosts && (
            <div className="bg-[#141418] border border-[#282830] rounded-xl px-4 py-2.5 text-[11px] text-[#9A948A] flex items-center gap-2">
              <Info className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span>
                <strong className="text-[#FAF7F0]">Valuation Disclosure:</strong> Actual Purchase Cost reflects recorded supplier/cost entries. Estimated Live Valuation uses your shop&apos;s current metal rates
                {summary.ratesUpdatedAt
                  ? ` (updated ${new Date(summary.ratesUpdatedAt).toLocaleDateString('en-IN')})`
                  : ' (no metal rates configured yet — showing listed prices)'}
                , wastage, making charges, stone charges, and GST.
              </span>
            </div>
          )}
        </div>
      )}

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center justify-between border ${
            banner.type === 'success'
              ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
              : 'bg-rose-950/90 border-rose-500/40 text-rose-100'
          }`}
        >
          <span className="flex items-center gap-2">
            {banner.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400" />
            )}
            {banner.msg}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer opacity-70 hover:opacity-100">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Tabs + Filters */}
      <div className="bg-[#0D0D10] border border-[#282830] rounded-2xl p-4 space-y-3 text-[#FAF7F0]">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('stock')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                tab === 'stock'
                  ? 'bg-[#D4AF37] text-[#050506]'
                  : 'bg-[#17171C] text-[#C8C2B8] border border-[#282830]'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              Live Stock ({filteredStock.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('history')}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                tab === 'history'
                  ? 'bg-[#D4AF37] text-[#050506]'
                  : 'bg-[#17171C] text-[#C8C2B8] border border-[#282830]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              Stock History ({filteredMovements.length})
            </button>
          </div>

          <div className="relative flex-1 max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#9A948A]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SKU, product, reason..."
              className="w-full pl-9 pr-3 py-1.5 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg text-xs outline-none"
            />
          </div>
        </div>

        {tab === 'stock' ? (
          <div className="flex flex-wrap gap-2">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="all">All Categories</option>
              <option value="gold">Gold Jewellery</option>
              <option value="silver">Silver Jewellery</option>
              <option value="diamond">Diamond Jewellery</option>
              <option value="platinum">Platinum Jewellery</option>
              <option value="gemstone">Gemstone Jewellery</option>
              <option value="one_gram">1 Gram Jewellery</option>
              <option value="coins">Coins &amp; Bars</option>
              <option value="imitation">Artificial Jewellery</option>
              <option value="other">Other Jewellery</option>
            </select>

            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value)}
              className="bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="all">All Stock Levels</option>
              <option value="low_stock">Low Stock Alerts</option>
              <option value="out_of_stock">Out of Stock</option>
              <option value="healthy">Healthy Stock</option>
            </select>

            <select
              value={locationFilter}
              onChange={(e) => setLocationFilter(e.target.value)}
              className="bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="all">All Locations</option>
              <option value="main_counter">Main Counter</option>
              <option value="display_window">Display Window</option>
              <option value="safe_locker">Safe / Locker</option>
              <option value="workshop">Workshop</option>
              <option value="karigar">With Karigar</option>
              <option value="repair_section">Repair Desk</option>
              <option value="branch_transfer">Branch Transfer</option>
            </select>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <select
              value={historyTypeFilter}
              onChange={(e) => setHistoryTypeFilter(e.target.value)}
              className="bg-[#141418] border border-[#282830] rounded-lg px-2.5 py-1.5 text-xs outline-none"
            >
              <option value="all">All Movement Types</option>
              <option value="initial">Initial Opening Stock</option>
              <option value="stock_in">Stock-In</option>
              <option value="stock_out">Stock-Out</option>
              <option value="adjustment">Adjustment</option>
              <option value="transfer">Location Transfer</option>
              <option value="sale">POS Sale Deduction</option>
              <option value="return">Sale Return Restock</option>
              <option value="import">CSV Import</option>
              <option value="archive">Archived</option>
              <option value="restore">Restored</option>
            </select>
          </div>
        )}
      </div>

      {/* Main Content Table */}
      <div className="bg-[#0D0D10] border border-[#282830] rounded-2xl overflow-hidden text-[#FAF7F0]">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#9A948A]">Loading inventory ledger...</div>
        ) : tab === 'stock' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#141418] border-b border-[#282830] text-[10px] font-mono uppercase tracking-wider text-[#9A948A]">
                  <th className="py-3 px-4">Product / SKU</th>
                  <th className="py-3 px-3">Purity / Wt</th>
                  <th className="py-3 px-3">Location / Status</th>
                  <th className="py-3 px-3 text-center">Stock Qty</th>
                  <th className="py-3 px-4 text-right">Stock Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1E26]">
                {filteredStock.map((p) => {
                  const isLow = p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold ?? 2);
                  const isOut = p.stockCount === 0;
                  return (
                    <tr key={p.id} className="hover:bg-[#141418]/80">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#FAF7F0]">{p.name}</div>
                        <div className="text-[11px] font-mono text-[#E6C667]">
                          {p.sku} <span className="text-[#9A948A]">· {p.barcode}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px]">
                        <div>{p.purity}</div>
                        <div className="text-[#9A948A]">{Number(p.netWeight).toFixed(2)}g net</div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[#FAF7F0] text-[11px]">{LOCATION_LABELS[p.location] || p.location}</div>
                        <div className="text-[10px] font-mono text-[#9A948A] uppercase">{p.status.replace('_', ' ')}</div>
                      </td>
                      <td className="py-3 px-3 text-center">
                        <span
                          className={`inline-block font-mono font-bold text-xs px-2.5 py-0.5 rounded border ${
                            isOut
                              ? 'bg-rose-950 text-rose-300 border-rose-500/40'
                              : isLow
                              ? 'bg-amber-950 text-amber-300 border-amber-500/40'
                              : 'bg-emerald-950 text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {p.stockCount}
                        </span>
                        <div className="text-[9px] font-mono text-[#9A948A] mt-0.5">
                          Alert ≤ {p.lowStockThreshold ?? 2}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setBarcodeProduct(p)}
                            title="Print Barcode"
                            className="p-1.5 rounded bg-[#17171C] hover:bg-[#22222A] border border-[#282830] text-[#E6C667] cursor-pointer"
                          >
                            <Barcode className="w-3.5 h-3.5" />
                          </button>
                          {canAdjust && (
                            <>
                              <button
                                type="button"
                                onClick={() => openStockOp(p, 'stock_in')}
                                className="px-2 py-1 rounded bg-emerald-950/70 hover:bg-emerald-900/70 border border-emerald-500/40 text-emerald-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <ArrowDownLeft className="w-3 h-3" /> In
                              </button>
                              <button
                                type="button"
                                onClick={() => openStockOp(p, 'stock_out')}
                                disabled={p.stockCount === 0}
                                className="px-2 py-1 rounded bg-rose-950/70 hover:bg-rose-900/70 disabled:opacity-40 border border-rose-500/40 text-rose-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <ArrowUpRight className="w-3 h-3" /> Out
                              </button>
                              <button
                                type="button"
                                onClick={() => openStockOp(p, 'adjustment')}
                                className="px-2 py-1 rounded bg-amber-950/70 hover:bg-amber-900/70 border border-amber-500/40 text-amber-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3 h-3" /> Adjust
                              </button>
                              <button
                                type="button"
                                onClick={() => openStockOp(p, 'transfer')}
                                className="px-2 py-1 rounded bg-indigo-950/70 hover:bg-indigo-900/70 border border-indigo-500/40 text-indigo-300 text-[10px] font-semibold flex items-center gap-1 cursor-pointer"
                              >
                                <ArrowLeftRight className="w-3 h-3" /> Move
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredStock.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-14 text-center text-xs text-[#9A948A]">
                      No products match the selected filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#141418] border-b border-[#282830] text-[10px] font-mono uppercase tracking-wider text-[#9A948A]">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-3">Product / SKU</th>
                  <th className="py-3 px-3">Type</th>
                  <th className="py-3 px-3 text-center">Qty</th>
                  <th className="py-3 px-3 text-center">Prev → New</th>
                  <th className="py-3 px-3">Location</th>
                  <th className="py-3 px-3">Reason &amp; User</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E1E26]">
                {filteredMovements.map((m) => {
                  const typeKey = (m.movementType || 'transfer').toLowerCase();
                  const badgeCls = MOVEMENT_BADGES[typeKey] || MOVEMENT_BADGES.transfer;
                  const delta = Number(m.quantity ?? 0);
                  return (
                    <tr key={m.id} className="hover:bg-[#141418]/70">
                      <td className="py-3 px-4 font-mono text-[11px] text-[#C8C2B8] whitespace-nowrap">
                        {new Date(m.timestamp).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#FAF7F0]">{m.productName}</div>
                        <div className="text-[10px] font-mono text-[#E6C667]">{m.sku}</div>
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-block text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${badgeCls}`}>
                          {typeKey.replace('_', ' ')}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-3 text-center font-mono font-bold ${
                          delta > 0 ? 'text-emerald-400' : delta < 0 ? 'text-rose-400' : 'text-[#9A948A]'
                        }`}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </td>
                      <td className="py-3 px-3 text-center font-mono text-[11px] text-[#FAF7F0] whitespace-nowrap">
                        {m.previousStock ?? '—'} → <strong>{m.newStock ?? '—'}</strong>
                      </td>
                      <td className="py-3 px-3 text-[11px] text-[#C8C2B8] whitespace-nowrap">
                        {LOCATION_LABELS[m.fromLocation] || m.fromLocation} → {LOCATION_LABELS[m.toLocation] || m.toLocation}
                      </td>
                      <td className="py-3 px-3">
                        <div className="text-[#FAF7F0] text-[11px]">{m.reason}</div>
                        <div className="text-[10px] text-[#9A948A] font-mono">
                          By {m.performedBy}
                          {m.referenceId ? ` · Ref: ${m.referenceId}` : ''}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredMovements.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-xs text-[#9A948A]">
                      No stock movement history recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Stock Operation Modal */}
      {opProduct && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitStockOp}
            className="bg-[#0D0D10] border border-[#D4AF37]/35 rounded-2xl shadow-2xl max-w-md w-full p-5 space-y-4 text-[#FAF7F0]"
          >
            <div className="flex items-center justify-between border-b border-[#282830] pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-[#E6C667] capitalize">
                  {opType.replace('_', ' ')} — {opProduct.sku}
                </h3>
                <p className="text-[11px] text-[#9A948A]">{opProduct.name}</p>
              </div>
              <button type="button" onClick={() => setOpProduct(null)} className="text-[#9A948A] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {opError && (
              <div className="p-2.5 rounded-lg bg-rose-950/70 border border-rose-500/40 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                <span>{opError}</span>
              </div>
            )}

            <div className="bg-[#141418] border border-[#282830] rounded-xl p-3 flex items-center justify-between text-xs font-mono">
              <span className="text-[#9A948A]">Stock Change Preview</span>
              <span>
                {opProduct.stockCount} pcs →{' '}
                <strong className={previewNextStock < 0 ? 'text-rose-400' : 'text-[#E6C667]'}>
                  {previewNextStock} pcs
                </strong>
              </span>
            </div>

            <div className="space-y-3 text-xs">
              {(opType === 'stock_in' || opType === 'stock_out') && (
                <div>
                  <label className="block text-[11px] text-[#C8C2B8] mb-1">
                    Quantity to {opType === 'stock_in' ? 'Add' : 'Deduct'} *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={opQty}
                    onChange={(e) => setOpQty(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg font-mono outline-none"
                  />
                </div>
              )}

              {opType === 'adjustment' && (
                <div>
                  <label className="block text-[11px] text-[#C8C2B8] mb-1">New Verified Stock Count *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={opTargetStock}
                    onChange={(e) => setOpTargetStock(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg font-mono outline-none"
                  />
                </div>
              )}

              {opType === 'transfer' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">New Location</label>
                    <select
                      value={opLocation}
                      onChange={(e) => setOpLocation(e.target.value)}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                    >
                      <option value="main_counter">Main Counter</option>
                      <option value="display_window">Display Window</option>
                      <option value="safe_locker">Safe / Locker</option>
                      <option value="workshop">Workshop</option>
                      <option value="karigar">With Karigar</option>
                      <option value="repair_section">Repair Desk</option>
                      <option value="branch_transfer">Branch Transfer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#C8C2B8] mb-1">Status</label>
                    <select
                      value={opStatus}
                      onChange={(e) => setOpStatus(e.target.value)}
                      className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg outline-none"
                    >
                      <option value="available">Available</option>
                      <option value="reserved">Reserved</option>
                      <option value="with_karigar">With Karigar</option>
                      <option value="under_repair">Under Repair</option>
                      <option value="in_transit">In Transit</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] text-[#C8C2B8] mb-1">Reason (logged permanently) *</label>
                <input
                  required
                  value={opReason}
                  onChange={(e) => setOpReason(e.target.value)}
                  className="w-full px-3 py-2 bg-[#141418] border border-[#282830] focus:border-[#D4AF37] rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#C8C2B8] mb-1">Bill / Transfer Ref (optional)</label>
                <input
                  value={opReference}
                  onChange={(e) => setOpReference(e.target.value)}
                  placeholder="e.g. PUR-2026-041"
                  className="w-full px-3 py-2 bg-[#141418] border border-[#282830] rounded-lg font-mono outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setOpProduct(null)}
                className="px-4 py-2 rounded-lg bg-[#17171C] border border-[#282830] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || previewNextStock < 0}
                className="px-5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E6C667] disabled:bg-[#282830] text-[#050506] text-xs font-bold cursor-pointer"
              >
                {submitting ? 'Updating...' : 'Confirm & Log'}
              </button>
            </div>
          </form>
        </div>
      )}

      {barcodeProduct && (
        <BarcodeLabelModal
          product={barcodeProduct}
          shopName={currentShop?.name || 'New Tehare Jewellers'}
          onClose={() => setBarcodeProduct(null)}
        />
      )}

      {showScanner && (
        <BarcodeScannerModal
          shopId={shopId}
          onProductFound={(prod) => {
            setShowScanner(false);
            if (canAdjust && !prod.isArchived) {
              openStockOp(prod, 'stock_in');
            } else {
              setTab('stock');
              setSearchQuery(prod.sku);
            }
          }}
          onClose={() => setShowScanner(false)}
        />
      )}
    </div>
  );
};
