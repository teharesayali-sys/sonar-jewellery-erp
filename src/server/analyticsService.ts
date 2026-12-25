import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aiAlertStates,
  bookings,
  categories,
  customers,
  expenses,
  inventoryMovements,
  karigarJobs,
  metalRateHistory,
  metalRates,
  oldGoldExchanges,
  products,
  purchases,
  repairs,
  saleReturns,
  sales,
  shops,
  suppliers,
  taxSettings,
} from '../db/schema.ts';
import {
  computeFineWeight,
  getMetalRateForItem,
  type MetalRatesLike,
} from '../shared/jewelleryMath.ts';

export type ReportType = 'daily' | 'weekly' | 'monthly' | 'inventory' | 'sales' | 'customer';

export interface SmartAlertItem {
  alertKey: string;
  category: 'inventory' | 'sales' | 'bookings' | 'payments' | 'karigar' | 'suppliers' | 'returns';
  severity: 'high' | 'medium' | 'info';
  title: string;
  whatHappened: string;
  whyItMatters: string;
  recommendedAction: string;
  metricValue: string;
  status: 'active' | 'reviewed' | 'dismissed';
  actionedByName?: string | null;
  actionedAt?: string | null;
}

export interface MetalCategoryMetric {
  key: string;
  label: string;
  skuCount: number;
  availablePieces: number;
  reservedPieces: number;
  soldPieces: number;
  netWeightGrams: number;
  fineWeightGrams: number;
  bullionValuation: number;
  sellingValuation: number;
  costValuation: number | null;
  monthlyUnitsSold: number;
  monthlyRevenue: number | null;
  allTimeRevenue: number | null;
}

export interface ProductVelocityItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  metalType: string;
  purity: string;
  netWeight: number;
  fineWeight: number;
  stockCount: number;
  status: string;
  sellingPrice: number;
  unitsSold30d: number;
  unitsSoldTotal: number;
  revenueTotal: number | null;
  lastMovedAt: string;
  daysSinceMovement: number;
  ageBucket: '0-30d' | '31-60d' | '61-90d' | '>90d';
}

export interface ShopIntelligenceBundle {
  generatedAt: string;
  shop: {
    id: string;
    name: string;
    city: string;
    state: string;
  };
  roleScope: {
    role: string;
    canViewFinancials: boolean;
    canViewCostsAndProfit: boolean;
    canViewCustomers: boolean;
    canViewKarigar: boolean;
    canManageAlerts: boolean;
  };
  metalRates: MetalRatesLike & { updatedAt: string };
  overview: {
    totalCatalogSkus: number;
    availablePieces: number;
    reservedPieces: number;
    totalGrossWeightGrams: number;
    totalNetWeightGrams: number;
    totalFineWeightGrams: number;
    liveBullionValuation: number;
    catalogSellingValuation: number;
    catalogCostValuation: number | null;
    completedBillsTotal: number;
    completedRevenueTotal: number | null;
    averageBillValue: number | null;
    todayRevenue: number | null;
    todayBills: number;
    thisMonthRevenue: number | null;
    thisMonthBills: number;
    lastMonthRevenue: number | null;
    lastMonthBills: number;
    monthOverMonthChangePct: number | null;
    makingChargesEarned: number | null;
    gstCollectedTotal: number | null;
    outstandingReceivables: number | null;
    totalExpensesRecorded: number | null;
    supplierOutstandingPayables: number | null;
    pendingBookingsCount: number;
    activeRepairsCount: number;
    oldGoldExchangeCount: number;
    oldGoldFineGrams: number;
    oldGoldApprovedValue: number | null;
    activeKarigarJobsCount: number | null;
    karigarAnomalyCount: number | null;
  };
  inventoryIntelligence: {
    metalBreakdown: MetalCategoryMetric[];
    fastMovingProducts: ProductVelocityItem[];
    slowMovingProducts: ProductVelocityItem[];
    zeroRecentSalesCount: number;
    lowStockShortages: Array<{
      id: string;
      sku: string;
      name: string;
      category: string;
      purity: string;
      stockCount: number;
      status: string;
      reason: string;
    }>;
    unusualMovements: Array<{
      id: string;
      type: 'movement' | 'return' | 'karigar_variance';
      title: string;
      details: string;
      timestamp: string;
      severity: 'high' | 'medium';
    }>;
    valuationTrend: {
      hasEnoughHistory: boolean;
      note: string;
      points: Array<{
        date: string;
        gold22kRate: number;
        silver925Rate: number;
        estimatedStockMetalValue: number;
      }>;
    };
    replenishmentAdvice: Array<{
      category: string;
      label: string;
      priority: 'High' | 'Medium' | 'Low';
      availableCount: number;
      recentSoldCount: number;
      reason: string;
      advisoryAction: string;
    }>;
  };
  salesForecasting: {
    forecastStatus: 'insufficient_history' | 'preliminary' | 'ready';
    confidenceLabel: string;
    explanation: string;
    dataPointsSummary: {
      completedBills: number;
      distinctSaleDays: number;
      historySpanDays: number;
      monthsWithSales: number;
    };
    periodComparison: {
      thisMonthLabel: string;
      thisMonthRevenue: number | null;
      thisMonthBills: number;
      lastMonthLabel: string;
      lastMonthRevenue: number | null;
      lastMonthBills: number;
      monthChangePct: number | null;
      last7DaysRevenue: number | null;
      last7DaysBills: number;
      prior7DaysRevenue: number | null;
      prior7DaysBills: number;
      weekChangePct: number | null;
    };
    dailySeries14d: Array<{
      date: string;
      label: string;
      revenue: number;
      bills: number;
    }>;
    monthlySeries6m: Array<{
      monthKey: string;
      label: string;
      revenue: number;
      bills: number;
    }>;
    categoryPerformance: Array<{
      category: string;
      label: string;
      unitsSold: number;
      revenue: number | null;
      sharePct: number;
    }>;
    projectedNext30DaysRevenue: number | null;
    projectedNext7DaysRevenue: number | null;
    seasonalityNote: string;
  };
  customerIntelligence: {
    restricted: boolean;
    totalCustomers: number;
    repeatCustomersCount: number;
    oneTimeBuyersCount: number;
    unbilledLeadsCount: number;
    repeatRatePct: number;
    averageCustomerLifetimeValue: number | null;
    popularCategories: Array<{ category: string; customerCount: number; purchaseCount: number }>;
    inactiveCustomers: Array<{
      id: string;
      name: string;
      phone: string;
      preferredCategory: string;
      orderCount: number;
      totalPurchases: number | null;
      daysInactive: number;
      suggestion: string;
    }>;
    topPatrons: Array<{
      id: string;
      name: string;
      phone: string;
      preferredCategory: string;
      orderCount: number;
      totalPurchases: number | null;
      lastPurchaseDate: string | null;
    }>;
    engagementSuggestions: string[];
  };
  alerts: SmartAlertItem[];
  recommendations: Array<{
    id: string;
    domain: string;
    title: string;
    summary: string;
    action: string;
    confidence: 'Verified Shop Fact' | 'Statistical Estimate' | 'Insufficient Data';
  }>;
}

const DEFAULT_RATES: MetalRatesLike = {
  gold24k: 7480,
  gold22k: 6857,
  gold18k: 5610,
  gold14k: 4363,
  silver999: 94,
  silver925: 87,
  platinum950: 3150,
};

function formatCategoryLabel(slug: string): string {
  const s = (slug || 'other').toLowerCase().trim();
  const map: Record<string, string> = {
    gold: 'Gold Jewellery',
    silver: 'Silver Articles & Jewellery',
    diamond: 'Diamond Jewellery',
    platinum: 'Platinum',
    gemstone: 'Gemstone Jewellery',
    bridal: 'Bridal Sets',
    coins: 'Bullion & Coins',
    one_gram: '1-Gram & Fashion',
    imitation: 'Imitation Jewellery',
    accessories: 'Jewellery Accessories',
  };
  return map[s] || s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function getMetalGroup(metalType?: string | null, category?: string | null): string {
  const m = (metalType || category || 'gold').toLowerCase().trim();
  if (m === 'bridal' || m === 'coins' || m === 'gold') return 'gold';
  return m || 'other';
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) {
    return current > 0 ? 100 : null;
  }
  return round2(((current - previous) / previous) * 100);
}

export async function getShopIntelligence(shopId: string, userRole: string): Promise<ShopIntelligenceBundle> {
  const now = new Date();
  const canViewFinancials = ['owner', 'manager', 'ca', 'platform_admin'].includes(userRole);
  const canViewCostsAndProfit = ['owner', 'manager', 'ca', 'platform_admin'].includes(userRole);
  const canViewCustomers = userRole !== 'ca';
  const canViewKarigar = ['owner', 'manager', 'platform_admin'].includes(userRole);
  const canManageAlerts = ['owner', 'manager', 'platform_admin'].includes(userRole);

  const [
    [shop],
    [ratesRow],
    rateHistoryRows,
    productRows,
    movementRows,
    saleRows,
    returnRows,
    bookingRows,
    customerRows,
    supplierRows,
    purchaseRows,
    exchangeRows,
    karigarJobRows,
    repairRows,
    expenseRows,
    alertStateRows,
    _categoryRows,
    _taxRow,
  ] = await Promise.all([
    db.select().from(shops).where(eq(shops.id, shopId)).limit(1),
    db.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1),
    db
      .select()
      .from(metalRateHistory)
      .where(eq(metalRateHistory.shopId, shopId))
      .orderBy(desc(metalRateHistory.recordedAt))
      .limit(15),
    db.select().from(products).where(eq(products.shopId, shopId)),
    db
      .select()
      .from(inventoryMovements)
      .where(eq(inventoryMovements.shopId, shopId))
      .orderBy(desc(inventoryMovements.timestamp))
      .limit(120),
    db.select().from(sales).where(eq(sales.shopId, shopId)).orderBy(desc(sales.date)),
    db.select().from(saleReturns).where(eq(saleReturns.shopId, shopId)).orderBy(desc(saleReturns.createdAt)),
    canViewCustomers ? db.select().from(bookings).where(eq(bookings.shopId, shopId)) : Promise.resolve([]),
    canViewCustomers ? db.select().from(customers).where(eq(customers.shopId, shopId)) : Promise.resolve([]),
    canViewFinancials ? db.select().from(suppliers).where(eq(suppliers.shopId, shopId)) : Promise.resolve([]),
    canViewFinancials ? db.select().from(purchases).where(eq(purchases.shopId, shopId)) : Promise.resolve([]),
    db.select().from(oldGoldExchanges).where(eq(oldGoldExchanges.shopId, shopId)),
    canViewKarigar ? db.select().from(karigarJobs).where(eq(karigarJobs.shopId, shopId)) : Promise.resolve([]),
    canViewCustomers ? db.select().from(repairs).where(eq(repairs.shopId, shopId)) : Promise.resolve([]),
    canViewFinancials ? db.select().from(expenses).where(eq(expenses.shopId, shopId)) : Promise.resolve([]),
    db.select().from(aiAlertStates).where(eq(aiAlertStates.shopId, shopId)),
    db.select().from(categories).where(eq(categories.shopId, shopId)),
    db.select().from(taxSettings).where(eq(taxSettings.shopId, shopId)).limit(1),
  ]);

  const liveRates: MetalRatesLike & { updatedAt: string } = ratesRow
    ? {
        gold24k: Number(ratesRow.gold24k) || DEFAULT_RATES.gold24k,
        gold22k: Number(ratesRow.gold22k) || DEFAULT_RATES.gold22k,
        gold18k: Number(ratesRow.gold18k) || DEFAULT_RATES.gold18k,
        gold14k: Number(ratesRow.gold14k) || DEFAULT_RATES.gold14k,
        silver999: Number(ratesRow.silver999) || DEFAULT_RATES.silver999,
        silver925: Number(ratesRow.silver925) || DEFAULT_RATES.silver925,
        platinum950: Number(ratesRow.platinum950) || DEFAULT_RATES.platinum950,
        updatedAt: ratesRow.updatedAt ? new Date(ratesRow.updatedAt).toISOString() : now.toISOString(),
      }
    : { ...DEFAULT_RATES, updatedAt: now.toISOString() };

  const completedSales = saleRows.filter((s) => !s.saleStatus || s.saleStatus === 'completed');

  // Time boundaries (UTC-consistent calendar + IST friendly YYYY-MM-DD)
  const todayIso = now.toISOString().slice(0, 10);
  const currentMonthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
  const prevMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const prevMonthKey = `${prevMonthDate.getUTCFullYear()}-${String(prevMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;
  const msDay = 24 * 60 * 60 * 1000;
  const start7d = new Date(now.getTime() - 7 * msDay);
  const start14d = new Date(now.getTime() - 14 * msDay);
  const start30d = new Date(now.getTime() - 30 * msDay);

  // Sales Metrics & Item Velocity Aggregation
  let completedRevenueTotal = 0;
  let todayRevenue = 0;
  let todayBills = 0;
  let thisMonthRevenue = 0;
  let thisMonthBills = 0;
  let lastMonthRevenue = 0;
  let lastMonthBills = 0;
  let last7DaysRevenue = 0;
  let last7DaysBills = 0;
  let prior7DaysRevenue = 0;
  let prior7DaysBills = 0;
  let makingChargesEarned = 0;
  let gstCollectedTotal = 0;
  let outstandingReceivables = 0;

  const productVelocityMap = new Map<
    string,
    { unitsTotal: number; units30d: number; revenueTotal: number; lastSoldAt: Date | null }
  >();
  const categorySalesMap = new Map<
    string,
    { unitsSold: number; revenue: number; monthUnits: number; monthRevenue: number }
  >();
  const distinctSaleDaySet = new Set<string>();
  const distinctMonthSet = new Set<string>();
  const dailyBucketMap = new Map<string, { revenue: number; bills: number }>();
  const monthlyBucketMap = new Map<string, { revenue: number; bills: number }>();

  for (let i = 13; i >= 0; i--) {
    const d = new Date(now.getTime() - i * msDay);
    dailyBucketMap.set(d.toISOString().slice(0, 10), { revenue: 0, bills: 0 });
  }
  for (let i = 5; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const mk = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    monthlyBucketMap.set(mk, { revenue: 0, bills: 0 });
  }

  let earliestSaleDate: Date | null = null;
  let latestSaleDate: Date | null = null;

  for (const s of completedSales) {
    const saleDate = new Date(s.date);
    const dayKey = saleDate.toISOString().slice(0, 10);
    const monthKey = `${saleDate.getUTCFullYear()}-${String(saleDate.getUTCMonth() + 1).padStart(2, '0')}`;
    const grand = Number(s.grandTotal) || 0;

    if (!earliestSaleDate || saleDate < earliestSaleDate) earliestSaleDate = saleDate;
    if (!latestSaleDate || saleDate > latestSaleDate) latestSaleDate = saleDate;

    distinctSaleDaySet.add(dayKey);
    distinctMonthSet.add(monthKey);

    completedRevenueTotal += grand;
    makingChargesEarned += Number(s.makingChargesTotal) || 0;
    gstCollectedTotal += Number(s.gstTotal) || 0;
    outstandingReceivables += Number(s.balanceDue) || 0;

    if (dayKey === todayIso) {
      todayRevenue += grand;
      todayBills += 1;
    }
    if (monthKey === currentMonthKey) {
      thisMonthRevenue += grand;
      thisMonthBills += 1;
    } else if (monthKey === prevMonthKey) {
      lastMonthRevenue += grand;
      lastMonthBills += 1;
    }

    if (saleDate >= start7d) {
      last7DaysRevenue += grand;
      last7DaysBills += 1;
    } else if (saleDate >= start14d) {
      prior7DaysRevenue += grand;
      prior7DaysBills += 1;
    }

    if (dailyBucketMap.has(dayKey)) {
      const b = dailyBucketMap.get(dayKey)!;
      b.revenue += grand;
      b.bills += 1;
    }
    if (monthlyBucketMap.has(monthKey)) {
      const m = monthlyBucketMap.get(monthKey)!;
      m.revenue += grand;
      m.bills += 1;
    }

    const items = Array.isArray(s.items) ? (s.items as any[]) : [];
    for (const it of items) {
      const pid = String(it.productId || '');
      const qty = Math.max(1, Number(it.quantity) || 1);
      const itemRev = Number(it.totalAmount ?? it.totalPrice ?? it.taxableAmount ?? 0);
      const cat = String(it.category || 'gold').toLowerCase();

      if (pid) {
        const cur = productVelocityMap.get(pid) || {
          unitsTotal: 0,
          units30d: 0,
          revenueTotal: 0,
          lastSoldAt: null,
        };
        cur.unitsTotal += qty;
        if (saleDate >= start30d) cur.units30d += qty;
        cur.revenueTotal += itemRev;
        if (!cur.lastSoldAt || saleDate > cur.lastSoldAt) cur.lastSoldAt = saleDate;
        productVelocityMap.set(pid, cur);
      }

      const catEntry = categorySalesMap.get(cat) || {
        unitsSold: 0,
        revenue: 0,
        monthUnits: 0,
        monthRevenue: 0,
      };
      catEntry.unitsSold += qty;
      catEntry.revenue += itemRev;
      if (monthKey === currentMonthKey) {
        catEntry.monthUnits += qty;
        catEntry.monthRevenue += itemRev;
      }
      categorySalesMap.set(cat, catEntry);
    }
  }

  // Inventory & Metal Breakdown Computation
  let availablePieces = 0;
  let reservedPieces = 0;
  let totalGrossWeightGrams = 0;
  let totalNetWeightGrams = 0;
  let totalFineWeightGrams = 0;
  let liveBullionValuation = 0;
  let catalogSellingValuation = 0;
  let catalogCostValuation = 0;

  const metalBuckets = new Map<string, MetalCategoryMetric>();
  const productVelocities: ProductVelocityItem[] = [];
  const lowStockShortages: ShopIntelligenceBundle['inventoryIntelligence']['lowStockShortages'] = [];

  for (const p of productRows) {
    const qty = Math.max(0, Number(p.stockCount) || 0);
    const activeQty = p.status === 'available' || p.status === 'reserved' ? qty : 0;
    const catKey = (p.category || p.metalType || 'gold').toLowerCase().trim();
    const fineW =
      Number(p.fineWeight) > 0
        ? Number(p.fineWeight)
        : computeFineWeight(Number(p.netWeight) || 0, p.purity, p.metalType || p.category);
    const ratePerGram = getMetalRateForItem(p.category, p.purity, liveRates, p.metalType);
    const bullionUnitVal = Math.round((Number(p.netWeight) || 0) * ratePerGram);

    if (p.status === 'available') {
      availablePieces += qty;
    } else if (p.status === 'reserved') {
      reservedPieces += qty;
    }

    if (p.status === 'available' || p.status === 'reserved') {
      totalGrossWeightGrams += (Number(p.grossWeight) || 0) * qty;
      totalNetWeightGrams += (Number(p.netWeight) || 0) * qty;
      totalFineWeightGrams += fineW * qty;
      liveBullionValuation += bullionUnitVal * qty;
      catalogSellingValuation += (Number(p.sellingPrice) || 0) * qty;
      catalogCostValuation += (Number(p.purchaseCost) || 0) * qty;
    }

    if (!metalBuckets.has(catKey)) {
      const catSales = categorySalesMap.get(catKey);
      metalBuckets.set(catKey, {
        key: catKey,
        label: formatCategoryLabel(catKey),
        skuCount: 0,
        availablePieces: 0,
        reservedPieces: 0,
        soldPieces: catSales?.unitsSold || 0,
        netWeightGrams: 0,
        fineWeightGrams: 0,
        bullionValuation: 0,
        sellingValuation: 0,
        costValuation: canViewCostsAndProfit ? 0 : null,
        monthlyUnitsSold: catSales?.monthUnits || 0,
        monthlyRevenue: canViewFinancials ? Math.round(catSales?.monthRevenue || 0) : null,
        allTimeRevenue: canViewFinancials ? Math.round(catSales?.revenue || 0) : null,
      });
    }

    const bucket = metalBuckets.get(catKey)!;
    bucket.skuCount += 1;
    if (p.status === 'available') bucket.availablePieces += qty;
    if (p.status === 'reserved') bucket.reservedPieces += qty;
    if (p.status === 'available' || p.status === 'reserved') {
      bucket.netWeightGrams = round2(bucket.netWeightGrams + (Number(p.netWeight) || 0) * activeQty);
      bucket.fineWeightGrams = round2(bucket.fineWeightGrams + fineW * activeQty);
      bucket.bullionValuation += bullionUnitVal * activeQty;
      bucket.sellingValuation += (Number(p.sellingPrice) || 0) * activeQty;
      if (canViewCostsAndProfit && bucket.costValuation !== null) {
        bucket.costValuation += (Number(p.purchaseCost) || 0) * activeQty;
      }
    }

    const vel = productVelocityMap.get(p.id);
    const refDate = new Date(p.lastMovedAt || p.createdAt || now);
    const daysSinceMove = Math.max(0, Math.floor((now.getTime() - refDate.getTime()) / msDay));
    const ageBucket: ProductVelocityItem['ageBucket'] =
      daysSinceMove > 90 ? '>90d' : daysSinceMove > 60 ? '61-90d' : daysSinceMove > 30 ? '31-60d' : '0-30d';

    productVelocities.push({
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category,
      metalType: p.metalType,
      purity: p.purity,
      netWeight: Number(p.netWeight) || 0,
      fineWeight: fineW,
      stockCount: qty,
      status: p.status,
      sellingPrice: Number(p.sellingPrice) || 0,
      unitsSold30d: vel?.units30d || 0,
      unitsSoldTotal: vel?.unitsTotal || 0,
      revenueTotal: canViewFinancials ? Math.round(vel?.revenueTotal || 0) : null,
      lastMovedAt: refDate.toISOString(),
      daysSinceMovement: daysSinceMove,
      ageBucket,
    });

    // Low-stock / shortage detection for bulk SKUs (coins, one_gram, imitation, accessories) or out-of-stock active items
    const isBulkSku = ['coins', 'one_gram', 'imitation', 'accessories'].includes(catKey);
    if (p.status === 'available' && isBulkSku && qty <= 2) {
      lowStockShortages.push({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        purity: p.purity,
        stockCount: qty,
        status: p.status,
        reason: `Only ${qty} unit(s) remaining in high-turnover ${formatCategoryLabel(catKey)} stock.`,
      });
    } else if (p.status === 'sold' && (vel?.unitsTotal || 0) >= 1 && qty === 0 && isBulkSku) {
      lowStockShortages.push({
        id: p.id,
        sku: p.sku,
        name: p.name,
        category: p.category,
        purity: p.purity,
        stockCount: 0,
        status: p.status,
        reason: `Sold out (${vel?.unitsTotal} unit(s) sold); zero balance remaining.`,
      });
    }
  }

  // Ensure categories that only had sales (even if 0 current stock) appear in metalBreakdown
  for (const [catKey, cs] of categorySalesMap.entries()) {
    if (!metalBuckets.has(catKey)) {
      metalBuckets.set(catKey, {
        key: catKey,
        label: formatCategoryLabel(catKey),
        skuCount: 0,
        availablePieces: 0,
        reservedPieces: 0,
        soldPieces: cs.unitsSold,
        netWeightGrams: 0,
        fineWeightGrams: 0,
        bullionValuation: 0,
        sellingValuation: 0,
        costValuation: canViewCostsAndProfit ? 0 : null,
        monthlyUnitsSold: cs.monthUnits,
        monthlyRevenue: canViewFinancials ? Math.round(cs.monthRevenue) : null,
        allTimeRevenue: canViewFinancials ? Math.round(cs.revenue) : null,
      });
    }
  }

  const metalBreakdown = Array.from(metalBuckets.values()).sort(
    (a, b) => b.sellingValuation + (b.allTimeRevenue || 0) - (a.sellingValuation + (a.allTimeRevenue || 0))
  );

  // Also flag category-level shortage when available count <= 1 in an active selling category
  for (const cat of metalBreakdown) {
    if (cat.availablePieces <= 1 && cat.soldPieces > 0) {
      const alreadyListed = lowStockShortages.some((s) => s.category.toLowerCase() === cat.key);
      if (!alreadyListed) {
        lowStockShortages.push({
          id: `cat_short_${cat.key}`,
          sku: `CAT-${cat.key.toUpperCase()}`,
          name: `${cat.label} Showcase Stock`,
          category: cat.key,
          purity: 'Mixed',
          stockCount: cat.availablePieces,
          status: cat.availablePieces === 0 ? 'sold' : 'available',
          reason: `Only ${cat.availablePieces} available item(s) left in ${cat.label} despite ${cat.soldPieces} recorded sale(s).`,
        });
      }
    }
  }

  const fastMovingProducts = productVelocities
    .filter((p) => p.unitsSoldTotal > 0)
    .sort((a, b) => b.unitsSold30d - a.unitsSold30d || b.unitsSoldTotal - a.unitsSoldTotal)
    .slice(0, 8);

  const slowMovingProducts = productVelocities
    .filter((p) => p.status === 'available' && p.stockCount > 0 && p.unitsSold30d === 0)
    .sort((a, b) => b.daysSinceMovement - a.daysSinceMovement)
    .slice(0, 12);

  const zeroRecentSalesCount = productVelocities.filter(
    (p) => p.status === 'available' && p.stockCount > 0 && p.unitsSold30d === 0
  ).length;

  // Unusual Stock Movement Detection
  const unusualMovements: ShopIntelligenceBundle['inventoryIntelligence']['unusualMovements'] = [];
  const productMoveCounts = new Map<string, { name: string; sku: string; count: number; latestTs: Date }>();

  for (const mv of movementRows) {
    const ts = new Date(mv.timestamp);
    const daysAgo = (now.getTime() - ts.getTime()) / msDay;
    const reasonLower = (mv.reason || '').toLowerCase();
    if (
      mv.toStatus === 'damaged' ||
      reasonLower.includes('damage') ||
      reasonLower.includes('loss') ||
      reasonLower.includes('shortage') ||
      reasonLower.includes('missing') ||
      reasonLower.includes('manual audit')
    ) {
      unusualMovements.push({
        id: mv.id,
        type: 'movement',
        title: `Status/Audit Flag: ${mv.productName} (${mv.sku})`,
        details: `${mv.fromLocation} -> ${mv.toLocation} (${mv.fromStatus} -> ${mv.toStatus}). Reason: ${mv.reason}`,
        timestamp: ts.toISOString(),
        severity: mv.toStatus === 'damaged' || reasonLower.includes('missing') ? 'high' : 'medium',
      });
    }
    if (daysAgo <= 14) {
      const cur = productMoveCounts.get(mv.productId) || {
        name: mv.productName,
        sku: mv.sku,
        count: 0,
        latestTs: ts,
      };
      cur.count += 1;
      if (ts > cur.latestTs) cur.latestTs = ts;
      productMoveCounts.set(mv.productId, cur);
    }
  }

  for (const [pid, info] of productMoveCounts.entries()) {
    if (info.count >= 3) {
      unusualMovements.push({
        id: `freq_${pid}`,
        type: 'movement',
        title: `Frequent Transfers: ${info.name} (${info.sku})`,
        details: `Moved ${info.count} times in the last 14 days — verify physical tray count.`,
        timestamp: info.latestTs.toISOString(),
        severity: 'medium',
      });
    }
  }

  for (const ret of returnRows.slice(0, 5)) {
    unusualMovements.push({
      id: ret.id,
      type: 'return',
      title: `Sale ${ret.returnType === 'cancellation' ? 'Cancellation' : 'Return'}`,
      details: `${ret.reason} (Processed by ${ret.processedByName})`,
      timestamp: new Date(ret.createdAt).toISOString(),
      severity: 'medium',
    });
  }

  if (canViewKarigar) {
    for (const job of karigarJobRows.filter((j) => j.hasAnomaly || (j.weightVariance && Math.abs(j.weightVariance) > 0.5))) {
      unusualMovements.push({
        id: job.id,
        type: 'karigar_variance',
        title: `Karigar Metal Variance: ${job.jobOrderNumber}`,
        details: `${job.designName} (${job.karigarName}): Issued ${job.issuedMetalWeight}g, Variance ${job.weightVariance ?? 0}g.`,
        timestamp: new Date(job.completedAt || job.startedAt).toISOString(),
        severity: 'high',
      });
    }
  }

  // Inventory Valuation Trend based on recorded metalRateHistory
  const heldGoldEquivGrams = metalBreakdown
    .filter((m) => getMetalGroup(m.key) === 'gold')
    .reduce((acc, m) => acc + m.fineWeightGrams / 0.916, 0);
  const heldSilverGrams = metalBreakdown
    .filter((m) => getMetalGroup(m.key) === 'silver')
    .reduce((acc, m) => acc + m.netWeightGrams, 0);

  const sortedHistory = [...rateHistoryRows].sort(
    (a, b) => new Date(a.recordedAt).getTime() - new Date(b.recordedAt).getTime()
  );
  const valuationPoints = sortedHistory.map((h) => ({
    date: new Date(h.recordedAt).toISOString().slice(0, 10),
    gold22kRate: Number(h.gold22k) || liveRates.gold22k,
    silver925Rate: Number(h.silver925) || liveRates.silver925,
    estimatedStockMetalValue: Math.round(
      heldGoldEquivGrams * (Number(h.gold22k) || liveRates.gold22k) +
        heldSilverGrams * (Number(h.silver925) || liveRates.silver925)
    ),
  }));
  if (valuationPoints.length === 0 || valuationPoints[valuationPoints.length - 1].date !== todayIso) {
    valuationPoints.push({
      date: todayIso,
      gold22kRate: liveRates.gold22k,
      silver925Rate: liveRates.silver925,
      estimatedStockMetalValue: Math.round(liveBullionValuation),
    });
  }

  // Replenishment Advice (Advisory only — never mutates stock or creates orders)
  const replenishmentAdvice: ShopIntelligenceBundle['inventoryIntelligence']['replenishmentAdvice'] = metalBreakdown
    .filter((cat) => cat.availablePieces <= 2 || cat.soldPieces > 0)
    .slice(0, 6)
    .map((cat) => {
      const highNeed = cat.availablePieces <= 1 && cat.soldPieces > 0;
      const medNeed = cat.availablePieces <= 2;
      return {
        category: cat.key,
        label: cat.label,
        priority: highNeed ? 'High' : medNeed ? 'Medium' : 'Low',
        availableCount: cat.availablePieces,
        recentSoldCount: cat.soldPieces,
        reason: highNeed
          ? `${cat.label} has ${cat.availablePieces} available unit(s) left with ${cat.soldPieces} completed sale(s).`
          : `${cat.label} currently holds ${cat.availablePieces} unit(s) across ${cat.skuCount} SKU(s).`,
        advisoryAction: highNeed
          ? `Review ${cat.label} designs with suppliers or assign a fresh karigar batch (advisory only).`
          : `Maintain current counter mix and monitor weekly movement.`,
      };
    });

  // Sales Forecasting & Honesty Gating
  const completedBillsCount = completedSales.length;
  const distinctSaleDays = distinctSaleDaySet.size;
  const historySpanDays =
    earliestSaleDate && latestSaleDate
      ? Math.max(1, Math.ceil((latestSaleDate.getTime() - earliestSaleDate.getTime()) / msDay) + 1)
      : 0;
  const monthsWithSales = distinctMonthSet.size;

  let forecastStatus: 'insufficient_history' | 'preliminary' | 'ready' = 'insufficient_history';
  let confidenceLabel = 'Insufficient Historical Data';
  let explanation = '';
  let projectedNext30DaysRevenue: number | null = null;
  let projectedNext7DaysRevenue: number | null = null;
  let seasonalityNote = 'Multi-month seasonal festival analysis requires at least 4 months of completed billing records.';

  if (completedBillsCount < 5 || distinctSaleDays < 4 || historySpanDays < 7) {
    forecastStatus = 'insufficient_history';
    confidenceLabel = 'Insufficient Historical Data';
    explanation = `Only ${completedBillsCount} completed bill(s) recorded across ${distinctSaleDays} active day(s). Reliable trend forecasting requires at least 5 completed bills spanning 7+ days (and 60+ days for seasonal accuracy). No fabricated ML numbers are shown.`;
  } else if (completedBillsCount < 15 || historySpanDays < 21) {
    forecastStatus = 'preliminary';
    confidenceLabel = 'Preliminary (Statistical Estimate)';
    const avgDaily = completedRevenueTotal / Math.max(1, historySpanDays);
    projectedNext7DaysRevenue = canViewFinancials ? Math.round(avgDaily * 7) : null;
    projectedNext30DaysRevenue = canViewFinancials ? Math.round(avgDaily * 30) : null;
    explanation = `Calculated using average daily sales across ${completedBillsCount} bills over ${historySpanDays} days. Treat as a preliminary statistical baseline until 3+ weeks and 15+ invoices accumulate.`;
  } else {
    forecastStatus = 'ready';
    confidenceLabel = historySpanDays >= 60 ? 'High (Multi-Month Trend)' : 'Medium (Statistical Trend)';
    // Linear trend blend using recent 14 days vs overall daily run-rate
    const recentRunRate = last7DaysRevenue > 0 ? (last7DaysRevenue + prior7DaysRevenue) / 14 : completedRevenueTotal / historySpanDays;
    const baselineRate = completedRevenueTotal / historySpanDays;
    const blendedDaily = recentRunRate * 0.65 + baselineRate * 0.35;
    projectedNext7DaysRevenue = canViewFinancials ? Math.round(blendedDaily * 7) : null;
    projectedNext30DaysRevenue = canViewFinancials ? Math.round(blendedDaily * 30) : null;
    explanation = `Estimated from ${completedBillsCount} completed bills spanning ${historySpanDays} days (${distinctSaleDays} active billing days), blending 14-day velocity with historical baseline.`;
    if (monthsWithSales >= 4) {
      seasonalityNote = `Seasonal monthly distribution observed across ${monthsWithSales} recorded months.`;
    }
  }

  const dailySeries14d = Array.from(dailyBucketMap.entries()).map(([date, val]) => ({
    date,
    label: date.slice(5),
    revenue: canViewFinancials ? Math.round(val.revenue) : 0,
    bills: val.bills,
  }));

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlySeries6m = Array.from(monthlyBucketMap.entries()).map(([monthKey, val]) => {
    const [yr, mo] = monthKey.split('-');
    const lbl = `${monthNames[Math.max(0, Number(mo) - 1)]} ${yr.slice(2)}`;
    return {
      monthKey,
      label: lbl,
      revenue: canViewFinancials ? Math.round(val.revenue) : 0,
      bills: val.bills,
    };
  });

  const totalCategoryRev = Array.from(categorySalesMap.values()).reduce((s, v) => s + v.revenue, 0);
  const categoryPerformance = Array.from(categorySalesMap.entries())
    .map(([cat, v]) => ({
      category: cat,
      label: formatCategoryLabel(cat),
      unitsSold: v.unitsSold,
      revenue: canViewFinancials ? Math.round(v.revenue) : null,
      sharePct: totalCategoryRev > 0 ? round2((v.revenue / totalCategoryRev) * 100) : 0,
    }))
    .sort((a, b) => (b.revenue ?? b.unitsSold) - (a.revenue ?? a.unitsSold));

  // Customer Intelligence (redacted cleanly for CA role)
  let customerIntelligence: ShopIntelligenceBundle['customerIntelligence'];
  if (!canViewCustomers) {
    customerIntelligence = {
      restricted: true,
      totalCustomers: 0,
      repeatCustomersCount: 0,
      oneTimeBuyersCount: 0,
      unbilledLeadsCount: 0,
      repeatRatePct: 0,
      averageCustomerLifetimeValue: null,
      popularCategories: [],
      inactiveCustomers: [],
      topPatrons: [],
      engagementSuggestions: [],
    };
  } else {
    const repeatCustomers = customerRows.filter((c) => (Number(c.orderCount) || 0) >= 2);
    const oneTimeBuyers = customerRows.filter((c) => (Number(c.orderCount) || 0) === 1);
    const unbilledLeads = customerRows.filter((c) => (Number(c.orderCount) || 0) === 0);
    const purchasingCustomers = customerRows.filter((c) => (Number(c.orderCount) || 0) > 0);
    const repeatRatePct =
      purchasingCustomers.length > 0 ? round2((repeatCustomers.length / purchasingCustomers.length) * 100) : 0;
    const totalCustValue = customerRows.reduce((acc, c) => acc + (Number(c.totalPurchases) || 0), 0);

    const prefMap = new Map<string, { customerCount: number; purchaseCount: number }>();
    for (const c of customerRows) {
      const cat = (c.preferredCategory || 'gold').toLowerCase();
      const entry = prefMap.get(cat) || { customerCount: 0, purchaseCount: 0 };
      entry.customerCount += 1;
      entry.purchaseCount += Number(c.orderCount) || 0;
      prefMap.set(cat, entry);
    }

    const inactiveCustomers = customerRows
      .filter((c) => {
        if (!c.lastPurchaseDate || (Number(c.orderCount) || 0) === 0) return false;
        const days = Math.floor((now.getTime() - new Date(c.lastPurchaseDate).getTime()) / msDay);
        return days > 60;
      })
      .map((c) => {
        const days = Math.floor((now.getTime() - new Date(c.lastPurchaseDate!).getTime()) / msDay);
        return {
          id: c.id,
          name: c.name,
          phone: c.phone,
          preferredCategory: formatCategoryLabel(c.preferredCategory || 'gold'),
          orderCount: Number(c.orderCount) || 0,
          totalPurchases: canViewFinancials ? Math.round(Number(c.totalPurchases) || 0) : null,
          daysInactive: days,
          suggestion: `Share new ${formatCategoryLabel(c.preferredCategory || 'gold')} showroom arrivals or complimentary ultrasonic cleaning invitation.`,
        };
      })
      .sort((a, b) => b.daysInactive - a.daysInactive)
      .slice(0, 8);

    const topPatrons = [...customerRows]
      .sort((a, b) => (Number(b.totalPurchases) || 0) - (Number(a.totalPurchases) || 0))
      .slice(0, 8)
      .map((c) => ({
        id: c.id,
        name: c.name,
        phone: c.phone,
        preferredCategory: formatCategoryLabel(c.preferredCategory || 'gold'),
        orderCount: Number(c.orderCount) || 0,
        totalPurchases: canViewFinancials ? Math.round(Number(c.totalPurchases) || 0) : null,
        lastPurchaseDate: c.lastPurchaseDate ? new Date(c.lastPurchaseDate).toISOString().slice(0, 10) : null,
      }));

    const engagementSuggestions: string[] = [];
    if (inactiveCustomers.length > 0) {
      engagementSuggestions.push(
        `Re-engage ${inactiveCustomers.length} past buyer(s) who have not visited in 60+ days with an in-store hallmark inspection or exchange check.`
      );
    }
    if (unbilledLeads.length > 0) {
      engagementSuggestions.push(
        `Follow up with ${unbilledLeads.length} registered showroom enquiry contact(s) who have not yet completed a purchase.`
      );
    }
    if (repeatCustomers.length > 0) {
      engagementSuggestions.push(
        `Prioritize VIP preview invitations for your ${repeatCustomers.length} repeat patron(s) ahead of wedding and festive seasons.`
      );
    }
    if (engagementSuggestions.length === 0) {
      engagementSuggestions.push('Capture customer phone numbers and preferred metal categories during billing to unlock repeat-buyer insights.');
    }

    customerIntelligence = {
      restricted: false,
      totalCustomers: customerRows.length,
      repeatCustomersCount: repeatCustomers.length,
      oneTimeBuyersCount: oneTimeBuyers.length,
      unbilledLeadsCount: unbilledLeads.length,
      repeatRatePct,
      averageCustomerLifetimeValue:
        canViewFinancials && purchasingCustomers.length > 0
          ? Math.round(totalCustValue / purchasingCustomers.length)
          : null,
      popularCategories: Array.from(prefMap.entries())
        .map(([cat, v]) => ({ category: formatCategoryLabel(cat), ...v }))
        .sort((a, b) => b.customerCount - a.customerCount),
      inactiveCustomers,
      topPatrons,
      engagementSuggestions,
    };
  }

  // Other Operational Sums
  const pendingBookings = bookingRows.filter((b) =>
    ['requested', 'accepted', 'reserved', 'customer_visiting'].includes(b.status)
  );
  const requestedBookings = bookingRows.filter((b) => b.status === 'requested');
  const activeRepairsCount = repairRows.filter((r) => !['delivered', 'cancelled'].includes(r.status)).length;
  const oldGoldFineGrams = round2(exchangeRows.reduce((acc, e) => acc + (Number(e.fineMetalWeight) || 0), 0));
  const oldGoldApprovedValue = exchangeRows.reduce((acc, e) => acc + (Number(e.approvedValue) || 0), 0);
  const activeKarigarJobsCount = karigarJobRows.filter((j) => !['completed', 'delivered'].includes(j.status)).length;
  const karigarAnomalyCount = karigarJobRows.filter(
    (j) => j.hasAnomaly || (j.weightVariance && Math.abs(j.weightVariance) > 0.5)
  ).length;
  const totalExpensesRecorded = expenseRows.reduce((acc, e) => acc + (Number(e.amount) || 0), 0);
  const supplierOutstandingPayables = supplierRows.reduce(
    (acc, s) => acc + (Number(s.outstandingBalance) || 0),
    0
  );

  // Build Smart Business Alerts with What happened / Why it matters / Recommended action
  const stateMap = new Map(alertStateRows.map((a) => [a.alertKey, a]));
  const rawAlerts: Array<Omit<SmartAlertItem, 'status' | 'actionedByName' | 'actionedAt'>> = [];

  if (lowStockShortages.length > 0) {
    const first = lowStockShortages[0];
    rawAlerts.push({
      alertKey: 'low_stock_shortage',
      category: 'inventory',
      severity: 'high',
      title: `${lowStockShortages.length} Low-Stock / Out-of-Stock Alert(s)`,
      whatHappened: `${first.name} (${first.sku}) and ${Math.max(0, lowStockShortages.length - 1)} other item(s)/categories are at low or zero availability.`,
      whyItMatters: 'Walk-in customers looking for ready-to-buy coins, daily wear, or popular categories may leave empty-handed.',
      recommendedAction: 'Review the Smart Inventory shortages list and schedule supplier restock or karigar production.',
      metricValue: `${lowStockShortages.length} Shortage(s)`,
    });
  }

  const agedOver60 = productVelocities.filter(
    (p) => p.status === 'available' && p.stockCount > 0 && p.daysSinceMovement > 60 && p.unitsSold30d === 0
  );
  if (agedOver60.length > 0) {
    const agedVal = agedOver60.reduce((acc, p) => acc + p.sellingPrice * p.stockCount, 0);
    rawAlerts.push({
      alertKey: 'slow_moving_capital_60d',
      category: 'inventory',
      severity: 'medium',
      title: `${agedOver60.length} Slow-Moving Item(s) Inactive >60 Days`,
      whatHappened: `${agedOver60.length} available jewellery piece(s) worth ₹${Math.round(agedVal).toLocaleString('en-IN')} have had no sale or tray movement in over 60 days.`,
      whyItMatters: 'Capital tied up in stagnant designs reduces cash liquidity for faster-selling 22K chains, rings, and bridal stock.',
      recommendedAction: 'Feature these pieces in storefront highlights, adjust display placement, or evaluate remelting into trending designs.',
      metricValue: `₹${(agedVal / 100000).toFixed(2)}L`,
    });
  }

  if (unusualMovements.length > 0) {
    rawAlerts.push({
      alertKey: 'unusual_stock_movement',
      category: 'returns',
      severity: unusualMovements.some((u) => u.severity === 'high') ? 'high' : 'medium',
      title: `${unusualMovements.length} Unusual Stock / Return Event(s)`,
      whatHappened: `${unusualMovements[0].title}: ${unusualMovements[0].details}`,
      whyItMatters: 'Frequent transfers, damage flags, or cancelled bills require physical reconciliation to prevent inventory shrinkage.',
      recommendedAction: 'Verify the physical locker/tray count and review the Inventory Movement log with floor staff.',
      metricValue: `${unusualMovements.length} Flag(s)`,
    });
  }

  if (canViewFinancials && prior7DaysRevenue > 0) {
    const wkChange = pctChange(last7DaysRevenue, prior7DaysRevenue);
    if (wkChange !== null && wkChange <= -20) {
      rawAlerts.push({
        alertKey: 'sales_drop_weekly',
        category: 'sales',
        severity: 'high',
        title: `Weekly Sales Down ${Math.abs(wkChange)}% vs Prior 7 Days`,
        whatHappened: `Sales in the last 7 days totaled ₹${Math.round(last7DaysRevenue).toLocaleString('en-IN')} compared to ₹${Math.round(prior7DaysRevenue).toLocaleString('en-IN')} in the prior week.`,
        whyItMatters: 'A sudden drop in billing volume can indicate lower showroom footfall or missing fast-selling price bands.',
        recommendedAction: 'Review pending online bookings, follow up with inactive high-value patrons, and check showcase stock levels.',
        metricValue: `${wkChange}%`,
      });
    } else if (wkChange !== null && wkChange >= 25) {
      rawAlerts.push({
        alertKey: 'sales_surge_weekly',
        category: 'sales',
        severity: 'info',
        title: `Weekly Sales Up ${wkChange}% vs Prior 7 Days`,
        whatHappened: `Recent 7-day sales reached ₹${Math.round(last7DaysRevenue).toLocaleString('en-IN')} across ${last7DaysBills} bill(s).`,
        whyItMatters: 'Accelerated demand can deplete fast-moving sizes and hallmark pieces faster than standard reorder cycles.',
        recommendedAction: 'Ensure fast-moving categories shown in Inventory Intelligence have sufficient display stock.',
        metricValue: `+${wkChange}%`,
      });
    }
  }

  if (canViewCustomers && pendingBookings.length > 0) {
    rawAlerts.push({
      alertKey: 'pending_storefront_bookings',
      category: 'bookings',
      severity: requestedBookings.length > 0 ? 'high' : 'medium',
      title: `${pendingBookings.length} Active Showroom Booking(s) Pending`,
      whatHappened: `${requestedBookings.length} new request(s) and ${pendingBookings.length - requestedBookings.length} active reservation(s) await showroom visit or confirmation.`,
      whyItMatters: 'Slow booking confirmation reduces customer conversion during planned showroom visits.',
      recommendedAction: 'Confirm requested bookings promptly and keep reserved pieces tagged on the showcase tray.',
      metricValue: `${pendingBookings.length} Booking(s)`,
    });
  }

  if (canViewFinancials && outstandingReceivables > 0) {
    const dueBillsCount = completedSales.filter((s) => (Number(s.balanceDue) || 0) > 0).length;
    rawAlerts.push({
      alertKey: 'outstanding_customer_dues',
      category: 'payments',
      severity: outstandingReceivables > 100000 ? 'high' : 'medium',
      title: `₹${Math.round(outstandingReceivables).toLocaleString('en-IN')} Pending Customer Dues`,
      whatHappened: `${dueBillsCount} completed invoice(s) carry an unpaid/partial balance totaling ₹${Math.round(outstandingReceivables).toLocaleString('en-IN')}.`,
      whyItMatters: 'Delayed collection increases working capital strain while bullion rates fluctuate.',
      recommendedAction: 'Review partial-payment invoices in POS / Accounting and send polite payment reminders.',
      metricValue: `${dueBillsCount} Invoice(s)`,
    });
  }

  if (canViewKarigar && karigarAnomalyCount > 0) {
    rawAlerts.push({
      alertKey: 'karigar_weight_variance',
      category: 'karigar',
      severity: 'high',
      title: `${karigarAnomalyCount} Karigar Metal Variance Anomaly`,
      whatHappened: `${karigarAnomalyCount} karigar work order(s) exceeded allowed metal wastage tolerance.`,
      whyItMatters: 'Unverified metal variance directly impacts fine gold inventory and making margin.',
      recommendedAction: 'Re-weigh finished piece and scrap recovery before approving karigar labour settlement.',
      metricValue: `${karigarAnomalyCount} Job(s)`,
    });
  }

  if (canViewFinancials && supplierOutstandingPayables > 0) {
    rawAlerts.push({
      alertKey: 'supplier_payables_due',
      category: 'suppliers',
      severity: 'medium',
      title: `₹${Math.round(supplierOutstandingPayables).toLocaleString('en-IN')} Supplier Payables Open`,
      whatHappened: `Supplier ledgers show ₹${Math.round(supplierOutstandingPayables).toLocaleString('en-IN')} in unpaid purchase balances.`,
      whyItMatters: 'Timely supplier settlement keeps bullion credit lines and hallmark sourcing uninterrupted.',
      recommendedAction: 'Schedule supplier payments in Suppliers & Purchases matched to daily collections.',
      metricValue: `₹${(supplierOutstandingPayables / 100000).toFixed(2)}L`,
    });
  }

  const alerts: SmartAlertItem[] = rawAlerts.map((al) => {
    const saved = stateMap.get(al.alertKey);
    const status =
      saved?.status === 'dismissed' || saved?.status === 'reviewed' ? saved.status : 'active';
    return {
      ...al,
      status,
      actionedByName: saved?.actionedByName || null,
      actionedAt: saved?.updatedAt ? new Date(saved.updatedAt).toISOString() : null,
    };
  });

  // Actionable Recommendations Summary
  const recommendations: ShopIntelligenceBundle['recommendations'] = [];
  if (fastMovingProducts.length > 0) {
    recommendations.push({
      id: 'rec_fast_movers',
      domain: 'Merchandising',
      title: `Keep "${fastMovingProducts[0].name}" Line Stocked`,
      summary: `${fastMovingProducts[0].unitsSoldTotal} unit(s) sold — currently your highest-velocity SKU.`,
      action: 'Maintain showcase variants across similar weight bands and purities.',
      confidence: 'Verified Shop Fact',
    });
  }
  if (agedOver60.length > 0) {
    recommendations.push({
      id: 'rec_aged_stock',
      domain: 'Capital Efficiency',
      title: `Unlock Capital in ${agedOver60.length} Slow-Moving Piece(s)`,
      summary: 'Items over 60 days without movement tie up metal value at today’s 22K benchmark.',
      action: 'Promote in Bridal/Festive collections or review remelting feasibility.',
      confidence: 'Verified Shop Fact',
    });
  }
  if (forecastStatus === 'insufficient_history') {
    recommendations.push({
      id: 'rec_data_collection',
      domain: 'Forecasting Readiness',
      title: 'Continue Recording Daily POS Bills for Forecasts',
      summary: explanation,
      action: 'Record all counter sales and bookings through SONAR POS to unlock high-confidence forecasts.',
      confidence: 'Insufficient Data',
    });
  } else {
    recommendations.push({
      id: 'rec_forecast_trend',
      domain: 'Revenue Outlook',
      title: '30-Day Statistical Revenue Projection Available',
      summary: explanation,
      action: 'Align bullion purchases and karigar bench capacity with your 30-day statistical baseline.',
      confidence: 'Statistical Estimate',
    });
  }

  return {
    generatedAt: now.toISOString(),
    shop: {
      id: shop?.id || shopId,
      name: shop?.name || 'Jewellery Shop',
      city: shop?.city || '',
      state: shop?.state || '',
    },
    roleScope: {
      role: userRole,
      canViewFinancials,
      canViewCostsAndProfit,
      canViewCustomers,
      canViewKarigar,
      canManageAlerts,
    },
    metalRates: liveRates,
    overview: {
      totalCatalogSkus: productRows.length,
      availablePieces,
      reservedPieces,
      totalGrossWeightGrams: round2(totalGrossWeightGrams),
      totalNetWeightGrams: round2(totalNetWeightGrams),
      totalFineWeightGrams: round2(totalFineWeightGrams),
      liveBullionValuation: Math.round(liveBullionValuation),
      catalogSellingValuation: Math.round(catalogSellingValuation),
      catalogCostValuation: canViewCostsAndProfit ? Math.round(catalogCostValuation) : null,
      completedBillsTotal: completedSales.length,
      completedRevenueTotal: canViewFinancials ? Math.round(completedRevenueTotal) : null,
      averageBillValue:
        canViewFinancials && completedSales.length > 0
          ? Math.round(completedRevenueTotal / completedSales.length)
          : null,
      todayRevenue: canViewFinancials ? Math.round(todayRevenue) : null,
      todayBills,
      thisMonthRevenue: canViewFinancials ? Math.round(thisMonthRevenue) : null,
      thisMonthBills,
      lastMonthRevenue: canViewFinancials ? Math.round(lastMonthRevenue) : null,
      lastMonthBills,
      monthOverMonthChangePct: canViewFinancials ? pctChange(thisMonthRevenue, lastMonthRevenue) : null,
      makingChargesEarned: canViewFinancials ? Math.round(makingChargesEarned) : null,
      gstCollectedTotal: canViewFinancials ? Math.round(gstCollectedTotal) : null,
      outstandingReceivables: canViewFinancials ? Math.round(outstandingReceivables) : null,
      totalExpensesRecorded: canViewFinancials ? Math.round(totalExpensesRecorded) : null,
      supplierOutstandingPayables: canViewFinancials ? Math.round(supplierOutstandingPayables) : null,
      pendingBookingsCount: pendingBookings.length,
      activeRepairsCount,
      oldGoldExchangeCount: exchangeRows.length,
      oldGoldFineGrams,
      oldGoldApprovedValue: canViewFinancials ? Math.round(oldGoldApprovedValue) : null,
      activeKarigarJobsCount: canViewKarigar ? activeKarigarJobsCount : null,
      karigarAnomalyCount: canViewKarigar ? karigarAnomalyCount : null,
    },
    inventoryIntelligence: {
      metalBreakdown,
      fastMovingProducts,
      slowMovingProducts,
      zeroRecentSalesCount,
      lowStockShortages,
      unusualMovements: unusualMovements.slice(0, 12),
      valuationTrend: {
        hasEnoughHistory: valuationPoints.length >= 2,
        note:
          valuationPoints.length >= 2
            ? `Calculated across ${valuationPoints.length} recorded metal rate snapshots applied to current fine-metal weight.`
            : 'Only 1 metal rate snapshot recorded so far; update daily metal rates to track multi-day stock valuation shifts.',
        points: valuationPoints,
      },
      replenishmentAdvice,
    },
    salesForecasting: {
      forecastStatus,
      confidenceLabel,
      explanation,
      dataPointsSummary: {
        completedBills: completedBillsCount,
        distinctSaleDays,
        historySpanDays,
        monthsWithSales,
      },
      periodComparison: {
        thisMonthLabel: currentMonthKey,
        thisMonthRevenue: canViewFinancials ? Math.round(thisMonthRevenue) : null,
        thisMonthBills,
        lastMonthLabel: prevMonthKey,
        lastMonthRevenue: canViewFinancials ? Math.round(lastMonthRevenue) : null,
        lastMonthBills,
        monthChangePct: canViewFinancials ? pctChange(thisMonthRevenue, lastMonthRevenue) : null,
        last7DaysRevenue: canViewFinancials ? Math.round(last7DaysRevenue) : null,
        last7DaysBills,
        prior7DaysRevenue: canViewFinancials ? Math.round(prior7DaysRevenue) : null,
        prior7DaysBills,
        weekChangePct: canViewFinancials ? pctChange(last7DaysRevenue, prior7DaysRevenue) : null,
      },
      dailySeries14d,
      monthlySeries6m,
      categoryPerformance,
      projectedNext30DaysRevenue,
      projectedNext7DaysRevenue,
      seasonalityNote,
    },
    customerIntelligence,
    alerts,
    recommendations,
  };
}

export interface GeneratedBusinessReport {
  reportType: ReportType;
  title: string;
  generatedAt: string;
  shopName: string;
  periodCovered: string;
  actualDatabaseFigures: Array<{ metric: string; value: string; source: string }>;
  statisticalEstimates: Array<{ label: string; value: string; basis: string }>;
  sections: Array<{
    heading: string;
    columns: string[];
    rows: string[][];
  }>;
  disclaimer: string;
}

export async function generateShopBusinessReport(
  shopId: string,
  userRole: string,
  reportType: ReportType
): Promise<GeneratedBusinessReport> {
  const intel = await getShopIntelligence(shopId, userRole);
  const nowStr = intel.generatedAt;
  const shopName = intel.shop.name;

  const actualDatabaseFigures: GeneratedBusinessReport['actualDatabaseFigures'] = [];
  const statisticalEstimates: GeneratedBusinessReport['statisticalEstimates'] = [];
  const sections: GeneratedBusinessReport['sections'] = [];

  if (reportType === 'daily') {
    actualDatabaseFigures.push(
      { metric: "Today's Completed Bills", value: String(intel.overview.todayBills), source: 'PostgreSQL sales' },
      {
        metric: "Today's Revenue",
        value: `₹${(intel.overview.todayRevenue ?? 0).toLocaleString('en-IN')}`,
        source: 'PostgreSQL sales',
      },
      { metric: 'Available Stock Pieces', value: String(intel.overview.availablePieces), source: 'PostgreSQL products' },
      { metric: 'Live Gold 22K Rate', value: `₹${intel.metalRates.gold22k}/g`, source: 'PostgreSQL metal_rates' },
      { metric: 'Active Alerts', value: String(intel.alerts.filter((a) => a.status === 'active').length), source: 'Live rule engine' }
    );
    sections.push({
      heading: 'Metal Category Snapshot',
      columns: ['Category', 'Available Pieces', 'Net Weight (g)', 'Selling Valuation (INR)', 'Monthly Sold'],
      rows: intel.inventoryIntelligence.metalBreakdown.map((m) => [
        m.label,
        String(m.availablePieces),
        String(m.netWeightGrams),
        String(m.sellingValuation),
        String(m.monthlyUnitsSold),
      ]),
    });
  } else if (reportType === 'weekly') {
    const pc = intel.salesForecasting.periodComparison;
    actualDatabaseFigures.push(
      { metric: 'Last 7 Days Bills', value: String(pc.last7DaysBills), source: 'PostgreSQL sales' },
      { metric: 'Last 7 Days Revenue', value: `₹${(pc.last7DaysRevenue ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' },
      { metric: 'Prior 7 Days Revenue', value: `₹${(pc.prior7DaysRevenue ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' },
      { metric: 'Week-over-Week Change', value: pc.weekChangePct !== null ? `${pc.weekChangePct}%` : 'N/A (no prior baseline)', source: 'Calculated from DB' }
    );
    statisticalEstimates.push({
      label: 'Next 7-Day Statistical Projection',
      value:
        intel.salesForecasting.projectedNext7DaysRevenue !== null
          ? `₹${intel.salesForecasting.projectedNext7DaysRevenue.toLocaleString('en-IN')}`
          : 'Insufficient Historical Data',
      basis: intel.salesForecasting.explanation,
    });
    sections.push({
      heading: '14-Day Daily Sales Breakdown',
      columns: ['Date', 'Completed Bills', 'Revenue (INR)'],
      rows: intel.salesForecasting.dailySeries14d.map((d) => [d.date, String(d.bills), String(d.revenue)]),
    });
  } else if (reportType === 'monthly') {
    const pc = intel.salesForecasting.periodComparison;
    actualDatabaseFigures.push(
      { metric: `This Month (${pc.thisMonthLabel}) Revenue`, value: `₹${(pc.thisMonthRevenue ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' },
      { metric: `This Month Bills`, value: String(pc.thisMonthBills), source: 'PostgreSQL sales' },
      { metric: `Last Month (${pc.lastMonthLabel}) Revenue`, value: `₹${(pc.lastMonthRevenue ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' },
      { metric: 'GST Collected (All Completed)', value: `₹${(intel.overview.gstCollectedTotal ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' },
      { metric: 'Making Charges Earned', value: `₹${(intel.overview.makingChargesEarned ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' },
      { metric: 'Recorded Expenses', value: `₹${(intel.overview.totalExpensesRecorded ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL expenses' }
    );
    statisticalEstimates.push({
      label: 'Next 30-Day Statistical Outlook',
      value:
        intel.salesForecasting.projectedNext30DaysRevenue !== null
          ? `₹${intel.salesForecasting.projectedNext30DaysRevenue.toLocaleString('en-IN')}`
          : 'Insufficient Historical Data',
      basis: intel.salesForecasting.explanation,
    });
    sections.push({
      heading: '6-Month Revenue History',
      columns: ['Month', 'Completed Bills', 'Revenue (INR)'],
      rows: intel.salesForecasting.monthlySeries6m.map((m) => [m.label, String(m.bills), String(m.revenue)]),
    });
  } else if (reportType === 'inventory') {
    actualDatabaseFigures.push(
      { metric: 'Total Catalog SKUs', value: String(intel.overview.totalCatalogSkus), source: 'PostgreSQL products' },
      { metric: 'Available Stock Pieces', value: String(intel.overview.availablePieces), source: 'PostgreSQL products' },
      { metric: 'Total Net Metal Weight', value: `${intel.overview.totalNetWeightGrams} g`, source: 'PostgreSQL products' },
      { metric: 'Total Fine Metal Weight', value: `${intel.overview.totalFineWeightGrams} g`, source: 'PostgreSQL products' },
      { metric: 'Live Bullion Valuation', value: `₹${intel.overview.liveBullionValuation.toLocaleString('en-IN')}`, source: 'Live metal_rates x net weight' },
      { metric: 'Catalog Selling Valuation', value: `₹${intel.overview.catalogSellingValuation.toLocaleString('en-IN')}`, source: 'PostgreSQL products' },
      { metric: 'Slow-Moving SKUs (>30d unsold)', value: String(intel.inventoryIntelligence.zeroRecentSalesCount), source: 'PostgreSQL products + sales' }
    );
    sections.push({
      heading: 'Metal & Category Valuation Breakdown',
      columns: ['Category', 'SKUs', 'Available', 'Net Wt (g)', 'Fine Wt (g)', 'Bullion Value (INR)', 'Selling Value (INR)'],
      rows: intel.inventoryIntelligence.metalBreakdown.map((m) => [
        m.label,
        String(m.skuCount),
        String(m.availablePieces),
        String(m.netWeightGrams),
        String(m.fineWeightGrams),
        String(m.bullionValuation),
        String(m.sellingValuation),
      ]),
    });
    sections.push({
      heading: 'Slow-Moving / Unsold Stock',
      columns: ['SKU', 'Product', 'Category', 'Purity', 'Days Inactive', 'Selling Price (INR)'],
      rows: intel.inventoryIntelligence.slowMovingProducts.map((p) => [
        p.sku,
        p.name,
        formatCategoryLabel(p.category),
        p.purity,
        String(p.daysSinceMovement),
        String(p.sellingPrice),
      ]),
    });
  } else if (reportType === 'sales') {
    actualDatabaseFigures.push(
      { metric: 'Completed Sales Bills', value: String(intel.overview.completedBillsTotal), source: 'PostgreSQL sales' },
      { metric: 'Total Completed Revenue', value: `₹${(intel.overview.completedRevenueTotal ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' },
      { metric: 'Average Ticket Size', value: `₹${(intel.overview.averageBillValue ?? 0).toLocaleString('en-IN')}`, source: 'Calculated from DB' },
      { metric: 'Old-Gold Exchange Deducted/Settled', value: `₹${(intel.overview.oldGoldApprovedValue ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL old_gold_exchanges' },
      { metric: 'Outstanding Customer Dues', value: `₹${(intel.overview.outstandingReceivables ?? 0).toLocaleString('en-IN')}`, source: 'PostgreSQL sales' }
    );
    statisticalEstimates.push({
      label: `Sales Forecast Confidence (${intel.salesForecasting.confidenceLabel})`,
      value:
        intel.salesForecasting.projectedNext30DaysRevenue !== null
          ? `₹${intel.salesForecasting.projectedNext30DaysRevenue.toLocaleString('en-IN')} / 30 days`
          : 'Insufficient Historical Data',
      basis: intel.salesForecasting.explanation,
    });
    sections.push({
      heading: 'Category Sales Performance',
      columns: ['Category', 'Units Sold', 'Revenue (INR)', 'Share (%)'],
      rows: intel.salesForecasting.categoryPerformance.map((c) => [
        c.label,
        String(c.unitsSold),
        String(c.revenue ?? 0),
        `${c.sharePct}%`,
      ]),
    });
    sections.push({
      heading: 'Fast-Moving Products',
      columns: ['SKU', 'Product', 'Purity', 'Units Sold', 'Total Revenue (INR)'],
      rows: intel.inventoryIntelligence.fastMovingProducts.map((p) => [
        p.sku,
        p.name,
        p.purity,
        String(p.unitsSoldTotal),
        String(p.revenueTotal ?? 0),
      ]),
    });
  } else {
    // customer
    const ci = intel.customerIntelligence;
    actualDatabaseFigures.push(
      { metric: 'Total Customers', value: String(ci.totalCustomers), source: 'PostgreSQL customers' },
      { metric: 'Repeat Buyers (2+ Orders)', value: String(ci.repeatCustomersCount), source: 'PostgreSQL customers' },
      { metric: 'Repeat Buyer Rate', value: `${ci.repeatRatePct}%`, source: 'Calculated from DB' },
      { metric: 'Unbilled Registered Leads', value: String(ci.unbilledLeadsCount), source: 'PostgreSQL customers' },
      { metric: 'Inactive Buyers (>60 Days)', value: String(ci.inactiveCustomers.length), source: 'PostgreSQL customers' }
    );
    sections.push({
      heading: 'Top Customers by Lifetime Value',
      columns: ['Customer', 'Phone', 'Preferred Category', 'Orders', 'Total Purchases (INR)', 'Last Purchase'],
      rows: ci.topPatrons.map((c) => [
        c.name,
        c.phone,
        c.preferredCategory,
        String(c.orderCount),
        String(c.totalPurchases ?? 0),
        c.lastPurchaseDate || 'N/A',
      ]),
    });
    sections.push({
      heading: 'Inactive Patrons for Showroom Follow-Up',
      columns: ['Customer', 'Phone', 'Preferred Category', 'Days Inactive', 'Suggested Engagement'],
      rows: ci.inactiveCustomers.map((c) => [
        c.name,
        c.phone,
        c.preferredCategory,
        String(c.daysInactive),
        c.suggestion,
      ]),
    });
  }

  if (statisticalEstimates.length === 0) {
    statisticalEstimates.push({
      label: 'Forecast Status',
      value: intel.salesForecasting.confidenceLabel,
      basis: intel.salesForecasting.explanation,
    });
  }

  const titleMap: Record<ReportType, string> = {
    daily: 'Daily Business Intelligence Summary',
    weekly: 'Weekly Business Performance & Trend Summary',
    monthly: 'Monthly Financial & Inventory Intelligence Report',
    inventory: 'Smart Inventory Valuation & Velocity Report',
    sales: 'Sales Performance & Category Intelligence Report',
    customer: 'Customer Retention & Activity Report',
  };

  return {
    reportType,
    title: titleMap[reportType],
    generatedAt: nowStr,
    shopName,
    periodCovered:
      reportType === 'daily'
        ? nowStr.slice(0, 10)
        : reportType === 'weekly'
        ? 'Last 7 Days vs Prior 7 Days'
        : reportType === 'monthly'
        ? `${intel.salesForecasting.periodComparison.thisMonthLabel} vs ${intel.salesForecasting.periodComparison.lastMonthLabel}`
        : 'Live Shop Snapshot',
    actualDatabaseFigures,
    statisticalEstimates,
    sections,
    disclaimer:
      'Actual Database Figures are computed directly from verified PostgreSQL shop records. Statistical Estimates and forecasts are derived solely from historical shop trends and should be reviewed alongside festive/muhurat demand.',
  };
}

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  // Prevent CSV spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function convertReportToCsv(report: GeneratedBusinessReport): string {
  const lines: string[] = [];
  lines.push([report.title, report.shopName, report.generatedAt].map(escapeCsvCell).join(','));
  lines.push(['Period Covered', report.periodCovered].map(escapeCsvCell).join(','));
  lines.push('');
  lines.push(['SECTION 1: ACTUAL DATABASE FIGURES (VERIFIED)'].map(escapeCsvCell).join(','));
  lines.push(['Metric', 'Value', 'Source'].map(escapeCsvCell).join(','));
  for (const row of report.actualDatabaseFigures) {
    lines.push([row.metric, row.value, row.source].map(escapeCsvCell).join(','));
  }
  lines.push('');
  lines.push(['SECTION 2: STATISTICAL / AI ESTIMATES'].map(escapeCsvCell).join(','));
  lines.push(['Estimate', 'Value', 'Methodology / Confidence Basis'].map(escapeCsvCell).join(','));
  for (const est of report.statisticalEstimates) {
    lines.push([est.label, est.value, est.basis].map(escapeCsvCell).join(','));
  }
  for (const sec of report.sections) {
    lines.push('');
    lines.push([sec.heading].map(escapeCsvCell).join(','));
    lines.push(sec.columns.map(escapeCsvCell).join(','));
    for (const r of sec.rows) {
      lines.push(r.map(escapeCsvCell).join(','));
    }
  }
  lines.push('');
  lines.push(['Note', report.disclaimer].map(escapeCsvCell).join(','));
  // Prefix UTF-8 BOM so Excel opens Indian Rupee symbol (₹) cleanly
  return '\uFEFF' + lines.join('\r\n');
}

export interface AssistantStructuredAnswer {
  answer: string;
  evidence: string;
  recommendation: string;
  confidence: string;
  aiServiceUsed: 'gemini-4-hydrogen' | 'deterministic_db_only';
  aiFallbackReason?: string;
  supportingData: Array<{ label: string; value: string }>;
}

export function buildDeterministicAssistantAnswer(
  question: string,
  intel: ShopIntelligenceBundle
): Omit<AssistantStructuredAnswer, 'aiServiceUsed' | 'aiFallbackReason'> {
  const q = question.toLowerCase();
  const canFin = intel.roleScope.canViewFinancials;

  // 1. Gold sales this month / metal category sales
  if (
    (q.includes('gold') || q.includes('silver') || q.includes('diamond') || q.includes('platinum')) &&
    (q.includes('sell') || q.includes('sold') || q.includes('sales') || q.includes('month'))
  ) {
    const targetMetal = q.includes('silver')
      ? 'silver'
      : q.includes('diamond')
      ? 'diamond'
      : q.includes('platinum')
      ? 'platinum'
      : 'gold';
    const matchingBuckets = intel.inventoryIntelligence.metalBreakdown.filter(
      (m) => getMetalGroup(m.key) === targetMetal || m.key === targetMetal
    );
    const monthUnits = matchingBuckets.reduce((s, m) => s + m.monthlyUnitsSold, 0);
    const monthRev = canFin ? matchingBuckets.reduce((s, m) => s + (m.monthlyRevenue || 0), 0) : null;
    const allUnits = matchingBuckets.reduce((s, m) => s + m.soldPieces, 0);
    const label = formatCategoryLabel(targetMetal);

    return {
      answer:
        canFin && monthRev !== null
          ? `This month (${intel.salesForecasting.periodComparison.thisMonthLabel}), your shop sold ${monthUnits} ${label} item(s) totaling ₹${monthRev.toLocaleString('en-IN')}.`
          : `This month (${intel.salesForecasting.periodComparison.thisMonthLabel}), your shop sold ${monthUnits} ${label} item(s).`,
      evidence: `All-time completed ${label} sales: ${allUnits} item(s). Active ${label} pieces remaining in stock: ${matchingBuckets.reduce((s, m) => s + m.availablePieces, 0)}.`,
      recommendation:
        monthUnits === 0
          ? `No ${label} sales recorded yet this month — highlight fresh hallmarked ${label} pieces on your storefront and showcase.`
          : `Keep top-selling ${label} weight bands replenished and monitor Gold 22K rate (₹${intel.metalRates.gold22k}/g).`,
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: [
        { label: `${label} Units (This Month)`, value: `${monthUnits}` },
        ...(canFin && monthRev !== null ? [{ label: `${label} Revenue (Month)`, value: `₹${monthRev.toLocaleString('en-IN')}` }] : []),
        { label: 'Remaining Available', value: `${matchingBuckets.reduce((s, m) => s + m.availablePieces, 0)} pcs` },
      ],
    };
  }

  // 2. Fastest selling products
  if (q.includes('fast') || q.includes('top sell') || q.includes('best sell') || q.includes('selling the most')) {
    const fast = intel.inventoryIntelligence.fastMovingProducts;
    if (fast.length === 0) {
      return {
        answer: 'No completed product sales have been recorded yet to rank fastest-selling items.',
        evidence: `${intel.overview.availablePieces} available pieces are ready in stock across ${intel.overview.totalCatalogSkus} SKUs.`,
        recommendation: 'Record counter sales in POS Billing to start tracking SKU sales velocity.',
        confidence: 'Verified Shop Records (PostgreSQL)',
        supportingData: [{ label: 'Available Pieces', value: `${intel.overview.availablePieces}` }],
      };
    }
    const top = fast[0];
    return {
      answer: `Your fastest-selling item is "${top.name}" (${top.purity}) with ${top.unitsSoldTotal} unit(s) sold.`,
      evidence: fast
        .slice(0, 3)
        .map((p) => `${p.name}: ${p.unitsSoldTotal} sold${canFin && p.revenueTotal !== null ? ` (₹${p.revenueTotal.toLocaleString('en-IN')})` : ''}`)
        .join(' | '),
      recommendation: 'Ensure similar design weights and purities are kept in display and online storefront.',
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: fast.slice(0, 4).map((p) => ({
        label: p.name.slice(0, 26),
        value: `${p.unitsSoldTotal} sold`,
      })),
    };
  }

  // 3. Current inventory value
  if (q.includes('inventory value') || q.includes('stock value') || q.includes('valuation') || q.includes('worth')) {
    return {
      answer: `Your live showroom stock holds ${intel.overview.availablePieces} available piece(s) valued at ₹${intel.overview.catalogSellingValuation.toLocaleString('en-IN')} (selling price) and ₹${intel.overview.liveBullionValuation.toLocaleString('en-IN')} (live metal value).`,
      evidence: `Total net weight: ${intel.overview.totalNetWeightGrams}g (${intel.overview.totalFineWeightGrams}g fine metal) valued at Gold 22K ₹${intel.metalRates.gold22k}/g & Silver 925 ₹${intel.metalRates.silver925}/g.`,
      recommendation: 'Review metal-by-metal stock distribution to keep high-velocity categories balanced.',
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: [
        { label: 'Selling Valuation', value: `₹${intel.overview.catalogSellingValuation.toLocaleString('en-IN')}` },
        { label: 'Live Bullion Value', value: `₹${intel.overview.liveBullionValuation.toLocaleString('en-IN')}` },
        { label: 'Fine Metal Weight', value: `${intel.overview.totalFineWeightGrams} g` },
      ],
    };
  }

  // 4. Not sold recently / slow-moving / dead stock
  if (q.includes('not sold') || q.includes('slow') || q.includes('dead') || q.includes('unsold') || q.includes('stagnant')) {
    const slow = intel.inventoryIntelligence.slowMovingProducts;
    const totalSlowVal = slow.reduce((s, p) => s + p.sellingPrice * p.stockCount, 0);
    return {
      answer:
        slow.length > 0
          ? `${intel.inventoryIntelligence.zeroRecentSalesCount} available product(s) have zero sales in the last 30 days.`
          : 'All available items have recent sales or movement within the last 30 days.',
      evidence:
        slow.length > 0
          ? `Top inactive items: ${slow
              .slice(0, 3)
              .map((p) => `${p.name} (${p.daysSinceMovement}d, ₹${p.sellingPrice.toLocaleString('en-IN')})`)
              .join(', ')}.`
          : 'Zero aged unsold pieces flagged.',
      recommendation:
        slow.length > 0
          ? 'Consider spotlighting these designs on the storefront or reviewing remelting options for items over 90 days.'
          : 'Keep rotating display trays weekly.',
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: [
        { label: 'No Recent Sales (30d)', value: `${intel.inventoryIntelligence.zeroRecentSalesCount} SKUs` },
        { label: 'Listed Slow Value', value: `₹${totalSlowVal.toLocaleString('en-IN')}` },
      ],
    };
  }

  // 5. Compare this month with last month
  if (q.includes('compare') || q.includes('last month') || q.includes('previous month') || q.includes('month')) {
    const pc = intel.salesForecasting.periodComparison;
    if (!canFin) {
      return {
        answer: `Your shop recorded ${pc.thisMonthBills} completed bill(s) this month (${pc.thisMonthLabel}) vs ${pc.lastMonthBills} bill(s) last month (${pc.lastMonthLabel}).`,
        evidence: 'Detailed revenue comparison is restricted to Owner, Manager, and CA roles.',
        recommendation: 'Focus on converting active storefront bookings into showroom visits.',
        confidence: 'Verified Shop Records (PostgreSQL)',
        supportingData: [
          { label: `${pc.thisMonthLabel} Bills`, value: `${pc.thisMonthBills}` },
          { label: `${pc.lastMonthLabel} Bills`, value: `${pc.lastMonthBills}` },
        ],
      };
    }
    const chgText = pc.monthChangePct !== null ? `${pc.monthChangePct >= 0 ? '+' : ''}${pc.monthChangePct}% change` : 'no prior-month baseline';
    return {
      answer: `This month (${pc.thisMonthLabel}): ₹${(pc.thisMonthRevenue ?? 0).toLocaleString('en-IN')} (${pc.thisMonthBills} bills) vs Last month (${pc.lastMonthLabel}): ₹${(pc.lastMonthRevenue ?? 0).toLocaleString('en-IN')} (${pc.lastMonthBills} bills) — ${chgText}.`,
      evidence: `7-day velocity: ₹${(pc.last7DaysRevenue ?? 0).toLocaleString('en-IN')} (${pc.last7DaysBills} bills) vs prior 7 days ₹${(pc.prior7DaysRevenue ?? 0).toLocaleString('en-IN')}.`,
      recommendation: 'Track weekly progress against your monthly target and review category leaders.',
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: [
        { label: `${pc.thisMonthLabel} Revenue`, value: `₹${(pc.thisMonthRevenue ?? 0).toLocaleString('en-IN')}` },
        { label: `${pc.lastMonthLabel} Revenue`, value: `₹${(pc.lastMonthRevenue ?? 0).toLocaleString('en-IN')}` },
        { label: 'MoM Change', value: pc.monthChangePct !== null ? `${pc.monthChangePct}%` : 'N/A' },
      ],
    };
  }

  // 6. Categories needing attention / replenish
  if (q.includes('attention') || q.includes('replenish') || q.includes('shortage') || q.includes('low stock') || q.includes('categor')) {
    const advice = intel.inventoryIntelligence.replenishmentAdvice;
    const highOrMed = advice.filter((a) => a.priority === 'High' || a.priority === 'Medium');
    return {
      answer:
        highOrMed.length > 0
          ? `${highOrMed.length} category/categories need attention: ${highOrMed.map((a) => `${a.label} (${a.priority})`).join(', ')}.`
          : 'All tracked jewellery categories currently show healthy availability.',
      evidence: advice
        .slice(0, 3)
        .map((a) => a.reason)
        .join(' '),
      recommendation: highOrMed[0]?.advisoryAction || 'Review stock mix weekly before peak weekend footfall.',
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: advice.slice(0, 4).map((a) => ({
        label: a.label,
        value: `${a.availableCount} avail (${a.priority})`,
      })),
    };
  }

  // 7. Pending customer bookings
  if (q.includes('booking') || q.includes('reservation') || q.includes('visit')) {
    if (!intel.roleScope.canViewCustomers) {
      return {
        answer: 'Customer booking details are restricted for the CA / Accountant role.',
        evidence: 'Customer personal records and storefront reservations are scoped to Owner, Manager, and Sales Staff.',
        recommendation: 'Review sales invoices, GST reports, and stock valuation instead.',
        confidence: 'Role Access Policy',
        supportingData: [],
      };
    }
    return {
      answer: `You currently have ${intel.overview.pendingBookingsCount} pending customer storefront booking(s) awaiting showroom visit or confirmation.`,
      evidence: `Active showroom repairs: ${intel.overview.activeRepairsCount}. Available showcase pieces ready to show: ${intel.overview.availablePieces}.`,
      recommendation: 'Confirm pending booking requests and prepare reserved pieces ahead of scheduled customer time slots.',
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: [
        { label: 'Pending Bookings', value: `${intel.overview.pendingBookingsCount}` },
        { label: 'Active Repairs', value: `${intel.overview.activeRepairsCount}` },
      ],
    };
  }

  // 8. Customers / inactive / follow up
  if (q.includes('customer') || q.includes('patron') || q.includes('follow')) {
    if (!intel.roleScope.canViewCustomers) {
      return {
        answer: 'Customer PII and outreach analytics are restricted for the CA / Accountant role.',
        evidence: 'CA access covers financial ledgers, GST compliance, and aggregate sales figures.',
        recommendation: 'Switch to Sales, Inventory, or Business Reports views.',
        confidence: 'Role Access Policy',
        supportingData: [],
      };
    }
    const ci = intel.customerIntelligence;
    return {
      answer: `${ci.totalCustomers} customer(s) registered: ${ci.repeatCustomersCount} repeat buyer(s) (${ci.repeatRatePct}% repeat rate) and ${ci.inactiveCustomers.length} inactive buyer(s) (>60 days).`,
      evidence: ci.engagementSuggestions[0] || 'No inactive buyer backlog detected.',
      recommendation: 'Reach out to inactive buyers or unbilled leads with personalized showroom previews.',
      confidence: 'Verified Shop Records (PostgreSQL)',
      supportingData: [
        { label: 'Total Customers', value: `${ci.totalCustomers}` },
        { label: 'Repeat Buyers', value: `${ci.repeatCustomersCount}` },
        { label: 'Inactive (>60d)', value: `${ci.inactiveCustomers.length}` },
      ],
    };
  }

  // 9. Default: Business Performance Summary
  return {
    answer: canFin
      ? `${intel.shop.name}: ₹${(intel.overview.completedRevenueTotal ?? 0).toLocaleString('en-IN')} across ${intel.overview.completedBillsTotal} completed bill(s), with ₹${intel.overview.catalogSellingValuation.toLocaleString('en-IN')} in available showcase inventory.`
      : `${intel.shop.name}: ${intel.overview.availablePieces} available jewellery pieces across ${intel.overview.totalCatalogSkus} SKUs, ${intel.overview.pendingBookingsCount} pending booking(s), and Gold 22K at ₹${intel.metalRates.gold22k}/g.`,
    evidence: `${intel.alerts.filter((a) => a.status === 'active').length} active alert(s) | ${intel.overview.totalFineWeightGrams}g fine metal held | Old-gold exchanges: ${intel.overview.oldGoldExchangeCount}.`,
    recommendation:
      intel.alerts.find((a) => a.status === 'active')?.recommendedAction ||
      'Review Smart Inventory and Business Alerts regularly to keep stock fast-moving.',
    confidence: 'Verified Shop Records (PostgreSQL)',
    supportingData: [
      ...(canFin
        ? [{ label: 'Total Revenue', value: `₹${(intel.overview.completedRevenueTotal ?? 0).toLocaleString('en-IN')}` }]
        : []),
      { label: 'Available Pieces', value: `${intel.overview.availablePieces}` },
      { label: 'Gold 22K Rate', value: `₹${intel.metalRates.gold22k}/g` },
      { label: 'Active Alerts', value: `${intel.alerts.filter((a) => a.status === 'active').length}` },
    ],
  };
}
