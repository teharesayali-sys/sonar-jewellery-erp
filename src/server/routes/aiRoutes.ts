import express from 'express';
const { Router } = express;
import { GoogleGenAI, Type } from '@google/genai';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import { products, shops } from '../../db/schema.ts';
import {
  buildDeterministicAssistantAnswer,
  getShopIntelligence,
  type AssistantStructuredAnswer,
  type ShopIntelligenceBundle,
} from '../analyticsService.ts';
import { aiLimiter, authenticate, type AuthenticatedRequest, publicLimiter, requireRole } from '../middleware.ts';

const router = Router();
const GEMINI_MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Privacy-minimized, role-scoped factual snapshot for external Gemini narrative (no PII, phones, emails, or PANs)
function buildMinimizedShopFacts(intel: ShopIntelligenceBundle): string {
  const canFin = intel.roleScope.canViewFinancials;
  const ov = intel.overview;
  const pc = intel.salesForecasting.periodComparison;

  const lines: string[] = [
    `Shop: ${intel.shop.name} (${intel.shop.city || 'India'})`,
    `Viewer Role: ${intel.roleScope.role}`,
    `Live Rates: Gold 24K ₹${intel.metalRates.gold24k}/g, 22K ₹${intel.metalRates.gold22k}/g, Silver 925 ₹${intel.metalRates.silver925}/g`,
    `Inventory: ${ov.totalCatalogSkus} SKUs, ${ov.availablePieces} available pcs, ${ov.reservedPieces} reserved pcs, Net Weight ${ov.totalNetWeightGrams}g, Fine Weight ${ov.totalFineWeightGrams}g, Live Bullion Value ₹${ov.liveBullionValuation}, Selling Value ₹${ov.catalogSellingValuation}`,
    `Metal Breakdown: ${intel.inventoryIntelligence.metalBreakdown
      .map(
        (m) =>
          `${m.label}: avail=${m.availablePieces}, netWt=${m.netWeightGrams}g, soldMonth=${m.monthlyUnitsSold}${canFin ? `, revMonth=₹${m.monthlyRevenue ?? 0}` : ''}`
      )
      .join(' | ')}`,
    `Fast Movers: ${
      intel.inventoryIntelligence.fastMovingProducts
        .slice(0, 5)
        .map((p) => `${p.name} (${p.purity}, sold=${p.unitsSoldTotal})`)
        .join('; ') || 'None yet'
    }`,
    `Slow Movers (>30d unsold): ${intel.inventoryIntelligence.zeroRecentSalesCount} SKUs (${
      intel.inventoryIntelligence.slowMovingProducts
        .slice(0, 4)
        .map((p) => `${p.name} ${p.daysSinceMovement}d`)
        .join(', ') || 'None'
    })`,
    `Shortages: ${intel.inventoryIntelligence.lowStockShortages.map((s) => `${s.name} (${s.stockCount} left)`).join('; ') || 'None'}`,
    `Sales Velocity: Total Bills=${ov.completedBillsTotal}${canFin ? `, Total Rev=₹${ov.completedRevenueTotal}, This Month (${pc.thisMonthLabel})=₹${pc.thisMonthRevenue} (${pc.thisMonthBills} bills), Last Month (${pc.lastMonthLabel})=₹${pc.lastMonthRevenue} (${pc.lastMonthBills} bills), Outstanding Dues=₹${ov.outstandingReceivables}` : `, This Month Bills=${pc.thisMonthBills}, Last Month Bills=${pc.lastMonthBills}`}`,
    `Forecast Confidence: ${intel.salesForecasting.confidenceLabel} (${intel.salesForecasting.explanation})`,
    `Active Alerts (${intel.alerts.filter((a) => a.status === 'active').length}): ${
      intel.alerts
        .filter((a) => a.status === 'active')
        .slice(0, 5)
        .map((a) => a.title)
        .join('; ') || 'None'
    }`,
  ];

  if (intel.roleScope.canViewCustomers) {
    lines.push(
      `Customers (aggregate only): total=${intel.customerIntelligence.totalCustomers}, repeat=${intel.customerIntelligence.repeatCustomersCount}, inactive(>60d)=${intel.customerIntelligence.inactiveCustomers.length}, pendingBookings=${ov.pendingBookingsCount}, activeRepairs=${ov.activeRepairsCount}`
    );
  }
  if (intel.roleScope.canViewKarigar) {
    lines.push(`Karigar: activeJobs=${ov.activeKarigarJobsCount}, anomalies=${ov.karigarAnomalyCount}`);
  }

  return lines.join('\n');
}

export async function answerShopQuestionWithHybridAi(
  shopId: string,
  userRole: string,
  question: string
): Promise<{ result: AssistantStructuredAnswer; intelligence: ShopIntelligenceBundle }> {
  const intel = await getShopIntelligence(shopId, userRole);
  const deterministic = buildDeterministicAssistantAnswer(question, intel);

  const ai = getAiClient();
  if (!ai) {
    return {
      result: {
        ...deterministic,
        aiServiceUsed: 'deterministic_db_only',
        aiFallbackReason: 'GEMINI_API_KEY not configured; answered directly from live PostgreSQL shop records.',
      },
      intelligence: intel,
    };
  }

  try {
    const facts = buildMinimizedShopFacts(intel);
    const prompt = `You are the SONAR AI Business Assistant for an Indian jewellery shop.
Answer the staff question ONLY using the verified PostgreSQL business facts below. Never invent products, customers, prices, or financial figures. Use clear, non-technical language helpful to an Indian jeweller. Respect role scope strictly.

VERIFIED SHOP DATA:
${facts}

STAFF QUESTION (${userRole}): "${question}"

Return concise JSON with keys "answer", "evidence", and "recommendation".`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            evidence: { type: Type.STRING },
            recommendation: { type: Type.STRING },
          },
          required: ['answer', 'evidence', 'recommendation'],
        },
      },
    });

    const raw = (response.text || '').replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(raw);

    if (parsed && typeof parsed.answer === 'string' && parsed.answer.trim()) {
      return {
        result: {
          answer: parsed.answer.trim(),
          evidence: typeof parsed.evidence === 'string' && parsed.evidence.trim() ? parsed.evidence.trim() : deterministic.evidence,
          recommendation:
            typeof parsed.recommendation === 'string' && parsed.recommendation.trim()
              ? parsed.recommendation.trim()
              : deterministic.recommendation,
          confidence: 'AI Narrative + Verified Shop Records',
          aiServiceUsed: 'gemini-4-hydrogen',
          supportingData: deterministic.supportingData,
        },
        intelligence: intel,
      };
    }
  } catch (err: any) {
    console.warn('Gemini assistant fallback to deterministic DB engine:', err?.message || err);
    return {
      result: {
        ...deterministic,
        aiServiceUsed: 'deterministic_db_only',
        aiFallbackReason: 'AI narrative service temporarily unavailable; verified database metrics returned.',
      },
      intelligence: intel,
    };
  }

  return {
    result: {
      ...deterministic,
      aiServiceUsed: 'deterministic_db_only',
      aiFallbackReason: 'Verified database metrics returned.',
    },
    intelligence: intel,
  };
}

// Authenticated Business Copilot (backwards-compatible endpoint powered by hybrid PostgreSQL + Gemini engine)
router.post('/gemini/copilot', authenticate, aiLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    if (!query || query.length > 1000) {
      return res.status(400).json({ error: 'Valid business question (max 1000 chars) is required.' });
    }

    const shopId = req.user!.shopId;
    if (shopId === 'platform') {
      return res.status(400).json({ error: 'Select a specific shop workspace for shop AI queries.' });
    }

    const { result } = await answerShopQuestionWithHybridAi(shopId, req.user!.role, query);
    res.json(result);
  } catch (err: any) {
    console.error('Gemini Copilot error:', err);
    res.status(500).json({ error: 'Unable to process AI query.' });
  }
});

// Authenticated Demand Forecast (Owner / Manager only; grounded in live DB replenishment metrics)
router.post('/gemini/demand-forecast', authenticate, requireRole('owner', 'manager'), aiLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.user!.shopId;
    if (shopId === 'platform') {
      return res.status(400).json({ error: 'Select a specific shop workspace for demand forecast.' });
    }

    const intel = await getShopIntelligence(shopId, req.user!.role);
    const deterministicRecs = intel.inventoryIntelligence.replenishmentAdvice.slice(0, 4).map((r) => ({
      category: r.label,
      reason: r.reason,
      priority: r.priority,
    }));

    const ai = getAiClient();
    if (!ai) {
      return res.json({
        recommendations: deterministicRecs,
        forecastStatus: intel.salesForecasting.forecastStatus,
        confidenceLabel: intel.salesForecasting.confidenceLabel,
        aiServiceUsed: 'deterministic_db_only',
      });
    }

    try {
      const summary = intel.inventoryIntelligence.metalBreakdown
        .map((m) => `${m.label}: available=${m.availablePieces}, sold=${m.soldPieces}, netWt=${m.netWeightGrams}g`)
        .join('; ');
      const prompt = `Analyze this Indian jewellery shop category stock & sales summary (${summary}; total completed bills: ${intel.overview.completedBillsTotal}). Recommend up to 3 replenishment priorities strictly based on these figures (never auto-order, advisory only).`;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    priority: { type: Type.STRING },
                  },
                  required: ['category', 'reason', 'priority'],
                },
              },
            },
            required: ['recommendations'],
          },
        },
      });

      const parsed = JSON.parse((response.text || '').replace(/```json|```/g, '').trim());
      if (Array.isArray(parsed?.recommendations) && parsed.recommendations.length > 0) {
        return res.json({
          recommendations: parsed.recommendations.slice(0, 4),
          forecastStatus: intel.salesForecasting.forecastStatus,
          confidenceLabel: intel.salesForecasting.confidenceLabel,
          aiServiceUsed: 'gemini-4-hydrogen',
        });
      }
    } catch {
      // Fallback cleanly to verified deterministic replenishment advice
    }

    res.json({
      recommendations: deterministicRecs,
      forecastStatus: intel.salesForecasting.forecastStatus,
      confidenceLabel: intel.salesForecasting.confidenceLabel,
      aiServiceUsed: 'deterministic_db_only',
    });
  } catch (err: any) {
    console.error('Gemini forecast error:', err);
    res.status(500).json({ error: 'Unable to generate stock forecast.' });
  }
});

// Public Storefront Shopping Assistant (scoped strictly to the shop's published catalog in PostgreSQL)
router.post('/public/store/:shopSlug/assistant', publicLimiter, async (req, res) => {
  try {
    const slug = (req.params.shopSlug || '').toLowerCase().trim();
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    if (!message || message.length > 500) {
      return res.status(400).json({ error: 'Please enter a short shopping question.' });
    }

    const [shop] = await db.select().from(shops).where(eq(shops.slug, slug)).limit(1);
    if (!shop || shop.status === 'suspended') {
      return res.status(404).json({ error: 'Shop not available.' });
    }

    const catalog = await db
      .select()
      .from(products)
      .where(and(eq(products.shopId, shop.id), eq(products.showOnline, true), eq(products.status, 'available')));

    const available = catalog.filter((p) => p.stockCount > 0);
    const ai = getAiClient();
    if (!ai) {
      const sample = available
        .slice(0, 3)
        .map((p) => `${p.purity} ${p.name}${p.showPriceOnline ? ` (₹${p.sellingPrice.toLocaleString('en-IN')})` : ''}`)
        .join(', ');
      return res.json({
        reply: available.length
          ? `Welcome to ${shop.name}! We currently have ${available.length} hallmarked pieces ready to view in our showroom, including ${sample}. You can reserve any piece online for a private showroom viewing (no home delivery).`
          : `Welcome to ${shop.name}! Contact our showroom desk to arrange a custom viewing appointment.`,
      });
    }

    const catalogLines = available
      .slice(0, 20)
      .map((p) => `- ${p.purity} ${p.name}${p.showPriceOnline ? ` (₹${p.sellingPrice.toLocaleString('en-IN')})` : ''}`)
      .join('\n');

    const prompt = `You are the polite shopping assistant for "${shop.name}" on SONAR.
Customer asks: "${message}"

Available catalog in this showroom:
${catalogLines || 'Custom showroom jewellery on order'}

Respond warmly in max 3 concise sentences. Only suggest items listed above and invite them to book a showroom viewing (no home delivery).`;

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
    });

    res.json({ reply: response.text });
  } catch (err: any) {
    console.error('Public assistant error:', err);
    res.status(502).json({ error: 'Assistant temporarily unavailable.' });
  }
});

export default router;
