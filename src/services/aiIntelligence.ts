import { Product, Customer, Sale, KarigarJob, MetalRates, AIBusinessInsight, Supplier, RepairJob } from '../types';
import {
  calculateProductPrice,
  calculateOldGoldExchange,
  computeFineWeight,
  getPurityFactor,
  getMetalRateForItem,
  resolveGstPercent,
} from '../shared/jewelleryMath';
import { api } from './api';

export {
  calculateProductPrice,
  calculateOldGoldExchange,
  computeFineWeight,
  getPurityFactor,
  getMetalRateForItem,
  resolveGstPercent,
};

export interface LiveShopDataset {
  products: Product[];
  sales: Sale[];
  customers: Customer[];
  karigarJobs: KarigarJob[];
  suppliers?: Supplier[];
  repairs?: RepairJob[];
  rates?: MetalRates;
  shopName?: string;
}

// Generate deterministic real-data business insights from live shop PostgreSQL records
export function generateLiveBusinessInsights(data?: Partial<LiveShopDataset>): AIBusinessInsight[] {
  const products = data?.products || [];
  const sales = (data?.sales || []).filter((s: any) => !s.saleStatus || s.saleStatus === 'completed');
  const customers = data?.customers || [];
  const karigarJobs = data?.karigarJobs || [];

  const insights: AIBusinessInsight[] = [];
  const now = new Date();

  const deadStock = products.filter((p) => {
    if (p.status !== 'available') return false;
    const created = new Date(p.createdAt || p.lastMovedAt || now);
    const diffDays = Math.floor((now.getTime() - created.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays > 90;
  });

  const deadStockValue = deadStock.reduce((acc, p) => acc + (p.sellingPrice || 0), 0);

  if (deadStock.length > 0) {
    insights.push({
      id: 'ins_dead_stock',
      type: 'rule_based',
      category: 'inventory',
      title: `${deadStock.length} Slow-Moving Products (>90 Days)`,
      summary: `₹${(deadStockValue / 100000).toFixed(2)} Lakhs in inventory capital is currently resting in slow-moving items.`,
      evidence: `Products include: ${deadStock.map((p) => p.name).slice(0, 2).join(', ')}${deadStock.length > 2 ? ` and ${deadStock.length - 2} more` : ''}.`,
      recommendation: 'Consider a festive exchange incentive, counter repositioning, or remelting with a karigar into high-velocity pieces.',
      confidence: 'High (Direct DB Fact)',
      metricValue: `₹${(deadStockValue / 100000).toFixed(2)}L`,
      createdAt: now.toISOString(),
    });
  }

  const followUpCandidates = customers.filter(
    (c) => (c.orderCount || 0) === 0 || ((c.totalPurchases || 0) > 200000 && (c.orderCount || 0) >= 2)
  );

  if (followUpCandidates.length > 0) {
    const topCandidate = followUpCandidates[0];
    insights.push({
      id: 'ins_followup',
      type: 'rule_based',
      category: 'customer',
      title: 'High-Value Customer Follow-Up Priority',
      summary: `${followUpCandidates.length} patrons in your customer register qualify for personalized showroom outreach.`,
      evidence: `Customer ${topCandidate.name} (Total Purchases: ₹${(topCandidate.totalPurchases || 0).toLocaleString('en-IN')}).`,
      recommendation: 'Send a WhatsApp preview of newly hallmarked bangles or invite for an exclusive showroom viewing.',
      confidence: 'Medium (Statistical Trend)',
      metricValue: `${followUpCandidates.length} Customers`,
      createdAt: now.toISOString(),
    });
  }

  const anomalousJobs = karigarJobs.filter((j) => j.hasAnomaly || (j.weightVariance && Math.abs(j.weightVariance) > 0.5));
  if (anomalousJobs.length > 0) {
    const job = anomalousJobs[0];
    insights.push({
      id: 'ins_karigar_anomaly',
      type: 'rule_based',
      category: 'karigar',
      title: 'Karigar Metal Variance Flagged',
      summary: `Work order ${job.jobOrderNumber} for "${job.designName}" shows a variance outside standard tolerance.`,
      evidence: `Issued: ${job.issuedMetalWeight}g | Finished: ${job.actualFinishedWeight || 'Pending'}g | Variance: ${job.weightVariance}g.`,
      recommendation: 'Verify crucible scrap weight and dust recovery with the karigar before settling labour charges.',
      confidence: 'High (Direct DB Fact)',
      metricValue: `${anomalousJobs.length} Flagged`,
      createdAt: now.toISOString(),
    });
  }

  const totalSalesRevenue = sales.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
  const goldSalesCount = sales.filter((s) => Array.isArray(s.items) && s.items.some((i) => i.category === 'gold')).length;
  insights.push({
    id: 'ins_sales_velocity',
    type: 'statistical',
    category: 'sales',
    title: 'Category Sales Overview',
    summary: `Gold and Bridal jewellery accounts for ${Math.round((goldSalesCount / (sales.length || 1)) * 100)}% of completed bills.`,
    evidence: `Completed sales volume: ₹${(totalSalesRevenue / 100000).toFixed(2)} Lakh across ${sales.length} invoices.`,
    recommendation: 'Keep fast-moving 22K chains and bangles replenished ahead of upcoming wedding muhurats.',
    confidence: 'High (Direct DB Fact)',
    metricValue: `₹${(totalSalesRevenue / 100000).toFixed(2)}L`,
    createdAt: now.toISOString(),
  });

  return insights;
}

export interface CopilotResponse {
  answer: string;
  evidence: string;
  recommendation: string;
  confidence: string;
  supportingData?: Array<{ label: string; value: string }>;
}

export async function askBusinessCopilot(
  query: string,
  liveData?: LiveShopDataset,
  userRole?: string
): Promise<CopilotResponse> {
  // Always try authenticated server-side Gemini endpoint first
  try {
    const data = await api.askAiCopilot(query);
    if (data && data.answer && data.recommendation) {
      return data;
    }
  } catch {
    // Graceful deterministic fallback computed strictly from authenticated live DB records
  }

  const normalized = query.toLowerCase();
  const products = liveData?.products || [];
  const sales = (liveData?.sales || []).filter((s: any) => !s.saleStatus || s.saleStatus === 'completed');
  const customers = liveData?.customers || [];
  const suppliers = liveData?.suppliers || [];
  const karigarJobs = liveData?.karigarJobs || [];
  const repairs = liveData?.repairs || [];
  const rates = liveData?.rates;
  const isSalesperson = userRole === 'salesperson';

  if (normalized.includes('dead stock') || normalized.includes('slow')) {
    const deadStock = products.filter((p) => {
      const created = new Date(p.createdAt || p.lastMovedAt || Date.now());
      const diffDays = Math.floor((Date.now() - created.getTime()) / (1000 * 60 * 60 * 24));
      return p.status === 'available' && diffDays > 60;
    });
    const totalVal = deadStock.reduce((acc, p) => acc + (p.sellingPrice || 0), 0);

    return {
      answer: `Found ${deadStock.length} products with inactive movement for over 60 days.`,
      evidence: `Total inventory value: ₹${totalVal.toLocaleString('en-IN')}. Items: ${deadStock.map((p) => `${p.name} (₹${p.sellingPrice.toLocaleString('en-IN')})`).join(', ') || 'None'}.`,
      recommendation: 'Consider offering a making-charge incentive during showroom viewings or remelting into fast-selling daily wear.',
      confidence: 'Direct Database Fact (Live Records)',
      supportingData: deadStock.map((p) => ({ label: p.name, value: `₹${p.sellingPrice.toLocaleString('en-IN')}` })),
    };
  }

  if (!isSalesperson && (normalized.includes('sold') || normalized.includes('sales') || normalized.includes('revenue') || normalized.includes('month'))) {
    const totalRev = sales.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
    const topSales = [...sales].sort((a, b) => b.grandTotal - a.grandTotal).slice(0, 3);

    return {
      answer: `Total completed sales across your shop records is ₹${totalRev.toLocaleString('en-IN')}.`,
      evidence: `${sales.length} completed invoices.${topSales[0] ? ` Highest bill: ${topSales[0].invoiceNumber} for ₹${topSales[0].grandTotal.toLocaleString('en-IN')} (${topSales[0].customerName}).` : ''}`,
      recommendation: 'Monitor pending balances and follow up on partial-payment bills.',
      confidence: 'Direct Database Fact (Live Records)',
      supportingData: [
        { label: 'Total Sales Revenue', value: `₹${totalRev.toLocaleString('en-IN')}` },
        { label: 'Invoices Recorded', value: `${sales.length}` },
        { label: 'Average Ticket Size', value: `₹${Math.round(totalRev / (sales.length || 1)).toLocaleString('en-IN')}` },
      ],
    };
  }

  if (normalized.includes('customer') || normalized.includes('follow')) {
    const highVal = [...customers].sort((a, b) => (b.totalPurchases || 0) - (a.totalPurchases || 0));
    const top = highVal[0];
    return {
      answer: `${customers.length} customers recorded in your shop register.`,
      evidence: top
        ? `Top customer: ${top.name} with cumulative purchases of ₹${(top.totalPurchases || 0).toLocaleString('en-IN')} across ${top.orderCount || 0} orders.`
        : 'No customer orders recorded yet.',
      recommendation: 'Invite repeat customers for seasonal hallmark collection previews in your showroom.',
      confidence: 'Direct Database Fact (Live Records)',
      supportingData: highVal.slice(0, 3).map((c) => ({ label: c.name, value: `₹${(c.totalPurchases || 0).toLocaleString('en-IN')}` })),
    };
  }

  if (!isSalesperson && (normalized.includes('supplier') || normalized.includes('payable') || normalized.includes('due'))) {
    const totalDues = suppliers.reduce((acc, s) => acc + (s.outstandingBalance || 0), 0);
    const topSupplier = [...suppliers].sort((a, b) => (b.outstandingBalance || 0) - (a.outstandingBalance || 0))[0];

    return {
      answer: `Current outstanding supplier payables total ₹${totalDues.toLocaleString('en-IN')}.`,
      evidence: topSupplier
        ? `Highest balance owed is to ${topSupplier.companyName} at ₹${(topSupplier.outstandingBalance || 0).toLocaleString('en-IN')}.`
        : 'No supplier balances recorded.',
      recommendation: 'Schedule supplier settlements in line with weekly cash and UPI collections.',
      confidence: 'Direct Database Fact (Live Records)',
      supportingData: suppliers.slice(0, 4).map((s) => ({ label: s.companyName, value: `₹${(s.outstandingBalance || 0).toLocaleString('en-IN')}` })),
    };
  }

  if (normalized.includes('karigar') || normalized.includes('anomaly')) {
    const anomalous = karigarJobs.filter((j) => j.hasAnomaly || (j.weightVariance && Math.abs(j.weightVariance) > 0.5));
    return {
      answer: `${anomalous.length} karigar work order(s) currently show metal variance outside tolerance.`,
      evidence:
        anomalous.length > 0
          ? `Job ${anomalous[0].jobOrderNumber} assigned to ${anomalous[0].karigarName}: Issued ${anomalous[0].issuedMetalWeight}g, finished ${anomalous[0].actualFinishedWeight}g (Variance: ${anomalous[0].weightVariance}g).`
          : 'All active karigar jobs are within normal wastage tolerances.',
      recommendation: 'Verify scrap weight and recovery before closing work orders.',
      confidence: 'Direct Database Fact (Live Records)',
      supportingData: [
        { label: 'Active Karigar Jobs', value: `${karigarJobs.length}` },
        { label: 'Flagged for Review', value: `${anomalous.length}` },
      ],
    };
  }

  const totalRev = sales.reduce((acc, s) => acc + (s.grandTotal || 0), 0);
  return {
    answer: `SONAR is actively tracking ${products.length} jewellery items for ${liveData?.shopName || 'your shop'}.`,
    evidence: `${rates ? `Today's Gold 22K rate is ₹${rates.gold22k}/g. ` : ''}${!isSalesperson ? `Completed sales revenue: ₹${totalRev.toLocaleString('en-IN')}. ` : ''}Active repair tickets: ${repairs.length}.`,
    recommendation: 'Ask about slow-moving stock, customer follow-ups, or karigar work.',
    confidence: 'Direct Database Fact (Live Records)',
    supportingData: [
      { label: 'Catalog Items', value: `${products.length}` },
      ...(rates ? [{ label: 'Gold 22K Rate', value: `₹${rates.gold22k}/g` }] : []),
      { label: 'Active Repairs', value: `${repairs.length}` },
    ],
  };
}

// AI Budget Optimizer Engine operating strictly on live storefront catalog passed from PostgreSQL
export function optimizeBudgetCombinations(
  maxBudget: number,
  categoryPref: Product['category'] | 'all',
  occasion: string,
  catalogProducts: Product[] = []
): Array<{
  combinationName: string;
  totalPrice: number;
  products: Product[];
  savings: number;
  description: string;
}> {
  const available = catalogProducts.filter((p) => p.status === 'available' && (p.sellingPrice || 0) > 0);
  const results: Array<{
    combinationName: string;
    totalPrice: number;
    products: Product[];
    savings: number;
    description: string;
  }> = [];

  const singlePieces = available
    .filter((p) => (categoryPref === 'all' || p.category === categoryPref) && p.sellingPrice <= maxBudget && p.sellingPrice >= maxBudget * 0.65)
    .sort((a, b) => b.sellingPrice - a.sellingPrice);

  if (singlePieces.length > 0) {
    const p = singlePieces[0];
    results.push({
      combinationName: `Signature Piece: ${p.name}`,
      totalPrice: p.sellingPrice,
      products: [p],
      savings: Math.max(0, maxBudget - p.sellingPrice),
      description: `Complete statement piece within your budget in ${p.purity} hallmark purity.`,
    });
  }

  const necklaces = available.filter((p) => p.subcategory === 'necklace' || p.subcategory === 'choker');
  const nonNecklaces = available.filter((p) => p.subcategory !== 'necklace' && p.subcategory !== 'choker');

  for (const n of necklaces) {
    for (const other of nonNecklaces) {
      const sum = n.sellingPrice + other.sellingPrice;
      if (sum <= maxBudget && sum >= maxBudget * 0.6) {
        results.push({
          combinationName: `Curated Pairing: ${n.name.split(' ')[0]} + ${other.name.split(' ')[0]}`,
          totalPrice: sum,
          products: [n, other],
          savings: Math.max(0, maxBudget - sum),
          description: `Balanced 2-piece selection matched for ${occasion}.`,
        });
        break;
      }
    }
    if (results.length >= 2) break;
  }

  if (results.length === 0) {
    const affordable = available
      .filter((p) => (categoryPref === 'all' || p.category === categoryPref) && p.sellingPrice <= maxBudget)
      .slice(0, 2);
    const sum = affordable.reduce((acc, p) => acc + p.sellingPrice, 0);
    if (affordable.length > 0) {
      results.push({
        combinationName: 'Curated Showroom Selection',
        totalPrice: sum,
        products: affordable,
        savings: Math.max(0, maxBudget - sum),
        description: 'Available pieces selected strictly within your budget.',
      });
    }
  }

  return results;
}
