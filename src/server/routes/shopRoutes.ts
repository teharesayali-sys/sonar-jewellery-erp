import express, { type NextFunction, type Response } from 'express';
const { Router } = express;
import crypto from 'crypto';
import { z } from 'zod';
import { and, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  aiAlertStates,
  appointments,
  auditLogs,
  bookings,
  branches,
  categories,
  customers,
  digitalPassports,
  draftBills,
  expenses,
  inventoryMovements,
  karigarJobs,
  karigarProfiles,
  metalRateHistory,
  metalRates,
  oldGoldExchanges,
  products,
  purchases,
  repairs,
  saleReturns,
  sales,
  sessions,
  shops,
  shopSupportGrants,
  storeSettings,
  suppliers,
  taxSettings,
  users,
} from '../../db/schema.ts';
import {
  calculateOldGoldExchange,
  calculateProductPrice,
  computeFineWeight,
  getDefaultHsnCode,
  resolveGstPercent,
  splitGstAmount,
} from '../../shared/jewelleryMath.ts';
import {
  ALLOWED_STAFF_ROLES,
  generateResetToken,
  hashPassword,
  sanitizeImageUrl,
  validatePasswordStrength,
} from '../security.ts';
import {
  aiLimiter,
  authenticate,
  type AuthenticatedRequest,
  requireRole,
  requireShopAccess,
} from '../middleware.ts';
import { recordAuditLog } from '../auditService.ts';
import {
  convertReportToCsv,
  generateShopBusinessReport,
  getShopIntelligence,
  type ReportType,
} from '../analyticsService.ts';
import { answerShopQuestionWithHybridAi } from './aiRoutes.ts';

const router = Router({ mergeParams: true });

// All shop routes require authentication + strict tenant access validation
router.use(authenticate, requireShopAccess);

function requireShopRole(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    // platform_admin is allowed only if requireShopAccess already verified an active shopSupportGrant
    if (req.user.role === 'platform_admin' || allowedRoles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({
      error: `Access denied: Role "${req.user.role}" does not have permission for this action.`,
    });
  };
}

function stripSensitiveProductFields(p: any, role: string) {
  if (role === 'salesperson') {
    const {
      purchaseCost: _pc,
      supplierId: _sup,
      karigarId: _kar,
      internalNotes: _notes,
      ...safe
    } = p;
    return safe;
  }
  return p;
}

function sanitizeGalleryImages(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = sanitizeImageUrl(item);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

function csvCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

async function validateShopReferences(
  executor: any,
  shopId: string,
  supplierId?: string | null,
  karigarId?: string | null
): Promise<string | null> {
  if (supplierId) {
    const sup = await executor
      .select({ id: suppliers.id })
      .from(suppliers)
      .where(and(eq(suppliers.id, supplierId), eq(suppliers.shopId, shopId)))
      .limit(1);
    if (!sup[0]) return 'Selected supplier does not belong to this shop.';
  }
  if (karigarId) {
    const kar = await executor
      .select({ id: karigarProfiles.id })
      .from(karigarProfiles)
      .where(and(eq(karigarProfiles.id, karigarId), eq(karigarProfiles.shopId, shopId)))
      .limit(1);
    if (!kar[0]) return 'Selected karigar does not belong to this shop.';
  }
  return null;
}

// -------------------------------------------------------------
// PRODUCTS & INVENTORY
// -------------------------------------------------------------
router.get('/products', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const includeArchived = req.query.includeArchived === 'true';
    const categoryFilter = typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const searchFilter = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    let rows = await db
      .select()
      .from(products)
      .where(eq(products.shopId, shopId))
      .orderBy(desc(products.createdAt));

    if (!includeArchived) {
      rows = rows.filter((p) => !p.isArchived && p.status !== 'archived');
    }
    if (categoryFilter && categoryFilter !== 'all') {
      rows = rows.filter((p) => p.category.toLowerCase() === categoryFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      if (statusFilter === 'low_stock') {
        rows = rows.filter((p) => !p.isArchived && p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold ?? 2));
      } else if (statusFilter === 'out_of_stock') {
        rows = rows.filter((p) => !p.isArchived && p.stockCount === 0);
      } else if (statusFilter === 'archived') {
        rows = rows.filter((p) => p.isArchived || p.status === 'archived');
      } else {
        rows = rows.filter((p) => p.status.toLowerCase() === statusFilter);
      }
    }
    if (searchFilter) {
      rows = rows.filter(
        (p) =>
          p.name.toLowerCase().includes(searchFilter) ||
          p.sku.toLowerCase().includes(searchFilter) ||
          p.barcode.toLowerCase().includes(searchFilter) ||
          (p.huid || '').toLowerCase().includes(searchFilter) ||
          (p.subcategory || '').toLowerCase().includes(searchFilter)
      );
    }

    res.json({ products: rows.map((p) => stripSensitiveProductFields(p, req.user!.role)) });
  } catch (err) {
    console.error('List products error:', err);
    res.status(500).json({ error: 'Failed to load products.' });
  }
});

// Live inventory valuation, alerts, and dashboard summary
router.get('/inventory/summary', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const isSalesperson = req.user!.role === 'salesperson';

    const [allProducts, ratesRows, recentMovs] = await Promise.all([
      db.select().from(products).where(eq(products.shopId, shopId)).orderBy(desc(products.createdAt)),
      db.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1),
      db
        .select()
        .from(inventoryMovements)
        .where(eq(inventoryMovements.shopId, shopId))
        .orderBy(desc(inventoryMovements.timestamp))
        .limit(10),
    ]);

    const taxRow = (await db.select().from(taxSettings).where(eq(taxSettings.shopId, shopId)).limit(1))[0];
    const ratesRow = ratesRows[0] || null;

    const activeProducts = allProducts.filter((p) => !p.isArchived && p.status !== 'archived');
    const archivedProducts = allProducts.filter((p) => p.isArchived || p.status === 'archived');
    const totalStockQuantity = activeProducts.reduce((sum, p) => sum + Math.max(0, p.stockCount || 0), 0);

    const lowStockProducts = activeProducts.filter(
      (p) => p.stockCount > 0 && p.stockCount <= (p.lowStockThreshold ?? 2)
    );
    const outOfStockProducts = activeProducts.filter((p) => p.stockCount === 0);

    let actualPurchaseCostTotal = 0;
    let estimatedMetalValuationTotal = 0;
    let estimatedRetailValueTotal = 0;
    let totalGrossWeight = 0;
    let totalNetWeight = 0;
    let totalFineWeight = 0;

    const categoryMap = new Map<
      string,
      {
        category: string;
        productCount: number;
        stockQty: number;
        totalNetWeight: number;
        actualPurchaseCost: number;
        estimatedValue: number;
      }
    >();

    for (const p of activeProducts) {
      const qty = Math.max(0, p.stockCount || 0);
      const unitPurchase = Math.max(0, Number(p.purchaseCost) || 0);
      actualPurchaseCostTotal += unitPurchase * qty;
      totalGrossWeight += (Number(p.grossWeight) || 0) * qty;
      totalNetWeight += (Number(p.netWeight) || 0) * qty;
      totalFineWeight += (Number(p.fineWeight) || 0) * qty;

      let unitEstimate = 0;
      let unitMetalOnly = 0;
      if (ratesRow) {
        const calc = calculateProductPrice(
          p.netWeight,
          p.category,
          p.purity,
          p.makingChargeType,
          p.makingChargeValue,
          p.wastagePercent,
          p.stoneCharges,
          ratesRow,
          {
            metalType: p.metalType,
            taxApplicable: p.taxApplicable,
            taxRate: p.taxRate,
            taxSettings: taxRow as any,
            isTaxInvoice: true,
          }
        );
        if (calc.metalRate > 0) {
          unitMetalOnly = calc.metalValue + calc.stoneCharges;
          unitEstimate = calc.totalSellingPrice;
        } else {
          unitMetalOnly = Number(p.sellingPrice) || 0;
          unitEstimate = Number(p.sellingPrice) || 0;
        }
      } else {
        unitMetalOnly = Number(p.sellingPrice) || 0;
        unitEstimate = Number(p.sellingPrice) || 0;
      }

      estimatedMetalValuationTotal += unitMetalOnly * qty;
      estimatedRetailValueTotal += unitEstimate * qty;

      const key = (p.category || 'other').toLowerCase();
      const existing = categoryMap.get(key) || {
        category: key,
        productCount: 0,
        stockQty: 0,
        totalNetWeight: 0,
        actualPurchaseCost: 0,
        estimatedValue: 0,
      };
      existing.productCount += 1;
      existing.stockQty += qty;
      existing.totalNetWeight = Number((existing.totalNetWeight + (Number(p.netWeight) || 0) * qty).toFixed(3));
      existing.actualPurchaseCost += Math.round(unitPurchase * qty);
      existing.estimatedValue += Math.round(unitEstimate * qty);
      categoryMap.set(key, existing);
    }

    const categoryBreakdown = Array.from(categoryMap.values())
      .map((entry) =>
        isSalesperson
          ? {
              category: entry.category,
              productCount: entry.productCount,
              stockQty: entry.stockQty,
              totalNetWeight: entry.totalNetWeight,
              actualPurchaseCost: null,
              estimatedValue: entry.estimatedValue,
            }
          : entry
      )
      .sort((a, b) => b.stockQty - a.stockQty);

    res.json({
      totalActiveProducts: activeProducts.length,
      totalArchivedProducts: archivedProducts.length,
      totalStockQuantity,
      lowStockCount: lowStockProducts.length,
      outOfStockCount: outOfStockProducts.length,
      lowStockProducts: lowStockProducts.slice(0, 12).map((p) => stripSensitiveProductFields(p, req.user!.role)),
      outOfStockProducts: outOfStockProducts.slice(0, 12).map((p) => stripSensitiveProductFields(p, req.user!.role)),
      totalGrossWeight: Number(totalGrossWeight.toFixed(3)),
      totalNetWeight: Number(totalNetWeight.toFixed(3)),
      totalFineWeight: Number(totalFineWeight.toFixed(3)),
      actualPurchaseCost: isSalesperson ? null : Math.round(actualPurchaseCostTotal),
      estimatedMetalValue: isSalesperson ? null : Math.round(estimatedMetalValuationTotal),
      estimatedInventoryValue: isSalesperson ? null : Math.round(estimatedRetailValueTotal),
      valuationHasLiveRates: Boolean(ratesRow),
      ratesUpdatedAt: ratesRow?.updatedAt || null,
      ratesSnapshot: ratesRow
        ? {
            gold24k: ratesRow.gold24k,
            gold22k: ratesRow.gold22k,
            gold18k: ratesRow.gold18k,
            silver999: ratesRow.silver999,
            silver925: ratesRow.silver925,
            platinum950: ratesRow.platinum950,
          }
        : null,
      categoryBreakdown,
      recentlyAddedProducts: activeProducts.slice(0, 6).map((p) => stripSensitiveProductFields(p, req.user!.role)),
      recentMovements: recentMovs,
    });
  } catch (err) {
    console.error('Inventory summary error:', err);
    res.status(500).json({ error: 'Failed to calculate inventory summary.' });
  }
});

// Exact barcode or SKU lookup for scanner & POS
router.get('/products/barcode/:code', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const code = decodeURIComponent(req.params.code || '').trim();
    if (!code) return res.status(400).json({ error: 'Barcode or SKU is required.' });

    const rows = await db
      .select()
      .from(products)
      .where(
        and(
          eq(products.shopId, shopId),
          sql`(lower(${products.barcode}) = lower(${code}) OR lower(${products.sku}) = lower(${code}))`
        )
      )
      .limit(1);

    if (!rows[0]) {
      return res.status(404).json({ error: `No product found for barcode or SKU "${code}".` });
    }

    res.json({ product: stripSensitiveProductFields(rows[0], req.user!.role) });
  } catch (err) {
    console.error('Barcode lookup error:', err);
    res.status(500).json({ error: 'Failed to look up barcode.' });
  }
});

// Safe CSV export with formula injection neutralization
router.get('/inventory/export', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const includeArchived = req.query.includeArchived === 'true';
    const rows = await db
      .select()
      .from(products)
      .where(eq(products.shopId, shopId))
      .orderBy(desc(products.createdAt));

    const filtered = includeArchived ? rows : rows.filter((p) => !p.isArchived && p.status !== 'archived');

    const headers = [
      'SKU',
      'Barcode',
      'Name',
      'Category',
      'Subcategory',
      'MetalType',
      'Purity',
      'GrossWeight',
      'StoneWeight',
      'NetWeight',
      'FineWeight',
      'MakingChargeType',
      'MakingChargeValue',
      'WastagePercent',
      'StoneCharges',
      'StoneDetails',
      'HUID',
      'HSNCode',
      'PurchaseCost',
      'SellingPrice',
      'StockCount',
      'LowStockThreshold',
      'Status',
      'Location',
      'ShowOnline',
      'AllowBooking',
      'DateAdded',
    ];

    const lines = [headers.map(csvCell).join(',')];
    for (const p of filtered) {
      lines.push(
        [
          p.sku,
          p.barcode,
          p.name,
          p.category,
          p.subcategory,
          p.metalType,
          p.purity,
          p.grossWeight,
          p.stoneWeight,
          p.netWeight,
          p.fineWeight,
          p.makingChargeType,
          p.makingChargeValue,
          p.wastagePercent,
          p.stoneCharges,
          p.stoneDetails,
          p.huid,
          p.hsnCode,
          p.purchaseCost,
          p.sellingPrice,
          p.stockCount,
          p.lowStockThreshold,
          p.status,
          p.location,
          p.showOnline ? 'yes' : 'no',
          p.allowBooking ? 'yes' : 'no',
          p.createdAt ? new Date(p.createdAt).toISOString().slice(0, 10) : '',
        ]
          .map(csvCell)
          .join(',')
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="sonar-inventory-${new Date().toISOString().slice(0, 10)}.csv"`
    );
    res.send(lines.join('\r\n'));
  } catch (err) {
    console.error('Export inventory CSV error:', err);
    res.status(500).json({ error: 'Failed to export inventory CSV.' });
  }
});

const productInputSchema = z.object({
  id: z.string().optional(),
  branchId: z.string().optional().default('main'),
  sku: z.string().trim().min(2).max(60),
  barcode: z.string().trim().max(60).optional().default(''),
  huid: z.string().trim().max(30).optional().default(''),
  hsnCode: z.string().trim().max(15).optional(),
  name: z.string().trim().min(2).max(200),
  category: z.string().trim().min(1).max(50),
  subcategory: z.string().trim().max(50).optional().default('custom'),
  collection: z.string().trim().max(100).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  imageUrl: z.string().max(300000).optional().default(''),
  galleryImages: z.array(z.string().max(300000)).max(8).optional().default([]),
  grossWeight: z.number().min(0),
  stoneWeight: z.number().min(0).optional().default(0),
  netWeight: z.number().min(0).optional(),
  metalType: z.string().optional(),
  purity: z.string().trim().min(1).max(40),
  makingChargeType: z.enum(['per_gram', 'percentage', 'fixed', 'flat']).optional().default('per_gram'),
  makingChargeValue: z.number().min(0).optional().default(0),
  wastagePercent: z.number().min(0).max(50).optional().default(0),
  stoneCharges: z.number().min(0).optional().default(0),
  stoneDetails: z.string().max(1000).optional().default(''),
  purchaseCost: z.number().min(0).optional().default(0),
  sellingPrice: z.number().min(0).optional(),
  taxApplicable: z.boolean().optional().default(true),
  taxRate: z.number().min(0).max(28).optional().default(3),
  showOnline: z.boolean().optional().default(true),
  allowBooking: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  showPriceOnline: z.boolean().optional().default(true),
  showWeightOnline: z.boolean().optional().default(true),
  diamonds: z.array(z.any()).optional().default([]),
  gemstones: z.array(z.any()).optional().default([]),
  status: z.string().optional().default('available'),
  location: z.string().optional().default('main_counter'),
  stockCount: z.number().int().min(0).optional().default(1),
  lowStockThreshold: z.number().int().min(0).max(1000).optional().default(2),
  supplierId: z.string().nullable().optional(),
  karigarId: z.string().nullable().optional(),
  internalNotes: z.string().max(1000).optional().default(''),
});

router.post('/products', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const parsed = productInputSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product details.' });
    }

    const input = parsed.data;
    if (input.stoneWeight > input.grossWeight) {
      return res.status(400).json({ error: 'Stone weight cannot exceed gross weight.' });
    }
    const netWeight =
      input.netWeight !== undefined
        ? Math.max(0, Number(input.netWeight.toFixed(3)))
        : Number(Math.max(0, input.grossWeight - input.stoneWeight).toFixed(3));

    const metalType = input.metalType || input.category;
    const fineWeight = computeFineWeight(netWeight, input.purity, metalType);
    const ratesRow = (await db.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1))[0];
    const taxRow = (await db.select().from(taxSettings).where(eq(taxSettings.shopId, shopId)).limit(1))[0];

    let sellingPrice = input.sellingPrice ?? 0;
    if (ratesRow) {
      const calc = calculateProductPrice(
        netWeight,
        input.category,
        input.purity,
        input.makingChargeType,
        input.makingChargeValue,
        input.wastagePercent,
        input.stoneCharges,
        ratesRow,
        {
          metalType,
          taxApplicable: input.taxApplicable,
          taxRate: input.taxRate,
          taxSettings: taxRow as any,
          isTaxInvoice: true,
        }
      );
      if (calc.metalRate > 0) {
        sellingPrice = calc.totalSellingPrice;
      }
    }

    const cleanSku = input.sku.trim().toUpperCase();
    const cleanGallery = sanitizeGalleryImages(input.galleryImages);
    const cleanPrimary = sanitizeImageUrl(input.imageUrl) || cleanGallery[0] || '';
    const mergedGallery =
      cleanPrimary && !cleanGallery.includes(cleanPrimary)
        ? [cleanPrimary, ...cleanGallery].slice(0, 8)
        : cleanGallery;

    const txOutcome = await db.transaction(async (tx) => {
      const refError = await validateShopReferences(tx, shopId, input.supplierId, input.karigarId);
      if (refError) return { error: refError, status: 400 as const };

      const existingSku = await tx
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.shopId, shopId), sql`lower(${products.sku}) = lower(${cleanSku})`))
        .limit(1);
      if (existingSku.length > 0) {
        return { error: `SKU "${cleanSku}" already exists in your shop catalog.`, status: 409 as const };
      }

      const now = new Date();
      const id =
        input.id && !input.id.startsWith('new_') && !input.id.startsWith('prod_new_')
          ? input.id
          : `prod_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const barcodeValue =
        input.barcode.trim() || `SNR${now.getFullYear().toString().slice(-2)}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const [created] = await tx
        .insert(products)
        .values({
          id,
          shopId,
          branchId: input.branchId,
          sku: cleanSku,
          barcode: barcodeValue,
          huid: input.huid.toUpperCase().trim(),
          hsnCode: input.hsnCode || getDefaultHsnCode(input.category),
          name: input.name.trim(),
          category: input.category.toLowerCase(),
          subcategory: input.subcategory,
          collection: input.collection,
          description: input.description,
          imageUrl: cleanPrimary,
          galleryImages: mergedGallery,
          grossWeight: input.grossWeight,
          stoneWeight: input.stoneWeight,
          netWeight,
          metalType,
          purity: input.purity,
          fineWeight,
          makingChargeType: input.makingChargeType === 'flat' ? 'fixed' : input.makingChargeType,
          makingChargeValue: input.makingChargeValue,
          wastagePercent: input.wastagePercent,
          stoneCharges: input.stoneCharges,
          stoneDetails: input.stoneDetails,
          purchaseCost: input.purchaseCost,
          sellingPrice,
          taxApplicable: input.taxApplicable,
          taxRate: input.taxRate,
          showOnline: input.showOnline,
          allowBooking: input.allowBooking,
          isFeatured: input.isFeatured,
          showPriceOnline: input.showPriceOnline,
          showWeightOnline: input.showWeightOnline,
          diamonds: input.diamonds,
          gemstones: input.gemstones,
          status: input.stockCount === 0 ? 'sold' : input.status,
          location: input.location,
          stockCount: input.stockCount,
          lowStockThreshold: input.lowStockThreshold,
          supplierId: input.supplierId || null,
          karigarId: input.karigarId || null,
          internalNotes: input.internalNotes,
          isArchived: false,
          createdAt: now,
          updatedAt: now,
          lastMovedAt: now,
        })
        .returning();

      await tx.insert(inventoryMovements).values({
        id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        productId: created.id,
        productName: created.name,
        sku: created.sku,
        movementType: 'initial',
        quantity: created.stockCount,
        previousStock: 0,
        newStock: created.stockCount,
        fromLocation: 'new_entry',
        toLocation: created.location,
        fromStatus: 'new',
        toStatus: created.status,
        reason: 'Opening stock added on product creation',
        performedBy: req.user!.name,
        performedByUserId: req.user!.id,
        notes: input.internalNotes ? 'Product registered with private notes' : '',
        timestamp: now,
      });

      return { product: created };
    });

    if ('error' in txOutcome) {
      return res.status(txOutcome.status ?? 400).json({ error: txOutcome.error });
    }

    const created = txOutcome.product;
    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PRODUCT_CREATED',
      entityType: 'Product',
      entityId: created.id,
      newValue: { sku: created.sku, name: created.name, stockCount: created.stockCount, sellingPrice: created.sellingPrice },
      ipAddress: req.ip || '',
      details: `Added product ${created.name} (SKU: ${created.sku}, Stock: ${created.stockCount})`,
    });

    res.status(201).json({ product: created });
  } catch (err: any) {
    if (err?.code === '23505' || err?.cause?.code === '23505') {
      return res.status(409).json({ error: 'A product with this SKU already exists in your shop catalog.' });
    }
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Failed to create product.' });
  }
});

router.put('/products/:id', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const body = req.body || {};

    const txOutcome = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, shopId)))
        .for('update');
      const existing = locked[0];
      if (!existing) return { error: 'Product not found in this shop.', status: 404 as const };

      const nextSupplierId = body.supplierId !== undefined ? body.supplierId || null : existing.supplierId;
      const nextKarigarId = body.karigarId !== undefined ? body.karigarId || null : existing.karigarId;
      const refError = await validateShopReferences(tx, shopId, nextSupplierId, nextKarigarId);
      if (refError) return { error: refError, status: 400 as const };

      const nextSku = body.sku !== undefined ? String(body.sku).trim().toUpperCase() : existing.sku;
      if (nextSku.length < 2) return { error: 'Valid SKU is required.', status: 400 as const };
      if (nextSku.toLowerCase() !== existing.sku.toLowerCase()) {
        const dup = await tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.shopId, shopId), sql`lower(${products.sku}) = lower(${nextSku})`))
          .limit(1);
        if (dup[0] && dup[0].id !== existing.id) {
          return { error: `SKU "${nextSku}" is already used by another product.`, status: 409 as const };
        }
      }

      const grossWeight = body.grossWeight !== undefined ? Number(body.grossWeight) : existing.grossWeight;
      const stoneWeight = body.stoneWeight !== undefined ? Number(body.stoneWeight) : existing.stoneWeight;
      if (!Number.isFinite(grossWeight) || !Number.isFinite(stoneWeight) || grossWeight < 0 || stoneWeight < 0 || stoneWeight > grossWeight) {
        return { error: 'Invalid gross/stone weights (stone weight cannot exceed gross weight).', status: 400 as const };
      }

      const netWeight = Number((grossWeight - stoneWeight).toFixed(3));
      const category = body.category !== undefined ? String(body.category).toLowerCase().trim() : existing.category;
      const metalType = body.metalType !== undefined ? String(body.metalType).toLowerCase().trim() : existing.metalType;
      const purity = body.purity !== undefined ? String(body.purity).trim() : existing.purity;
      const fineWeight = computeFineWeight(netWeight, purity, metalType);

      const ratesRow = (await tx.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1))[0];
      const taxRow = (await tx.select().from(taxSettings).where(eq(taxSettings.shopId, shopId)).limit(1))[0];

      let sellingPrice = body.sellingPrice !== undefined ? Math.max(0, Number(body.sellingPrice) || 0) : existing.sellingPrice;
      const makingChargeTypeRaw = body.makingChargeType ?? existing.makingChargeType;
      const makingChargeType = makingChargeTypeRaw === 'flat' ? 'fixed' : makingChargeTypeRaw;
      const makingChargeValue =
        body.makingChargeValue !== undefined ? Math.max(0, Number(body.makingChargeValue) || 0) : existing.makingChargeValue;
      const wastagePercent =
        body.wastagePercent !== undefined ? Math.max(0, Number(body.wastagePercent) || 0) : existing.wastagePercent;
      const stoneCharges =
        body.stoneCharges !== undefined ? Math.max(0, Number(body.stoneCharges) || 0) : existing.stoneCharges;
      const taxApplicable = body.taxApplicable !== undefined ? Boolean(body.taxApplicable) : existing.taxApplicable;
      const taxRate = body.taxRate !== undefined ? Math.max(0, Math.min(28, Number(body.taxRate) || 0)) : existing.taxRate;

      if (ratesRow) {
        const calc = calculateProductPrice(
          netWeight,
          category,
          purity,
          makingChargeType,
          makingChargeValue,
          wastagePercent,
          stoneCharges,
          ratesRow,
          {
            metalType,
            taxApplicable,
            taxRate,
            taxSettings: taxRow as any,
            isTaxInvoice: true,
          }
        );
        if (calc.metalRate > 0) {
          sellingPrice = calc.totalSellingPrice;
        }
      }

      if (body.stockCount !== undefined && (!Number.isInteger(Number(body.stockCount)) || Number(body.stockCount) < 0)) {
        return { error: 'Stock count must be a non-negative integer.', status: 400 as const };
      }
      const stockCount = body.stockCount !== undefined ? Number(body.stockCount) : existing.stockCount;
      const nextLocation = body.location ?? existing.location;
      const nextStatus =
        existing.isArchived
          ? 'archived'
          : body.status ?? (stockCount === 0 ? 'sold' : existing.status === 'sold' && stockCount > 0 ? 'available' : existing.status);

      const cleanGallery =
        body.galleryImages !== undefined
          ? sanitizeGalleryImages(body.galleryImages)
          : Array.isArray(existing.galleryImages)
          ? (existing.galleryImages as string[])
          : [];
      const cleanPrimary =
        body.imageUrl !== undefined ? sanitizeImageUrl(body.imageUrl) : existing.imageUrl;
      const mergedGallery =
        cleanPrimary && !cleanGallery.includes(cleanPrimary)
          ? [cleanPrimary, ...cleanGallery].slice(0, 8)
          : cleanGallery;

      const now = new Date();
      const [updated] = await tx
        .update(products)
        .set({
          name: body.name !== undefined ? String(body.name).trim() : existing.name,
          sku: nextSku,
          barcode: body.barcode !== undefined ? String(body.barcode).trim() : existing.barcode,
          huid: body.huid !== undefined ? String(body.huid).toUpperCase().trim() : existing.huid,
          hsnCode: body.hsnCode !== undefined ? String(body.hsnCode).trim() : existing.hsnCode,
          category,
          subcategory: body.subcategory ?? existing.subcategory,
          collection: body.collection ?? existing.collection,
          description: body.description ?? existing.description,
          imageUrl: cleanPrimary,
          galleryImages: mergedGallery,
          grossWeight,
          stoneWeight,
          netWeight,
          metalType,
          purity,
          fineWeight,
          makingChargeType,
          makingChargeValue,
          wastagePercent,
          stoneCharges,
          stoneDetails: body.stoneDetails !== undefined ? String(body.stoneDetails) : existing.stoneDetails,
          purchaseCost: body.purchaseCost !== undefined ? Math.max(0, Number(body.purchaseCost) || 0) : existing.purchaseCost,
          sellingPrice,
          taxApplicable,
          taxRate,
          showOnline: body.showOnline !== undefined ? Boolean(body.showOnline) : existing.showOnline,
          allowBooking: body.allowBooking !== undefined ? Boolean(body.allowBooking) : existing.allowBooking,
          isFeatured: body.isFeatured !== undefined ? Boolean(body.isFeatured) : existing.isFeatured,
          showPriceOnline: body.showPriceOnline !== undefined ? Boolean(body.showPriceOnline) : existing.showPriceOnline,
          showWeightOnline: body.showWeightOnline !== undefined ? Boolean(body.showWeightOnline) : existing.showWeightOnline,
          diamonds: Array.isArray(body.diamonds) ? body.diamonds : existing.diamonds,
          gemstones: Array.isArray(body.gemstones) ? body.gemstones : existing.gemstones,
          status: nextStatus,
          location: nextLocation,
          stockCount,
          lowStockThreshold:
            body.lowStockThreshold !== undefined
              ? Math.max(0, Math.floor(Number(body.lowStockThreshold) || 0))
              : existing.lowStockThreshold,
          supplierId: nextSupplierId,
          karigarId: nextKarigarId,
          internalNotes: body.internalNotes !== undefined ? String(body.internalNotes) : existing.internalNotes,
          updatedAt: now,
          lastMovedAt: stockCount !== existing.stockCount || nextLocation !== existing.location ? now : existing.lastMovedAt,
        })
        .where(and(eq(products.id, id), eq(products.shopId, shopId)))
        .returning();

      if (stockCount !== existing.stockCount) {
        await tx.insert(inventoryMovements).values({
          id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          productId: existing.id,
          productName: updated.name,
          sku: updated.sku,
          movementType: 'adjustment',
          quantity: stockCount - existing.stockCount,
          previousStock: existing.stockCount,
          newStock: stockCount,
          fromLocation: existing.location,
          toLocation: updated.location,
          fromStatus: existing.status,
          toStatus: updated.status,
          reason: body.adjustmentReason ? String(body.adjustmentReason) : 'Stock updated via Product Master edit',
          performedBy: req.user!.name,
          performedByUserId: req.user!.id,
          timestamp: now,
        });
      }

      return { updated, existing };
    });

    if ('error' in txOutcome) {
      return res.status(txOutcome.status ?? 400).json({ error: txOutcome.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PRODUCT_UPDATED',
      entityType: 'Product',
      entityId: id,
      previousValue: {
        sku: txOutcome.existing.sku,
        sellingPrice: txOutcome.existing.sellingPrice,
        stockCount: txOutcome.existing.stockCount,
        status: txOutcome.existing.status,
      },
      newValue: {
        sku: txOutcome.updated.sku,
        sellingPrice: txOutcome.updated.sellingPrice,
        stockCount: txOutcome.updated.stockCount,
        status: txOutcome.updated.status,
      },
      ipAddress: req.ip || '',
      details: `Updated product ${txOutcome.updated.name} (SKU: ${txOutcome.updated.sku})`,
    });

    res.json({ product: txOutcome.updated });
  } catch (err: any) {
    if (err?.code === '23505' || err?.cause?.code === '23505') {
      return res.status(409).json({ error: 'Another product in this shop already uses that SKU.' });
    }
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Failed to update product.' });
  }
});

// Duplicate product safely with fresh unique SKU/barcode
router.post('/products/:id/duplicate', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const requestedStock = req.body?.stockCount !== undefined ? Math.max(0, Math.floor(Number(req.body.stockCount) || 0)) : 0;

    const txOutcome = await db.transaction(async (tx) => {
      const origRows = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, shopId)))
        .limit(1);
      const orig = origRows[0];
      if (!orig) return { error: 'Source product not found.', status: 404 as const };

      const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
      const newSku = `${orig.sku}-C${suffix}`.slice(0, 60);
      const now = new Date();
      const newId = `prod_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      const newBarcode = `SNR${now.getFullYear().toString().slice(-2)}${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

      const [copy] = await tx
        .insert(products)
        .values({
          ...orig,
          id: newId,
          sku: newSku,
          barcode: newBarcode,
          huid: '', // HUID is unique per hallmarked article
          name: `${orig.name} (Copy)`,
          showOnline: false, // Keep offline until owner reviews
          allowBooking: orig.allowBooking,
          isFeatured: false,
          status: requestedStock > 0 ? 'available' : 'sold',
          stockCount: requestedStock,
          isArchived: false,
          createdAt: now,
          updatedAt: now,
          lastMovedAt: now,
        })
        .returning();

      await tx.insert(inventoryMovements).values({
        id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        productId: copy.id,
        productName: copy.name,
        sku: copy.sku,
        movementType: 'initial',
        quantity: requestedStock,
        previousStock: 0,
        newStock: requestedStock,
        fromLocation: 'duplicate',
        toLocation: copy.location,
        fromStatus: 'new',
        toStatus: copy.status,
        reason: `Duplicated from ${orig.sku}`,
        performedBy: req.user!.name,
        performedByUserId: req.user!.id,
        referenceId: orig.id,
        timestamp: now,
      });

      return { copy, orig };
    });

    if ('error' in txOutcome) {
      return res.status(txOutcome.status ?? 404).json({ error: txOutcome.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PRODUCT_DUPLICATED',
      entityType: 'Product',
      entityId: txOutcome.copy.id,
      newValue: { sourceSku: txOutcome.orig.sku, newSku: txOutcome.copy.sku },
      ipAddress: req.ip || '',
      details: `Duplicated ${txOutcome.orig.sku} to ${txOutcome.copy.sku}`,
    });

    res.status(201).json({ product: txOutcome.copy });
  } catch (err) {
    console.error('Duplicate product error:', err);
    res.status(500).json({ error: 'Failed to duplicate product.' });
  }
});

// Archive product (safe alternative to delete)
router.post('/products/:id/archive', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const reason = String(req.body?.reason || 'Archived by shop management').slice(0, 200);

    const txOutcome = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, shopId)))
        .for('update');
      const existing = locked[0];
      if (!existing) return { error: 'Product not found.', status: 404 as const };

      const now = new Date();
      const [updated] = await tx
        .update(products)
        .set({
          isArchived: true,
          status: 'archived',
          showOnline: false,
          allowBooking: false,
          updatedAt: now,
          lastMovedAt: now,
        })
        .where(eq(products.id, existing.id))
        .returning();

      await tx.insert(inventoryMovements).values({
        id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        productId: existing.id,
        productName: existing.name,
        sku: existing.sku,
        movementType: 'archive',
        quantity: 0,
        previousStock: existing.stockCount,
        newStock: existing.stockCount,
        fromLocation: existing.location,
        toLocation: existing.location,
        fromStatus: existing.status,
        toStatus: 'archived',
        reason,
        performedBy: req.user!.name,
        performedByUserId: req.user!.id,
        timestamp: now,
      });

      return { updated, prev: existing };
    });

    if ('error' in txOutcome) {
      return res.status(txOutcome.status ?? 404).json({ error: txOutcome.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PRODUCT_ARCHIVED',
      entityType: 'Product',
      entityId: id,
      previousValue: { status: txOutcome.prev.status, showOnline: txOutcome.prev.showOnline },
      newValue: { status: 'archived', isArchived: true, showOnline: false },
      ipAddress: req.ip || '',
      details: `Archived product ${txOutcome.updated.name} (${txOutcome.updated.sku}): ${reason}`,
    });

    res.json({ product: txOutcome.updated, message: 'Product archived safely.' });
  } catch (err) {
    console.error('Archive product error:', err);
    res.status(500).json({ error: 'Failed to archive product.' });
  }
});

// Restore archived product
router.post('/products/:id/restore', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;

    const txOutcome = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, shopId)))
        .for('update');
      const existing = locked[0];
      if (!existing) return { error: 'Product not found.', status: 404 as const };

      const now = new Date();
      const restoredStatus = existing.stockCount > 0 ? 'available' : 'sold';
      const [updated] = await tx
        .update(products)
        .set({
          isArchived: false,
          status: restoredStatus,
          updatedAt: now,
          lastMovedAt: now,
        })
        .where(eq(products.id, existing.id))
        .returning();

      await tx.insert(inventoryMovements).values({
        id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        productId: existing.id,
        productName: existing.name,
        sku: existing.sku,
        movementType: 'restore',
        quantity: 0,
        previousStock: existing.stockCount,
        newStock: existing.stockCount,
        fromLocation: existing.location,
        toLocation: existing.location,
        fromStatus: existing.status,
        toStatus: restoredStatus,
        reason: 'Restored from archive',
        performedBy: req.user!.name,
        performedByUserId: req.user!.id,
        timestamp: now,
      });

      return { updated };
    });

    if ('error' in txOutcome) {
      return res.status(txOutcome.status ?? 404).json({ error: txOutcome.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PRODUCT_RESTORED',
      entityType: 'Product',
      entityId: id,
      newValue: { status: txOutcome.updated.status, isArchived: false },
      ipAddress: req.ip || '',
      details: `Restored product ${txOutcome.updated.name} (${txOutcome.updated.sku}) from archive`,
    });

    res.json({ product: txOutcome.updated, message: 'Product restored successfully.' });
  } catch (err) {
    console.error('Restore product error:', err);
    res.status(500).json({ error: 'Failed to restore product.' });
  }
});

// Safe delete: checks bookings, digital passports, and sales invoices before deleting
router.delete('/products/:id', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;

    const txOutcome = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, shopId)))
        .for('update');
      const existing = locked[0];
      if (!existing) return { error: 'Product not found.', status: 404 as const };

      const [bkRefs, ppRefs, shopSales] = await Promise.all([
        tx.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.shopId, shopId), eq(bookings.productId, id))),
        tx
          .select({ id: digitalPassports.jewelleryId })
          .from(digitalPassports)
          .where(and(eq(digitalPassports.shopId, shopId), eq(digitalPassports.productId, id))),
        tx.select({ id: sales.id, items: sales.items }).from(sales).where(eq(sales.shopId, shopId)),
      ]);

      const saleRefCount = shopSales.filter(
        (s) => Array.isArray(s.items) && s.items.some((it: any) => it?.productId === id)
      ).length;

      if (bkRefs.length > 0 || ppRefs.length > 0 || saleRefCount > 0) {
        return {
          status: 409 as const,
          error: `Cannot permanently delete "${existing.name}" because it is linked to historical records (${saleRefCount} invoice(s), ${bkRefs.length} booking(s), ${ppRefs.length} passport(s)). Archive it instead to preserve audit & GST history.`,
          canArchive: true,
          references: { sales: saleRefCount, bookings: bkRefs.length, passports: ppRefs.length },
        };
      }

      await tx.delete(products).where(and(eq(products.id, id), eq(products.shopId, shopId)));
      return { deleted: existing };
    });

    if ('error' in txOutcome) {
      return res.status(txOutcome.status ?? 409).json(txOutcome);
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PRODUCT_DELETED',
      entityType: 'Product',
      entityId: id,
      previousValue: { sku: txOutcome.deleted.sku, name: txOutcome.deleted.name },
      ipAddress: req.ip || '',
      details: `Permanently deleted unreferenced product ${txOutcome.deleted.name} (${txOutcome.deleted.sku})`,
    });

    res.json({ message: 'Product deleted permanently.' });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Failed to delete product.' });
  }
});

// Inventory movement history with filters
router.get('/inventory-movements', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const productIdFilter = typeof req.query.productId === 'string' ? req.query.productId.trim() : '';
    const typeFilter = typeof req.query.movementType === 'string' ? req.query.movementType.trim().toLowerCase() : '';
    const searchFilter = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const limitNum = Math.min(500, Math.max(10, Number(req.query.limit) || 200));

    let movements = await db
      .select()
      .from(inventoryMovements)
      .where(eq(inventoryMovements.shopId, req.params.shopId))
      .orderBy(desc(inventoryMovements.timestamp))
      .limit(limitNum);

    if (productIdFilter) {
      movements = movements.filter((m) => m.productId === productIdFilter);
    }
    if (typeFilter && typeFilter !== 'all') {
      movements = movements.filter((m) => (m.movementType || '').toLowerCase() === typeFilter);
    }
    if (searchFilter) {
      movements = movements.filter(
        (m) =>
          m.productName.toLowerCase().includes(searchFilter) ||
          m.sku.toLowerCase().includes(searchFilter) ||
          m.reason.toLowerCase().includes(searchFilter) ||
          m.performedBy.toLowerCase().includes(searchFilter)
      );
    }

    res.json({ movements });
  } catch (err) {
    console.error('List inventory movements error:', err);
    res.status(500).json({ error: 'Failed to load stock movements.' });
  }
});

// Dedicated atomic stock-in, stock-out, adjustment, and transfer endpoint
router.post('/inventory/adjust', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      productId: z.string().min(1),
      movementType: z.enum(['stock_in', 'stock_out', 'adjustment', 'transfer']),
      quantity: z.number().int().optional(),
      newStockCount: z.number().int().min(0).optional(),
      toLocation: z.string().min(1).optional(),
      toStatus: z.string().min(1).optional(),
      reason: z.string().trim().min(2).max(200),
      notes: z.string().max(400).optional().default(''),
      referenceId: z.string().max(80).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid stock adjustment request.' });
    }
    const d = parsed.data;

    const txOutcome = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, d.productId), eq(products.shopId, shopId)))
        .for('update');
      const prod = locked[0];
      if (!prod) return { error: 'Product not found in this shop.', status: 404 as const };
      if (prod.isArchived || prod.status === 'archived') {
        return { error: 'Cannot adjust stock for an archived product. Restore it first.', status: 409 as const };
      }

      const prevStock = prod.stockCount;
      let nextStock = prevStock;

      if (d.movementType === 'stock_in') {
        if (!d.quantity || d.quantity <= 0) {
          return { error: 'Stock-in quantity must be a positive integer.', status: 400 as const };
        }
        nextStock = prevStock + d.quantity;
      } else if (d.movementType === 'stock_out') {
        if (!d.quantity || d.quantity <= 0) {
          return { error: 'Stock-out quantity must be a positive integer.', status: 400 as const };
        }
        nextStock = prevStock - d.quantity;
        if (nextStock < 0) {
          return {
            error: `Insufficient stock for "${prod.name}". Available: ${prevStock}, requested stock-out: ${d.quantity}.`,
            status: 400 as const,
          };
        }
      } else if (d.movementType === 'adjustment') {
        if (d.newStockCount !== undefined) {
          nextStock = d.newStockCount;
        } else if (d.quantity !== undefined) {
          nextStock = prevStock + d.quantity;
        } else {
          return { error: 'Provide either newStockCount or signed quantity delta for stock adjustment.', status: 400 as const };
        }
        if (nextStock < 0) {
          return { error: `Stock cannot go negative (attempted: ${nextStock}).`, status: 400 as const };
        }
      }

      const nextLocation = d.toLocation || prod.location;
      const autoStatus =
        nextStock === 0 && !d.toStatus && prod.status === 'available'
          ? 'sold'
          : nextStock > 0 && !d.toStatus && prod.status === 'sold'
          ? 'available'
          : prod.status;
      const nextStatus = d.toStatus || autoStatus;
      const deltaQty = nextStock - prevStock;
      const now = new Date();

      const [updated] = await tx
        .update(products)
        .set({
          stockCount: nextStock,
          location: nextLocation,
          status: nextStatus,
          lastMovedAt: now,
          updatedAt: now,
        })
        .where(eq(products.id, prod.id))
        .returning();

      const [movement] = await tx
        .insert(inventoryMovements)
        .values({
          id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          movementType: d.movementType,
          quantity: deltaQty,
          previousStock: prevStock,
          newStock: nextStock,
          fromLocation: prod.location,
          toLocation: nextLocation,
          fromStatus: prod.status,
          toStatus: nextStatus,
          reason: d.reason,
          performedBy: req.user!.name,
          performedByUserId: req.user!.id,
          referenceId: d.referenceId,
          notes: d.notes,
          timestamp: now,
        })
        .returning();

      return { updated, movement, prev: prod };
    });

    if ('error' in txOutcome) {
      return res.status(txOutcome.status ?? 400).json({ error: txOutcome.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: `STOCK_${d.movementType.toUpperCase()}`,
      entityType: 'Inventory',
      entityId: d.productId,
      previousValue: {
        stockCount: txOutcome.prev.stockCount,
        location: txOutcome.prev.location,
        status: txOutcome.prev.status,
      },
      newValue: {
        stockCount: txOutcome.updated.stockCount,
        location: txOutcome.updated.location,
        status: txOutcome.updated.status,
      },
      ipAddress: req.ip || '',
      details: `${d.movementType.toUpperCase()} on ${txOutcome.updated.sku}: ${txOutcome.prev.stockCount} -> ${txOutcome.updated.stockCount} (${d.reason})`,
    });

    res.json({
      product: stripSensitiveProductFields(txOutcome.updated, req.user!.role),
      movement: txOutcome.movement,
    });
  } catch (err) {
    console.error('Inventory adjust error:', err);
    res.status(500).json({ error: 'Failed to process inventory adjustment.' });
  }
});

// Inventory location/status movement & tray tracking (legacy-compatible)
router.post('/products/:id/move', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const schema = z.object({
      toLocation: z.string().min(1),
      toStatus: z.string().min(1),
      reason: z.string().min(2).max(200),
      notes: z.string().max(400).optional().default(''),
      stockAdjustment: z.number().int().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid destination location, status, and reason are required.' });
    }

    // Only owner/manager can adjust numeric stock counts manually
    if (parsed.data.stockAdjustment !== undefined && req.user!.role === 'salesperson') {
      return res.status(403).json({ error: 'Only Owner or Manager can adjust stock quantities.' });
    }

    const result = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, id), eq(products.shopId, shopId)))
        .for('update');
      const prod = locked[0];
      if (!prod) return { error: 'Product not found.', status: 404 as const };

      const prevStock = prod.stockCount;
      const nextStock =
        parsed.data.stockAdjustment !== undefined
          ? prevStock + parsed.data.stockAdjustment
          : prevStock;

      if (nextStock < 0) {
        return { error: `Stock cannot go negative. Available: ${prevStock}.`, status: 400 as const };
      }

      const deltaQty = nextStock - prevStock;
      const movType =
        parsed.data.stockAdjustment !== undefined && deltaQty !== 0
          ? deltaQty > 0
            ? 'stock_in'
            : 'stock_out'
          : 'transfer';
      const now = new Date();

      const [updated] = await tx
        .update(products)
        .set({
          location: parsed.data.toLocation,
          status: parsed.data.toStatus,
          stockCount: nextStock,
          lastMovedAt: now,
          updatedAt: now,
        })
        .where(eq(products.id, prod.id))
        .returning();

      const [movement] = await tx
        .insert(inventoryMovements)
        .values({
          id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          movementType: movType,
          quantity: deltaQty,
          previousStock: prevStock,
          newStock: nextStock,
          fromLocation: prod.location,
          toLocation: parsed.data.toLocation,
          fromStatus: prod.status,
          toStatus: parsed.data.toStatus,
          reason: parsed.data.reason,
          performedBy: req.user!.name,
          performedByUserId: req.user!.id,
          notes: parsed.data.notes,
          timestamp: now,
        })
        .returning();

      return { updated, movement, prev: prod };
    });

    if ('error' in result) return res.status(result.status ?? 400).json({ error: result.error });

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'STOCK_MOVEMENT',
      entityType: 'Inventory',
      entityId: id,
      previousValue: { location: result.prev.location, status: result.prev.status, stockCount: result.prev.stockCount },
      newValue: { location: result.updated.location, status: result.updated.status, stockCount: result.updated.stockCount },
      ipAddress: req.ip || '',
      details: `${result.updated.name} moved to ${result.updated.location} (${result.updated.status}): ${parsed.data.reason}`,
    });

    res.json({
      product: stripSensitiveProductFields(result.updated, req.user!.role),
      movement: result.movement,
    });
  } catch (err) {
    console.error('Stock move error:', err);
    res.status(500).json({ error: 'Failed to update stock movement.' });
  }
});

// Bulk CSV Import
router.post('/products/bulk-import', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const rows = Array.isArray(req.body?.products) ? req.body.products : [];
    if (rows.length === 0 || rows.length > 200) {
      return res.status(400).json({ error: 'Provide between 1 and 200 product rows.' });
    }

    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];

    await db.transaction(async (tx) => {
      for (let i = 0; i < rows.length; i++) {
        const item = rows[i];
        const parsed = productInputSchema.safeParse(item);
        if (!parsed.success) {
          skipped++;
          errors.push(`Row ${i + 1}: ${parsed.error.issues[0]?.message || 'Invalid row'}`);
          continue;
        }
        const p = parsed.data;
        const cleanSku = p.sku.trim().toUpperCase();
        const existing = await tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.shopId, shopId), sql`lower(${products.sku}) = lower(${cleanSku})`))
          .limit(1);
        if (existing.length > 0) {
          skipped++;
          errors.push(`Row ${i + 1}: Duplicate SKU "${cleanSku}" skipped.`);
          continue;
        }

        const gw = Math.max(0, p.grossWeight);
        const sw = Math.min(gw, Math.max(0, p.stoneWeight));
        const nw = p.netWeight !== undefined ? Math.max(0, p.netWeight) : Number(Math.max(0, gw - sw).toFixed(3));
        const now = new Date();
        const newId = `prod_imp_${Date.now()}_${i}_${crypto.randomBytes(2).toString('hex')}`;
        const cleanPrimary = sanitizeImageUrl(p.imageUrl);
        const cleanGallery = sanitizeGalleryImages(p.galleryImages);

        const [inserted] = await tx
          .insert(products)
          .values({
            id: newId,
            shopId,
            branchId: p.branchId,
            sku: cleanSku,
            barcode:
              p.barcode.trim() ||
              `SNR${now.getFullYear().toString().slice(-2)}${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            huid: p.huid.toUpperCase().trim(),
            hsnCode: p.hsnCode || getDefaultHsnCode(p.category),
            name: p.name,
            category: p.category.toLowerCase(),
            subcategory: p.subcategory,
            description: p.description || 'Imported via CSV bulk migration',
            imageUrl: cleanPrimary,
            galleryImages: cleanGallery,
            grossWeight: gw,
            stoneWeight: sw,
            netWeight: nw,
            metalType: p.metalType || p.category,
            purity: p.purity,
            fineWeight: computeFineWeight(nw, p.purity, p.metalType || p.category),
            makingChargeType: p.makingChargeType === 'flat' ? 'fixed' : p.makingChargeType,
            makingChargeValue: p.makingChargeValue,
            wastagePercent: p.wastagePercent,
            stoneCharges: p.stoneCharges,
            stoneDetails: p.stoneDetails,
            purchaseCost: p.purchaseCost,
            sellingPrice: p.sellingPrice || 0,
            taxApplicable: p.taxApplicable,
            taxRate: p.taxRate,
            showOnline: p.showOnline,
            allowBooking: p.allowBooking,
            status: p.stockCount > 0 ? 'available' : 'sold',
            location: p.location || 'main_counter',
            stockCount: p.stockCount,
            lowStockThreshold: p.lowStockThreshold,
            internalNotes: p.internalNotes,
            isArchived: false,
            createdAt: now,
            updatedAt: now,
            lastMovedAt: now,
          })
          .returning();

        await tx.insert(inventoryMovements).values({
          id: `mov_imp_${Date.now()}_${i}_${crypto.randomBytes(2).toString('hex')}`,
          shopId,
          productId: inserted.id,
          productName: inserted.name,
          sku: inserted.sku,
          movementType: 'import',
          quantity: inserted.stockCount,
          previousStock: 0,
          newStock: inserted.stockCount,
          fromLocation: 'csv_import',
          toLocation: inserted.location,
          fromStatus: 'new',
          toStatus: inserted.status,
          reason: 'Bulk CSV import',
          performedBy: req.user!.name,
          performedByUserId: req.user!.id,
          timestamp: now,
        });

        imported++;
      }
    });

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'BULK_IMPORT_PRODUCTS',
      entityType: 'Product',
      entityId: shopId,
      ipAddress: req.ip || '',
      details: `Imported ${imported} products via CSV (${skipped} skipped).`,
    });

    res.status(201).json({ imported, skipped, errors });
  } catch (err) {
    console.error('Bulk import error:', err);
    res.status(500).json({ error: 'Failed to import products.' });
  }
});

// -------------------------------------------------------------
// CATEGORIES
// -------------------------------------------------------------
router.get('/categories', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(categories)
      .where(eq(categories.shopId, req.params.shopId));
    rows.sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
    res.json({ categories: rows });
  } catch (err) {
    console.error('List categories error:', err);
    res.status(500).json({ error: 'Failed to load categories.' });
  }
});

router.post('/categories', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().trim().min(2).max(80),
      slug: z.string().trim().min(1).max(60),
      icon: z.string().optional().default('gem'),
      displayOrder: z.number().int().optional().default(0),
      showOnline: z.boolean().optional().default(true),
      isActive: z.boolean().optional().default(true),
      gstPercent: z.number().min(0).max(28).optional().default(3),
      hsnCode: z.string().max(12).optional().default('7113'),
      subcategories: z.array(z.any()).optional().default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid category details are required.' });
    }
    const d = parsed.data;
    const safeSlug = d.slug.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    const id = d.id || `cat_${shopId}_${safeSlug}`;

    // Verify ownership if updating existing category ID
    if (d.id) {
      const existing = await db.select().from(categories).where(eq(categories.id, d.id)).limit(1);
      if (existing[0] && existing[0].shopId !== shopId) {
        return res.status(403).json({ error: 'Category does not belong to this shop.' });
      }
    }

    const sanitizedSubs = (d.subcategories || []).map((s: any, idx: number) => ({
      id: String(s.id || `sub_${Date.now()}_${idx}`),
      name: String(s.name || '').trim(),
      slug: String(s.slug || s.name || `sub_${idx}`).toLowerCase().replace(/[^a-z0-9_-]/g, '-'),
      showOnline: s.showOnline !== false,
      isActive: s.isActive !== false,
      displayOrder: Number.isFinite(Number(s.displayOrder)) ? Number(s.displayOrder) : idx,
    })).filter((s: any) => s.name.length > 0);

    const [saved] = await db
      .insert(categories)
      .values({
        id,
        shopId,
        name: d.name,
        slug: safeSlug,
        icon: d.icon,
        displayOrder: d.displayOrder,
        showOnline: d.showOnline,
        isActive: d.isActive,
        gstPercent: d.gstPercent,
        hsnCode: d.hsnCode,
        subcategories: sanitizedSubs,
      })
      .onConflictDoUpdate({
        target: categories.id,
        set: {
          name: d.name,
          icon: d.icon,
          showOnline: d.showOnline,
          isActive: d.isActive,
          gstPercent: d.gstPercent,
          hsnCode: d.hsnCode,
          subcategories: sanitizedSubs,
          displayOrder: d.displayOrder,
        },
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CATEGORY_SAVED',
      entityType: 'Category',
      entityId: saved.id,
      newValue: { name: saved.name, isActive: saved.isActive, subcategoriesCount: sanitizedSubs.length },
      ipAddress: req.ip || '',
      details: `Saved category "${saved.name}" (${sanitizedSubs.length} subcategories)`,
    });

    res.status(201).json({ category: saved });
  } catch (err) {
    console.error('Save category error:', err);
    res.status(500).json({ error: 'Failed to save category.' });
  }
});

router.delete('/categories/:id', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const rows = await db
      .select()
      .from(categories)
      .where(and(eq(categories.id, id), eq(categories.shopId, shopId)))
      .limit(1);
    const cat = rows[0];
    if (!cat) return res.status(404).json({ error: 'Category not found.' });

    const used = await db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.shopId, shopId), sql`lower(${products.category}) = lower(${cat.slug})`))
      .limit(1);
    if (used.length > 0) {
      return res.status(409).json({
        error: `Cannot delete "${cat.name}" because products are assigned to it. Deactivate it instead.`,
      });
    }

    await db.delete(categories).where(and(eq(categories.id, id), eq(categories.shopId, shopId)));
    res.json({ message: 'Category deleted.' });
  } catch (err) {
    console.error('Delete category error:', err);
    res.status(500).json({ error: 'Failed to delete category.' });
  }
});

// -------------------------------------------------------------
// SALES, POS BILLING, PAYMENTS & RETURNS (ACID + FOR UPDATE)
// -------------------------------------------------------------
// SALES, DRAFT BILLS, POS BILLING, PAYMENTS, RETURNS & CREDIT NOTES (ACID + FOR UPDATE)
// -------------------------------------------------------------
router.get('/sales', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const searchFilter = String(req.query.search || '').trim().toLowerCase();
    const fromFilter = String(req.query.from || '').trim();
    const toFilter = String(req.query.to || '').trim();
    const paymentStatusFilter = String(req.query.paymentStatus || '').trim().toLowerCase();
    const saleStatusFilter = String(req.query.saleStatus || '').trim().toLowerCase();
    const docTypeFilter = String(req.query.docType || '').trim().toLowerCase();

    let rows = await db
      .select()
      .from(sales)
      .where(eq(sales.shopId, shopId))
      .orderBy(desc(sales.date));

    if (searchFilter) {
      rows = rows.filter((s) => {
        const itemsMatch = Array.isArray(s.items)
          ? s.items.some(
              (it: any) =>
                String(it.productName || '').toLowerCase().includes(searchFilter) ||
                String(it.sku || '').toLowerCase().includes(searchFilter)
            )
          : false;
        return (
          s.invoiceNumber.toLowerCase().includes(searchFilter) ||
          s.customerName.toLowerCase().includes(searchFilter) ||
          s.customerPhone.toLowerCase().includes(searchFilter) ||
          (s.salespersonName || '').toLowerCase().includes(searchFilter) ||
          itemsMatch
        );
      });
    }
    if (fromFilter) {
      const fromMs = new Date(`${fromFilter}T00:00:00.000Z`).getTime();
      if (Number.isFinite(fromMs)) {
        rows = rows.filter((s) => new Date(s.date).getTime() >= fromMs);
      }
    }
    if (toFilter) {
      const toMs = new Date(`${toFilter}T23:59:59.999Z`).getTime();
      if (Number.isFinite(toMs)) {
        rows = rows.filter((s) => new Date(s.date).getTime() <= toMs);
      }
    }
    if (paymentStatusFilter && paymentStatusFilter !== 'all') {
      rows = rows.filter((s) => (s.paymentStatus || '').toLowerCase() === paymentStatusFilter);
    }
    if (saleStatusFilter && saleStatusFilter !== 'all') {
      rows = rows.filter((s) => (s.saleStatus || 'completed').toLowerCase() === saleStatusFilter);
    }
    if (docTypeFilter === 'gst') {
      rows = rows.filter((s) => s.isTaxApplicable === true);
    } else if (docTypeFilter === 'estimate') {
      rows = rows.filter((s) => s.isTaxApplicable === false);
    }

    res.json({ sales: rows });
  } catch (err) {
    console.error('List sales error:', err);
    res.status(500).json({ error: 'Failed to load sales.' });
  }
});

router.get('/sales/:saleId', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, saleId } = req.params;
    const [saleRow] = await db
      .select()
      .from(sales)
      .where(and(eq(sales.id, saleId), eq(sales.shopId, shopId)))
      .limit(1);
    if (!saleRow) return res.status(404).json({ error: 'Invoice not found.' });

    const returns = await db
      .select()
      .from(saleReturns)
      .where(and(eq(saleReturns.saleId, saleId), eq(saleReturns.shopId, shopId)))
      .orderBy(desc(saleReturns.createdAt));

    res.json({ sale: saleRow, returns });
  } catch (err) {
    console.error('Get sale error:', err);
    res.status(500).json({ error: 'Failed to load invoice details.' });
  }
});

// Draft bills (never deduct inventory until finalized)
router.get('/draft-bills', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(draftBills)
      .where(and(eq(draftBills.shopId, req.params.shopId), eq(draftBills.status, 'draft')))
      .orderBy(desc(draftBills.updatedAt));
    res.json({ drafts: rows });
  } catch (err) {
    console.error('List draft bills error:', err);
    res.status(500).json({ error: 'Failed to load draft bills.' });
  }
});

const draftBillSchema = z.object({
  id: z.string().optional(),
  branchId: z.string().optional().default('main'),
  customerId: z.string().nullable().optional(),
  customerName: z.string().max(120).optional().default('Walk-in Customer'),
  customerPhone: z.string().max(20).optional().default(''),
  customerPan: z.string().max(15).optional().default(''),
  customerGstin: z.string().max(20).optional().default(''),
  billingMode: z.enum(['gst_invoice', 'estimate_memo']).optional().default('gst_invoice'),
  isInterState: z.boolean().optional().default(false),
  placeOfSupply: z.string().max(80).optional().default(''),
  taxExemptionReason: z.string().max(200).optional().default(''),
  items: z
    .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(100) }))
    .default([]),
  discountAmount: z.number().min(0).optional().default(0),
  otherCharges: z.number().min(0).optional().default(0),
  otherChargesLabel: z.string().max(80).optional().default(''),
  exchangeData: z.any().optional(),
  notes: z.string().max(500).optional().default(''),
});

router.post('/draft-bills', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const parsed = draftBillSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid draft bill payload.' });
    }
    const d = parsed.data;
    const now = new Date();

    // Ensure every referenced product belongs to this shop (do NOT deduct stock)
    for (const item of d.items) {
      const [prod] = await db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.id, item.productId), eq(products.shopId, shopId)))
        .limit(1);
      if (!prod) {
        return res.status(404).json({ error: `Product "${item.productId}" not found in this shop.` });
      }
    }

    if (d.id) {
      const [existing] = await db
        .select()
        .from(draftBills)
        .where(and(eq(draftBills.id, d.id), eq(draftBills.shopId, shopId)))
        .limit(1);
      if (!existing) return res.status(404).json({ error: 'Draft bill not found.' });
      if (existing.status !== 'draft') {
        return res.status(409).json({ error: 'Finalized draft cannot be modified.' });
      }
      const [updated] = await db
        .update(draftBills)
        .set({
          branchId: d.branchId,
          customerId: d.customerId || null,
          customerName: d.customerName || 'Walk-in Customer',
          customerPhone: d.customerPhone || '',
          customerPan: d.customerPan.toUpperCase().trim(),
          customerGstin: d.customerGstin.toUpperCase().trim(),
          billingMode: d.billingMode,
          isInterState: d.isInterState,
          placeOfSupply: d.placeOfSupply,
          taxExemptionReason: d.taxExemptionReason,
          items: d.items,
          discountAmount: Math.round(d.discountAmount),
          otherCharges: Math.round(d.otherCharges),
          otherChargesLabel: d.otherChargesLabel,
          exchangeData: d.exchangeData ?? null,
          notes: d.notes,
          updatedAt: now,
        })
        .where(eq(draftBills.id, existing.id))
        .returning();
      return res.json({ draft: updated });
    }

    const draftNumber = `DRF-${now.getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const [created] = await db
      .insert(draftBills)
      .values({
        id: `drf_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        branchId: d.branchId,
        draftNumber,
        customerId: d.customerId || null,
        customerName: d.customerName || 'Walk-in Customer',
        customerPhone: d.customerPhone || '',
        customerPan: d.customerPan.toUpperCase().trim(),
        customerGstin: d.customerGstin.toUpperCase().trim(),
        billingMode: d.billingMode,
        isInterState: d.isInterState,
        placeOfSupply: d.placeOfSupply,
        taxExemptionReason: d.taxExemptionReason,
        items: d.items,
        discountAmount: Math.round(d.discountAmount),
        otherCharges: Math.round(d.otherCharges),
        otherChargesLabel: d.otherChargesLabel,
        exchangeData: d.exchangeData ?? null,
        notes: d.notes,
        status: 'draft',
        createdByUserId: req.user!.id,
        createdByName: req.user!.name,
        createdAt: now,
        updatedAt: now,
      })
      .returning();

    res.status(201).json({ draft: created });
  } catch (err) {
    console.error('Save draft bill error:', err);
    res.status(500).json({ error: 'Failed to save draft bill.' });
  }
});

router.delete('/draft-bills/:draftId', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, draftId } = req.params;
    const [existing] = await db
      .select()
      .from(draftBills)
      .where(and(eq(draftBills.id, draftId), eq(draftBills.shopId, shopId)))
      .limit(1);
    if (!existing) return res.status(404).json({ error: 'Draft bill not found.' });
    if (existing.status !== 'draft') {
      return res.status(409).json({ error: 'Cannot delete a finalized draft.' });
    }
    await db.delete(draftBills).where(and(eq(draftBills.id, draftId), eq(draftBills.shopId, shopId)));
    res.json({ message: 'Draft bill deleted.' });
  } catch (err) {
    console.error('Delete draft bill error:', err);
    res.status(500).json({ error: 'Failed to delete draft bill.' });
  }
});

// Returns & Credit Notes listing
router.get('/returns', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const [retRows, salesRows] = await Promise.all([
      db.select().from(saleReturns).where(eq(saleReturns.shopId, shopId)).orderBy(desc(saleReturns.createdAt)),
      db.select({ id: sales.id, invoiceNumber: sales.invoiceNumber, customerName: sales.customerName }).from(sales).where(eq(sales.shopId, shopId)),
    ]);
    const saleMap = new Map(salesRows.map((s) => [s.id, s]));
    const enriched = retRows.map((r) => ({
      ...r,
      invoiceNumber: saleMap.get(r.saleId)?.invoiceNumber || '',
      customerName: saleMap.get(r.saleId)?.customerName || '',
    }));
    res.json({ returns: enriched });
  } catch (err) {
    console.error('List returns error:', err);
    res.status(500).json({ error: 'Failed to load returns and credit notes.' });
  }
});

const saleRequestSchema = z.object({
  idempotencyKey: z.string().min(4).max(120).optional(),
  branchId: z.string().optional().default('main'),
  customerId: z.string().optional(),
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().min(6).max(20),
  customerPan: z.string().max(15).optional().default(''),
  customerGstin: z.string().max(20).optional().default(''),
  placeOfSupply: z.string().max(80).optional().default(''),
  isInterState: z.boolean().optional(),
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(100).optional().default(1),
      })
    )
    .min(1),
  discountAmount: z.number().min(0).optional().default(0),
  otherCharges: z.number().min(0).optional().default(0),
  otherChargesLabel: z.string().max(80).optional().default(''),
  isTaxApplicable: z.boolean().optional().default(true),
  taxExemptionReason: z.string().max(200).optional().default(''),
  exchange: z
    .object({
      itemDescription: z.string().min(2).max(200),
      grossWeight: z.number().positive(),
      stoneDeductionWeight: z.number().min(0).optional().default(0),
      purityPercent: z.number().min(10).max(100),
      meltingLossPercent: z.number().min(0).max(50).optional().default(1.5),
      approvedValue: z.number().min(0).optional(),
    })
    .optional(),
  payments: z
    .array(
      z.object({
        method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'credit', 'exchange_adjustment']),
        amount: z.number().min(0),
        referenceNumber: z.string().max(80).optional(),
      })
    )
    .optional()
    .default([]),
  bookingId: z.string().optional(),
  draftId: z.string().optional(),
  notes: z.string().max(500).optional().default(''),
});

router.post('/sales', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const parsed = saleRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid sale payload.' });
    }
    const input = parsed.data;
    const idempotencyKey = input.idempotencyKey?.trim() || `sale_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;

    const txResult = await db.transaction(async (tx) => {
      // 1. Idempotency check (prevents duplicate sales/invoices on network retries)
      if (input.idempotencyKey) {
        const existingSale = await tx
          .select()
          .from(sales)
          .where(and(eq(sales.shopId, shopId), eq(sales.idempotencyKey, idempotencyKey)))
          .limit(1);
        if (existingSale[0]) {
          return { sale: existingSale[0], idempotentReplay: true };
        }
      }

      const [shopRow] = await tx.select().from(shops).where(eq(shops.id, shopId)).limit(1);
      const [ratesRow] = await tx.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1);
      const [taxRow] = await tx.select().from(taxSettings).where(eq(taxSettings.shopId, shopId)).limit(1);

      const rates = ratesRow || {
        gold24k: 7480,
        gold22k: 6857,
        gold18k: 5610,
        gold14k: 4363,
        silver999: 94,
        silver925: 87,
        platinum950: 3150,
      };
      const hasConfiguredRates = Boolean(ratesRow);

      const isTaxInvoice = input.isTaxApplicable && (taxRow?.isGstRegistered ?? true);
      if (!input.isTaxApplicable && taxRow && taxRow.allowNonGstSales === false) {
        return { error: 'Non-GST estimate billing is disabled in Shop Tax Settings.', status: 403 as const };
      }

      const isInterState =
        isTaxInvoice &&
        (input.isInterState !== undefined ? input.isInterState : Boolean(taxRow?.interStateIgst));
      const placeOfSupply = input.placeOfSupply.trim() || shopRow?.state || '';

      // 2. Lock every product row with FOR UPDATE and validate ownership & stock
      const computedItems: any[] = [];
      let subtotal = 0;
      let wastageTotal = 0;
      let makingChargesTotal = 0;
      let stoneChargesTotal = 0;

      for (const reqItem of input.items) {
        const qty = reqItem.quantity || 1;
        const lockedRows = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, reqItem.productId), eq(products.shopId, shopId)))
          .for('update');

        const prod = lockedRows[0];
        if (!prod) {
          return { error: `Product "${reqItem.productId}" does not belong to this shop or does not exist.`, status: 404 as const };
        }
        if (prod.isArchived || prod.status === 'archived') {
          return { error: `Product "${prod.name}" (SKU: ${prod.sku}) is archived and cannot be billed.`, status: 409 as const };
        }
        if (prod.status !== 'available' || prod.stockCount < qty) {
          return {
            error: `Insufficient stock for "${prod.name}" (SKU: ${prod.sku}). Available: ${prod.stockCount}, Requested: ${qty}.`,
            status: 409 as const,
          };
        }

        const price = calculateProductPrice(
          prod.netWeight,
          prod.category,
          prod.purity,
          prod.makingChargeType,
          prod.makingChargeValue,
          prod.wastagePercent,
          prod.stoneCharges,
          rates,
          {
            metalType: prod.metalType,
            taxApplicable: prod.taxApplicable,
            taxRate: prod.taxRate,
            taxSettings: taxRow as any,
            isTaxInvoice,
          }
        );

        let unitTaxable = price.taxableAmount;
        if (price.metalRate === 0 && prod.sellingPrice > 0) {
          const pct = price.gstPercent;
          unitTaxable = isTaxInvoice && pct > 0 ? Math.round(prod.sellingPrice / (1 + pct / 100)) : prod.sellingPrice;
        }

        const lineTaxable = unitTaxable * qty;
        const lineWastage = price.wastageValue * qty;
        const lineMaking = price.makingCharges * qty;
        const lineStones = price.stoneCharges * qty;
        subtotal += lineTaxable;
        wastageTotal += lineWastage;
        makingChargesTotal += lineMaking;
        stoneChargesTotal += lineStones;

        const formula = (taxRow?.billingFormulas as Record<string, any> | undefined)?.[(prod.category || '').toLowerCase()];
        computedItems.push({
          prod,
          qty,
          hsnCode: prod.hsnCode || formula?.hsnCode || getDefaultHsnCode(prod.category),
          metalRate: price.metalRate,
          metalValue: price.metalValue * qty,
          wastagePercent: prod.wastagePercent || formula?.wastagePercent || 0,
          wastageValue: lineWastage,
          makingCharges: lineMaking,
          stoneCharges: lineStones,
          preDiscountTaxable: lineTaxable,
          gstPercent: price.gstPercent,
        });
      }

      const otherCharges = Math.max(0, Math.round(input.otherCharges || 0));
      const otherChargesLabel = input.otherChargesLabel.trim();

      // 3. Enforce discount authorization rules
      const discountAmount = Math.min(subtotal, Math.max(0, Math.round(input.discountAmount || 0)));
      if (req.user!.role === 'salesperson' && subtotal > 0 && discountAmount > subtotal * 0.1) {
        return {
          error: 'Salesperson discount is capped at 10%. Request Owner or Manager approval for higher discounts.',
          status: 403 as const,
        };
      }

      // 4. Allocate discount proportionally and compute consistent per-item & invoice GST (CGST+SGST vs IGST)
      let gstTotal = 0;
      let cgstTotal = 0;
      let sgstTotal = 0;
      let igstTotal = 0;
      const saleItems: any[] = [];
      let allocatedDiscount = 0;

      for (let idx = 0; idx < computedItems.length; idx++) {
        const ci = computedItems[idx];
        const isLast = idx === computedItems.length - 1;
        const itemDiscount =
          subtotal > 0
            ? isLast
              ? discountAmount - allocatedDiscount
              : Math.round((ci.preDiscountTaxable / subtotal) * discountAmount)
            : 0;
        allocatedDiscount += itemDiscount;

        const taxableAmount = Math.max(0, ci.preDiscountTaxable - itemDiscount);
        const gstAmount = isTaxInvoice ? Math.round((taxableAmount * ci.gstPercent) / 100) : 0;
        const split = splitGstAmount(gstAmount, isInterState);
        const totalAmount = taxableAmount + gstAmount;
        gstTotal += gstAmount;
        cgstTotal += split.cgst;
        sgstTotal += split.sgst;
        igstTotal += split.igst;

        saleItems.push({
          productId: ci.prod.id,
          productName: ci.prod.name,
          sku: ci.prod.sku,
          category: ci.prod.category,
          hsnCode: ci.hsnCode,
          purity: ci.prod.purity,
          grossWeight: ci.prod.grossWeight,
          stoneWeight: ci.prod.stoneWeight || 0,
          netWeight: ci.prod.netWeight,
          quantity: ci.qty,
          metalRate: ci.metalRate,
          metalValue: ci.metalValue,
          wastagePercent: ci.wastagePercent,
          wastageValue: ci.wastageValue,
          makingCharges: ci.makingCharges,
          stoneCharges: ci.stoneCharges,
          discountAllocated: itemDiscount,
          taxableAmount,
          gstPercent: ci.gstPercent,
          cgstAmount: split.cgst,
          sgstAmount: split.sgst,
          igstAmount: split.igst,
          gstAmount,
          totalAmount,
          huid: ci.prod.huid,
        });
      }

      // Tax on other charges (at default shop GST rate when GST invoice)
      let otherChargesGst = 0;
      if (isTaxInvoice && otherCharges > 0) {
        const defaultRate = typeof taxRow?.defaultGstPercent === 'number' ? taxRow.defaultGstPercent : 3;
        otherChargesGst = Math.round((otherCharges * defaultRate) / 100);
        const otherSplit = splitGstAmount(otherChargesGst, isInterState);
        gstTotal += otherChargesGst;
        cgstTotal += otherSplit.cgst;
        sgstTotal += otherSplit.sgst;
        igstTotal += otherSplit.igst;
      }

      // 5. Server-side Old Gold Exchange validation (if applied)
      let exchangeValueDeduction = 0;
      let exchangeCalc: ReturnType<typeof calculateOldGoldExchange> | null = null;
      if (input.exchange && input.exchange.grossWeight > 0) {
        exchangeCalc = calculateOldGoldExchange({
          grossWeight: input.exchange.grossWeight,
          stoneDeductionWeight: input.exchange.stoneDeductionWeight,
          purityPercent: input.exchange.purityPercent,
          meltingLossPercent: input.exchange.meltingLossPercent,
          gold24kRate: rates.gold24k,
        });
        exchangeValueDeduction =
          (req.user!.role === 'owner' || req.user!.role === 'manager') &&
          input.exchange.approvedValue !== undefined
            ? Math.max(0, Math.round(input.exchange.approvedValue))
            : exchangeCalc.calculatedValue;
      }

      const preExchangeGrand = subtotal - discountAmount + otherCharges + gstTotal;
      const grandTotal = Math.max(0, preExchangeGrand - exchangeValueDeduction);

      // 6. Customer lookup/creation (with row lock so storeCreditBalance updates stay atomic)
      const cleanPhone = input.customerPhone.trim();
      const custMatch = input.customerId
        ? await tx
            .select()
            .from(customers)
            .where(and(eq(customers.id, input.customerId), eq(customers.shopId, shopId)))
            .for('update')
        : await tx
            .select()
            .from(customers)
            .where(and(eq(customers.shopId, shopId), eq(customers.phone, cleanPhone)))
            .for('update');

      let custRow = custMatch[0];
      if (!custRow) {
        const newCustId = `cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        const [createdCust] = await tx
          .insert(customers)
          .values({
            id: newCustId,
            shopId,
            name: input.customerName.trim(),
            phone: cleanPhone,
            panNumber: input.customerPan.toUpperCase().trim(),
            gstin: input.customerGstin.toUpperCase().trim(),
          })
          .returning();
        custRow = createdCust;
      } else {
        const custPatch: any = {};
        if (input.customerPan.trim() && !custRow.panNumber) {
          custPatch.panNumber = input.customerPan.toUpperCase().trim();
        }
        if (input.customerGstin.trim() && !custRow.gstin) {
          custPatch.gstin = input.customerGstin.toUpperCase().trim();
        }
        if (Object.keys(custPatch).length > 0) {
          const [patchedCust] = await tx
            .update(customers)
            .set(custPatch)
            .where(eq(customers.id, custRow.id))
            .returning();
          if (patchedCust) custRow = patchedCust;
        }
      }

      // 7. Payment allocation, store credit check & balance due tracking
      const now = new Date();
      const paymentRecords = (input.payments || [])
        .filter((p) => p.amount > 0)
        .map((p, idx) => ({
          id: `pay_${Date.now()}_${idx}_${crypto.randomBytes(2).toString('hex')}`,
          method: p.method,
          amount: Math.round(p.amount),
          referenceNumber: p.referenceNumber || '',
          date: now.toISOString(),
        }));

      const storeCreditUsed = paymentRecords
        .filter((p) => p.method === 'credit')
        .reduce((acc, p) => acc + p.amount, 0);
      if (storeCreditUsed > 0 && storeCreditUsed > (custRow.storeCreditBalance || 0)) {
        return {
          error: `Insufficient store credit balance. Available: ₹${Math.round(custRow.storeCreditBalance || 0).toLocaleString('en-IN')}, Requested: ₹${storeCreditUsed.toLocaleString('en-IN')}.`,
          status: 400 as const,
        };
      }

      const amountPaid = paymentRecords.reduce((acc, p) => acc + p.amount, 0);
      if (amountPaid > grandTotal) {
        return {
          error: `Total payments (₹${amountPaid.toLocaleString('en-IN')}) cannot exceed invoice total (₹${grandTotal.toLocaleString('en-IN')}).`,
          status: 400 as const,
        };
      }
      const balanceDue = Math.max(0, grandTotal - amountPaid);
      const paymentStatus = balanceDue === 0 ? 'paid' : amountPaid > 0 ? 'partial' : 'unpaid';

      const configuredPrefix = String(taxRow?.invoicePrefix || 'INV')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 8);
      const invoicePrefix = isTaxInvoice ? configuredPrefix || 'INV' : 'EST';
      const invoiceNumber = `${invoicePrefix}-${now.getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const saleId = `sale_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

      // 8. Deduct stock & record inventory movements LINKED to invoiceNumber
      for (const ci of computedItems) {
        const nextCount = Math.max(0, ci.prod.stockCount - ci.qty);
        const nextStatus = nextCount === 0 ? 'sold' : ci.prod.status;
        await tx
          .update(products)
          .set({
            stockCount: nextCount,
            status: nextStatus,
            updatedAt: now,
            lastMovedAt: now,
          })
          .where(eq(products.id, ci.prod.id));

        await tx.insert(inventoryMovements).values({
          id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          productId: ci.prod.id,
          productName: ci.prod.name,
          sku: ci.prod.sku,
          movementType: 'sale',
          quantity: -ci.qty,
          previousStock: ci.prod.stockCount,
          newStock: nextCount,
          fromLocation: ci.prod.location,
          toLocation: nextCount === 0 ? 'sold_counter' : ci.prod.location,
          fromStatus: ci.prod.status,
          toStatus: nextStatus,
          reason: `POS Sale ${invoiceNumber} (${qtyLabel(ci.qty)})`,
          performedBy: req.user!.name,
          performedByUserId: req.user!.id,
          referenceId: invoiceNumber,
          timestamp: now,
        });
      }

      // 9. Update linked booking / draft bill if present
      if (input.bookingId) {
        await tx
          .update(bookings)
          .set({ status: 'purchased', convertedSaleId: saleId })
          .where(and(eq(bookings.id, input.bookingId), eq(bookings.shopId, shopId)));
      }
      if (input.draftId) {
        await tx
          .update(draftBills)
          .set({ status: 'finalized', updatedAt: now })
          .where(and(eq(draftBills.id, input.draftId), eq(draftBills.shopId, shopId)));
      }

      // 10. Persist real old gold exchange record if applied
      if (exchangeCalc && input.exchange) {
        await tx.insert(oldGoldExchanges).values({
          id: `ex_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          saleId,
          invoiceNumber,
          customerId: custRow.id,
          customerName: custRow.name,
          customerPhone: custRow.phone,
          itemDescription: input.exchange.itemDescription,
          grossWeight: input.exchange.grossWeight,
          stoneDeductionWeight: input.exchange.stoneDeductionWeight,
          netWeight: exchangeCalc.netWeight,
          testedPurity: `${input.exchange.purityPercent}% (${(input.exchange.purityPercent * 0.24).toFixed(1)}K)`,
          purityPercent: input.exchange.purityPercent,
          fineMetalWeight: exchangeCalc.fineMetalWeight,
          currentRatePerGram: rates.gold24k,
          meltingLossPercent: input.exchange.meltingLossPercent,
          calculatedValue: exchangeCalc.calculatedValue,
          approvedValue: exchangeValueDeduction,
          status: 'settled',
          testedBy: req.user!.name,
          notes: `Settled against ${invoiceNumber}`,
          date: now,
        });
      }

      // 11. Insert sale
      const [createdSale] = await tx
        .insert(sales)
        .values({
          id: saleId,
          shopId,
          branchId: input.branchId,
          invoiceNumber,
          idempotencyKey,
          date: now,
          customerId: custRow.id,
          customerName: custRow.name,
          customerPhone: custRow.phone,
          customerPan: input.customerPan.toUpperCase().trim() || custRow.panNumber || '',
          customerGstin: input.customerGstin.toUpperCase().trim() || custRow.gstin || '',
          placeOfSupply,
          isInterState,
          items: saleItems,
          subtotal,
          wastageTotal,
          makingChargesTotal,
          stoneChargesTotal,
          otherCharges,
          otherChargesLabel,
          discountAmount,
          isTaxApplicable: isTaxInvoice,
          taxExemptionReason: input.taxExemptionReason,
          cgstTotal,
          sgstTotal,
          igstTotal,
          gstTotal,
          exchangeValueDeduction,
          grandTotal,
          amountPaid,
          balanceDue,
          paymentStatus,
          saleStatus: 'completed',
          payments: paymentRecords,
          salespersonId: req.user!.id,
          salespersonName: req.user!.name,
          bookingId: input.bookingId || null,
          draftId: input.draftId || null,
          notes: input.notes,
        })
        .returning();

      // 12. Create Digital Passports
      for (let i = 0; i < saleItems.length; i++) {
        const it = saleItems[i];
        await tx.insert(digitalPassports).values({
          jewelleryId: `JID-${now.getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
          shopId,
          productId: it.productId,
          productName: it.productName,
          category: it.category,
          purity: it.purity,
          grossWeight: it.grossWeight,
          netWeight: it.netWeight,
          huid: it.huid || '',
          hallmarkCenter: 'BIS Certified Assay Center',
          purchaseDate: now.toISOString().split('T')[0],
          invoiceNumber,
          storeName: shopRow?.name || 'Jewellery Showroom',
          warrantyValidUntil: `${now.getFullYear() + 3}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
          serviceHistory: [
            {
              date: now.toISOString().split('T')[0],
              type: 'Initial Sale & Authenticity Seal',
              notes: `Issued on invoice ${invoiceNumber}`,
            },
          ],
        });
      }

      // 13. Update Customer Stats & deduct store credit if used
      await tx
        .update(customers)
        .set({
          totalPurchases: (custRow.totalPurchases || 0) + grandTotal,
          orderCount: (custRow.orderCount || 0) + 1,
          loyaltyPoints: (custRow.loyaltyPoints || 0) + Math.floor(grandTotal / 1000),
          storeCreditBalance: Math.max(0, (custRow.storeCreditBalance || 0) - storeCreditUsed),
          lastPurchaseDate: now,
        })
        .where(eq(customers.id, custRow.id));

      return { sale: createdSale, idempotentReplay: false, hasConfiguredRates };
    });

    if ('error' in txResult) {
      return res.status(txResult.status ?? 400).json({ error: txResult.error });
    }

    if (!txResult.idempotentReplay) {
      await recordAuditLog({
        shopId,
        userId: req.user!.id,
        userName: req.user!.name,
        userRole: req.user!.role,
        action: 'SALE_COMPLETED',
        entityType: 'Sale',
        entityId: txResult.sale.id,
        newValue: {
          invoiceNumber: txResult.sale.invoiceNumber,
          grandTotal: txResult.sale.grandTotal,
          paymentStatus: txResult.sale.paymentStatus,
          isTaxApplicable: txResult.sale.isTaxApplicable,
          gstTotal: txResult.sale.gstTotal,
        },
        ipAddress: req.ip || '',
        details: `Invoice ${txResult.sale.invoiceNumber} for ₹${txResult.sale.grandTotal.toLocaleString('en-IN')} (${txResult.sale.paymentStatus})`,
      });
    }

    res.status(txResult.idempotentReplay ? 200 : 201).json({
      sale: txResult.sale,
      idempotentReplay: txResult.idempotentReplay,
      ratesWarning: txResult.hasConfiguredRates === false ? 'Live metal rates were not yet configured; fallback reference rates were used.' : undefined,
    });
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json({ error: 'Duplicate invoice or idempotency key detected. Please refresh and retry.' });
    }
    console.error('POS sale error:', err);
    res.status(500).json({ error: 'Failed to complete sale transaction.' });
  }
});

function qtyLabel(qty: number) {
  return `${qty} unit${qty > 1 ? 's' : ''}`;
}

// Record partial / balance payment on an existing sale
router.post('/sales/:saleId/payments', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, saleId } = req.params;
    const schema = z.object({
      method: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'credit']),
      amount: z.number().positive(),
      referenceNumber: z.string().max(80).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid payment method and positive amount required.' });
    }

    const updated = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, saleId), eq(sales.shopId, shopId)))
        .for('update');
      const sale = locked[0];
      if (!sale) return { error: 'Invoice not found.', status: 404 as const };
      if (sale.saleStatus !== 'completed' && sale.saleStatus !== 'partially_returned') {
        return { error: 'Cannot record payment on a cancelled or fully returned invoice.', status: 409 as const };
      }

      const addAmount = Math.round(parsed.data.amount);
      if (addAmount > sale.balanceDue && sale.balanceDue > 0) {
        return { error: `Payment ₹${addAmount} exceeds balance due ₹${sale.balanceDue}.`, status: 400 as const };
      }

      if (parsed.data.method === 'credit') {
        const [cust] = await tx
          .select()
          .from(customers)
          .where(and(eq(customers.id, sale.customerId), eq(customers.shopId, shopId)))
          .for('update');
        if (!cust || (cust.storeCreditBalance || 0) < addAmount) {
          return {
            error: `Insufficient store credit balance (Available: ₹${Math.round(cust?.storeCreditBalance || 0).toLocaleString('en-IN')}).`,
            status: 400 as const,
          };
        }
        await tx
          .update(customers)
          .set({ storeCreditBalance: (cust.storeCreditBalance || 0) - addAmount })
          .where(eq(customers.id, cust.id));
      }

      const nextPayments = [
        ...(Array.isArray(sale.payments) ? sale.payments : []),
        {
          id: `pay_${Date.now()}_${crypto.randomBytes(2).toString('hex')}`,
          method: parsed.data.method,
          amount: addAmount,
          referenceNumber: parsed.data.referenceNumber,
          date: new Date().toISOString(),
        },
      ];

      const nextPaid = Math.min(sale.grandTotal, (sale.amountPaid || 0) + addAmount);
      const nextDue = Math.max(0, sale.grandTotal - nextPaid);
      const nextStatus = nextDue === 0 ? 'paid' : 'partial';

      const [saved] = await tx
        .update(sales)
        .set({
          payments: nextPayments,
          amountPaid: nextPaid,
          balanceDue: nextDue,
          paymentStatus: nextStatus,
        })
        .where(eq(sales.id, sale.id))
        .returning();

      return { sale: saved, prevBalance: sale.balanceDue };
    });

    if ('error' in updated) {
      return res.status(updated.status ?? 400).json({ error: updated.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PAYMENT_RECORDED',
      entityType: 'Sale',
      entityId: saleId,
      previousValue: { balanceDue: updated.prevBalance },
      newValue: { balanceDue: updated.sale.balanceDue, paymentStatus: updated.sale.paymentStatus },
      ipAddress: req.ip || '',
      details: `Recorded ₹${parsed.data.amount} via ${parsed.data.method} on ${updated.sale.invoiceNumber}`,
    });

    res.json({ sale: updated.sale });
  } catch (err) {
    console.error('Record payment error:', err);
    res.status(500).json({ error: 'Failed to record payment.' });
  }
});

// Shared helper for executing an approved return / cancellation (partial or full) inside a DB transaction
async function executeApprovedReturnTx(params: {
  tx: any;
  shopId: string;
  sale: any;
  returnType: 'cancellation' | 'return';
  reason: string;
  refundMethod: string;
  requestedItems?: Array<{ productId: string; quantity: number }>;
  overrideRefundAmount?: number;
  restockApproved: boolean;
  actor: { id: string; name: string };
  existingReturnId?: string;
}) {
  const { tx, shopId, sale, returnType, reason, refundMethod, requestedItems, overrideRefundAmount, restockApproved, actor, existingReturnId } = params;
  const now = new Date();
  const itemsList: any[] = Array.isArray(sale.items) ? sale.items : [];

  // Determine how much of each product has already been returned in prior approved returns
  const priorReturns = await tx
    .select()
    .from(saleReturns)
    .where(and(eq(saleReturns.saleId, sale.id), eq(saleReturns.shopId, shopId), eq(saleReturns.status, 'approved')));
  const priorQtyByProd = new Map<string, number>();
  for (const pr of priorReturns) {
    const ri = Array.isArray(pr.returnedItems) && pr.returnedItems.length > 0 ? pr.returnedItems : (Array.isArray(pr.restockedItems) ? pr.restockedItems : []);
    for (const entry of ri) {
      priorQtyByProd.set(entry.productId, (priorQtyByProd.get(entry.productId) || 0) + (Number(entry.quantity) || 0));
    }
  }

  const isPartialRequest = Array.isArray(requestedItems) && requestedItems.length > 0;
  const targetReturns: Array<{ item: any; qty: number }> = [];

  if (isPartialRequest) {
    for (const reqItem of requestedItems!) {
      const orig = itemsList.find((it) => it.productId === reqItem.productId);
      if (!orig) {
        return { error: `Product "${reqItem.productId}" is not on invoice ${sale.invoiceNumber}.`, status: 400 as const };
      }
      const maxReturnable = Math.max(0, (Number(orig.quantity) || 1) - (priorQtyByProd.get(orig.productId) || 0));
      if (reqItem.quantity <= 0 || reqItem.quantity > maxReturnable) {
        return {
          error: `Invalid return qty ${reqItem.quantity} for "${orig.productName}". Remaining returnable: ${maxReturnable}.`,
          status: 400 as const,
        };
      }
      targetReturns.push({ item: orig, qty: reqItem.quantity });
    }
  } else {
    for (const orig of itemsList) {
      const remaining = Math.max(0, (Number(orig.quantity) || 1) - (priorQtyByProd.get(orig.productId) || 0));
      if (remaining > 0) targetReturns.push({ item: orig, qty: remaining });
    }
  }

  if (targetReturns.length === 0) {
    return { error: 'No remaining items left to return on this invoice.', status: 409 as const };
  }

  const returnedItemsRecord: any[] = [];
  const restocked: any[] = [];
  let gstReversed = 0;
  let cgstReversed = 0;
  let sgstReversed = 0;
  let igstReversed = 0;
  let computedRefund = 0;

  const creditNoteNumber = `CN-${now.getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  for (const { item, qty } of targetReturns) {
    const origQty = Math.max(1, Number(item.quantity) || 1);
    const ratio = qty / origQty;
    const retTaxable = Math.round(Number(item.taxableAmount || 0) * ratio);
    const retGst = sale.isTaxApplicable ? Math.round(Number(item.gstAmount || 0) * ratio) : 0;
    const split = splitGstAmount(retGst, Boolean(sale.isInterState));
    const retLineTotal = retTaxable + retGst;

    gstReversed += retGst;
    cgstReversed += split.cgst;
    sgstReversed += split.sgst;
    igstReversed += split.igst;
    computedRefund += retLineTotal;

    let wasRestocked = false;
    if (restockApproved && item.productId) {
      const prodRows = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, item.productId), eq(products.shopId, shopId)))
        .for('update');
      const prod = prodRows[0];
      if (prod && !prod.isArchived) {
        await tx
          .update(products)
          .set({
            stockCount: prod.stockCount + qty,
            status: 'available',
            location: 'main_counter',
            updatedAt: now,
            lastMovedAt: now,
          })
          .where(eq(products.id, prod.id));

        await tx.insert(inventoryMovements).values({
          id: `mov_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          movementType: 'return',
          quantity: qty,
          previousStock: prod.stockCount,
          newStock: prod.stockCount + qty,
          fromLocation: prod.location,
          toLocation: 'main_counter',
          fromStatus: prod.status,
          toStatus: 'available',
          reason: `Restocked via ${returnType} (${sale.invoiceNumber} / ${creditNoteNumber})`,
          performedBy: actor.name,
          performedByUserId: actor.id,
          referenceId: creditNoteNumber,
          timestamp: now,
        });

        restocked.push({ productId: prod.id, sku: prod.sku, quantity: qty });
        wasRestocked = true;
      }
    }

    returnedItemsRecord.push({
      productId: item.productId,
      sku: item.sku,
      productName: item.productName,
      quantity: qty,
      taxableAmount: retTaxable,
      gstAmount: retGst,
      refundAmount: retLineTotal,
      restocked: wasRestocked,
    });
  }

  // Check if all items across the invoice are now returned
  let anyRemainingAfter = false;
  for (const orig of itemsList) {
    const returnedNow = targetReturns.find((tr) => tr.item.productId === orig.productId)?.qty || 0;
    const totalReturned = (priorQtyByProd.get(orig.productId) || 0) + returnedNow;
    if (totalReturned < (Number(orig.quantity) || 1)) {
      anyRemainingAfter = true;
      break;
    }
  }

  const nextSaleStatus =
    returnType === 'cancellation' && !anyRemainingAfter
      ? 'cancelled'
      : anyRemainingAfter
      ? 'partially_returned'
      : 'returned';

  const defaultRefund = isPartialRequest ? computedRefund : sale.amountPaid;
  const refundAmount =
    overrideRefundAmount !== undefined ? Math.max(0, Math.round(overrideRefundAmount)) : Math.min(sale.grandTotal, defaultRefund);

  const [updatedSale] = await tx
    .update(sales)
    .set({
      saleStatus: nextSaleStatus,
      creditNoteNumber,
      cancelledAt: anyRemainingAfter ? sale.cancelledAt : now,
      cancelReason: reason,
    })
    .where(eq(sales.id, sale.id))
    .returning();

  let retRecord: any;
  if (existingReturnId) {
    const [updatedRet] = await tx
      .update(saleReturns)
      .set({
        creditNoteNumber,
        status: 'approved',
        refundMethod,
        refundAmount,
        gstReversed,
        cgstReversed,
        sgstReversed,
        igstReversed,
        restockApproved,
        returnedItems: returnedItemsRecord,
        restockedItems: restocked,
        approvedByUserId: actor.id,
        approvedByName: actor.name,
        approvedAt: now,
      })
      .where(eq(saleReturns.id, existingReturnId))
      .returning();
    retRecord = updatedRet;
  } else {
    const [insertedRet] = await tx
      .insert(saleReturns)
      .values({
        id: `ret_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        saleId: sale.id,
        creditNoteNumber,
        returnType,
        status: 'approved',
        refundMethod,
        refundAmount,
        gstReversed,
        cgstReversed,
        sgstReversed,
        igstReversed,
        restockApproved,
        returnedItems: returnedItemsRecord,
        restockedItems: restocked,
        reason,
        processedByUserId: actor.id,
        processedByName: actor.name,
        approvedByUserId: actor.id,
        approvedByName: actor.name,
        approvedAt: now,
      })
      .returning();
    retRecord = insertedRet;
  }

  // Adjust customer metrics & credit store credit balance if refundMethod === 'store_credit'
  const [custRow] = await tx
    .select()
    .from(customers)
    .where(and(eq(customers.id, sale.customerId), eq(customers.shopId, shopId)))
    .for('update');
  if (custRow) {
    const nextCredit =
      refundMethod === 'store_credit'
        ? (custRow.storeCreditBalance || 0) + refundAmount
        : custRow.storeCreditBalance || 0;
    await tx
      .update(customers)
      .set({
        totalPurchases: Math.max(0, (custRow.totalPurchases || 0) - (anyRemainingAfter ? computedRefund : sale.grandTotal)),
        orderCount: anyRemainingAfter ? custRow.orderCount : Math.max(0, (custRow.orderCount || 0) - 1),
        storeCreditBalance: nextCredit,
      })
      .where(eq(customers.id, custRow.id));
  }

  return { sale: updatedSale, saleReturn: retRecord };
}

// Direct return / cancellation by Owner or Manager (supports full or partial item returns & credit notes)
router.post('/sales/:saleId/return', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, saleId } = req.params;
    const schema = z.object({
      returnType: z.enum(['cancellation', 'return']),
      reason: z.string().min(3).max(300),
      refundAmount: z.number().min(0).optional(),
      refundMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'store_credit', 'none']).optional().default('cash'),
      restockApproved: z.boolean().optional().default(true),
      returnedItems: z
        .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(100) }))
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid returnType and reason are required.' });
    }

    const result = await db.transaction(async (tx) => {
      const locked = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, saleId), eq(sales.shopId, shopId)))
        .for('update');
      const sale = locked[0];
      if (!sale) return { error: 'Invoice not found.', status: 404 as const };
      if (sale.saleStatus !== 'completed' && sale.saleStatus !== 'partially_returned') {
        return { error: `Invoice is already marked as "${sale.saleStatus}".`, status: 409 as const };
      }

      return executeApprovedReturnTx({
        tx,
        shopId,
        sale,
        returnType: parsed.data.returnType,
        reason: parsed.data.reason,
        refundMethod: parsed.data.refundMethod,
        requestedItems: parsed.data.returnedItems,
        overrideRefundAmount: parsed.data.refundAmount,
        restockApproved: parsed.data.restockApproved,
        actor: { id: req.user!.id, name: req.user!.name },
      });
    });

    if ('error' in result) {
      return res.status(result.status ?? 400).json({ error: result.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: parsed.data.returnType === 'cancellation' ? 'SALE_CANCELLED' : 'SALE_RETURNED',
      entityType: 'Sale',
      entityId: saleId,
      newValue: {
        saleStatus: result.sale.saleStatus,
        creditNoteNumber: result.saleReturn.creditNoteNumber,
        refundAmount: result.saleReturn.refundAmount,
        refundMethod: result.saleReturn.refundMethod,
        restockApproved: result.saleReturn.restockApproved,
      },
      ipAddress: req.ip || '',
      details: `${parsed.data.returnType.toUpperCase()} (${result.saleReturn.creditNoteNumber}) for ${result.sale.invoiceNumber}: ${parsed.data.reason}`,
    });

    res.json({ sale: result.sale, saleReturn: result.saleReturn });
  } catch (err) {
    console.error('Sale return error:', err);
    res.status(500).json({ error: 'Failed to process return/cancellation.' });
  }
});

// Salesperson return REQUEST (pending Owner/Manager approval — does NOT restock or refund yet)
router.post('/sales/:saleId/return-request', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, saleId } = req.params;
    const schema = z.object({
      returnType: z.enum(['cancellation', 'return']).optional().default('return'),
      reason: z.string().min(3).max(300),
      refundMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'store_credit', 'none']).optional().default('cash'),
      returnedItems: z
        .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1).max(100) }))
        .optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid return reason is required.' });
    }

    const [sale] = await db
      .select()
      .from(sales)
      .where(and(eq(sales.id, saleId), eq(sales.shopId, shopId)))
      .limit(1);
    if (!sale) return res.status(404).json({ error: 'Invoice not found.' });
    if (sale.saleStatus !== 'completed' && sale.saleStatus !== 'partially_returned') {
      return res.status(409).json({ error: `Invoice is already marked as "${sale.saleStatus}".` });
    }

    const [ret] = await db
      .insert(saleReturns)
      .values({
        id: `ret_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        saleId: sale.id,
        creditNoteNumber: '',
        returnType: parsed.data.returnType,
        status: 'pending',
        refundMethod: parsed.data.refundMethod,
        refundAmount: 0,
        restockApproved: false,
        returnedItems: parsed.data.returnedItems || [],
        restockedItems: [],
        reason: parsed.data.reason,
        processedByUserId: req.user!.id,
        processedByName: req.user!.name,
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'SALE_RETURN_REQUESTED',
      entityType: 'Sale',
      entityId: saleId,
      ipAddress: req.ip || '',
      details: `Return request submitted for ${sale.invoiceNumber}: ${parsed.data.reason}`,
    });

    res.status(201).json({ saleReturn: ret });
  } catch (err) {
    console.error('Return request error:', err);
    res.status(500).json({ error: 'Failed to submit return request.' });
  }
});

// Owner/Manager approves a pending return request (generates Credit Note & optionally restocks)
router.post('/returns/:returnId/approve', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, returnId } = req.params;
    const schema = z.object({
      restockApproved: z.boolean().optional().default(true),
      refundMethod: z.enum(['cash', 'upi', 'card', 'bank_transfer', 'store_credit', 'none']).optional(),
      refundAmount: z.number().min(0).optional(),
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) return res.status(400).json({ error: 'Invalid approval payload.' });

    const result = await db.transaction(async (tx) => {
      const [retRow] = await tx
        .select()
        .from(saleReturns)
        .where(and(eq(saleReturns.id, returnId), eq(saleReturns.shopId, shopId)))
        .for('update');
      if (!retRow) return { error: 'Return request not found.', status: 404 as const };
      if (retRow.status !== 'pending') {
        return { error: `Return request is already ${retRow.status}.`, status: 409 as const };
      }

      const [sale] = await tx
        .select()
        .from(sales)
        .where(and(eq(sales.id, retRow.saleId), eq(sales.shopId, shopId)))
        .for('update');
      if (!sale) return { error: 'Linked invoice not found.', status: 404 as const };

      return executeApprovedReturnTx({
        tx,
        shopId,
        sale,
        returnType: retRow.returnType === 'cancellation' ? 'cancellation' : 'return',
        reason: retRow.reason,
        refundMethod: parsed.data.refundMethod || retRow.refundMethod || 'cash',
        requestedItems: Array.isArray(retRow.returnedItems) && retRow.returnedItems.length > 0 ? retRow.returnedItems : undefined,
        overrideRefundAmount: parsed.data.refundAmount,
        restockApproved: parsed.data.restockApproved,
        actor: { id: req.user!.id, name: req.user!.name },
        existingReturnId: retRow.id,
      });
    });

    if ('error' in result) {
      return res.status(result.status ?? 400).json({ error: result.error });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'SALE_RETURN_APPROVED',
      entityType: 'SaleReturn',
      entityId: returnId,
      newValue: {
        creditNoteNumber: result.saleReturn.creditNoteNumber,
        refundAmount: result.saleReturn.refundAmount,
        restockApproved: result.saleReturn.restockApproved,
      },
      ipAddress: req.ip || '',
      details: `Approved return ${result.saleReturn.creditNoteNumber} for ${result.sale.invoiceNumber}`,
    });

    res.json({ sale: result.sale, saleReturn: result.saleReturn });
  } catch (err) {
    console.error('Approve return error:', err);
    res.status(500).json({ error: 'Failed to approve return request.' });
  }
});

router.post('/returns/:returnId/reject', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, returnId } = req.params;
    const [retRow] = await db
      .select()
      .from(saleReturns)
      .where(and(eq(saleReturns.id, returnId), eq(saleReturns.shopId, shopId)))
      .limit(1);
    if (!retRow) return res.status(404).json({ error: 'Return request not found.' });
    if (retRow.status !== 'pending') {
      return res.status(409).json({ error: `Return request is already ${retRow.status}.` });
    }
    const [updated] = await db
      .update(saleReturns)
      .set({
        status: 'rejected',
        approvedByUserId: req.user!.id,
        approvedByName: req.user!.name,
        approvedAt: new Date(),
      })
      .where(eq(saleReturns.id, returnId))
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'SALE_RETURN_REJECTED',
      entityType: 'SaleReturn',
      entityId: returnId,
      ipAddress: req.ip || '',
      details: `Rejected return request ${returnId}`,
    });

    res.json({ saleReturn: updated });
  } catch (err) {
    console.error('Reject return error:', err);
    res.status(500).json({ error: 'Failed to reject return request.' });
  }
});

// -------------------------------------------------------------
// BOOKINGS & APPOINTMENTS
// -------------------------------------------------------------
router.get('/bookings', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(bookings)
      .where(eq(bookings.shopId, req.params.shopId))
      .orderBy(desc(bookings.createdAt));

    res.json({
      bookings: rows.map(({ verificationHash: _vh, ...safe }) => safe),
    });
  } catch (err) {
    console.error('List bookings error:', err);
    res.status(500).json({ error: 'Failed to load bookings.' });
  }
});

router.patch('/bookings/:id', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const schema = z.object({
      status: z.enum(['requested', 'accepted', 'reserved', 'customer_visiting', 'purchased', 'cancelled', 'expired']).optional(),
      notes: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Invalid booking update.' });
    }

    const existingRows = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.id, id), eq(bookings.shopId, shopId)))
      .limit(1);
    const existing = existingRows[0];
    if (!existing) return res.status(404).json({ error: 'Booking not found.' });

    const [updated] = await db
      .update(bookings)
      .set({
        status: parsed.data.status ?? existing.status,
        notes: parsed.data.notes ?? existing.notes,
      })
      .where(and(eq(bookings.id, id), eq(bookings.shopId, shopId)))
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'BOOKING_UPDATED',
      entityType: 'CustomerBooking',
      entityId: id,
      previousValue: { status: existing.status },
      newValue: { status: updated.status },
      ipAddress: req.ip || '',
      details: `Booking ${updated.bookingNumber} status -> ${updated.status}`,
    });

    const { verificationHash: _vh, ...safe } = updated;
    res.json({ booking: safe });
  } catch (err) {
    console.error('Update booking error:', err);
    res.status(500).json({ error: 'Failed to update booking.' });
  }
});

router.get('/appointments', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(appointments)
      .where(eq(appointments.shopId, req.params.shopId))
      .orderBy(desc(appointments.createdAt));
    res.json({ appointments: rows });
  } catch (err) {
    console.error('List appointments error:', err);
    res.status(500).json({ error: 'Failed to load appointments.' });
  }
});

// -------------------------------------------------------------
// CUSTOMERS
// -------------------------------------------------------------
router.get('/customers', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(customers)
      .where(eq(customers.shopId, req.params.shopId))
      .orderBy(desc(customers.createdAt));
    res.json({ customers: rows });
  } catch (err) {
    console.error('List customers error:', err);
    res.status(500).json({ error: 'Failed to load customers.' });
  }
});

router.post('/customers', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      id: z.string().optional(),
      name: z.string().min(2).max(120),
      phone: z.string().min(6).max(20),
      email: z.string().email().optional().or(z.literal('')),
      address: z.string().max(250).optional().default(''),
      city: z.string().max(80).optional().default(''),
      pincode: z.string().max(12).optional().default(''),
      panNumber: z.string().max(15).optional().default(''),
      gstin: z.string().max(20).optional().default(''),
      budgetRange: z.string().max(60).optional().default(''),
      preferredCategory: z.string().max(40).optional().default('gold'),
      notes: z.string().max(500).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Valid customer name and phone are required.' });
    }
    const d = parsed.data;
    const id = d.id || `cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    const [saved] = await db
      .insert(customers)
      .values({
        id,
        shopId,
        name: d.name.trim(),
        phone: d.phone.trim(),
        email: d.email || '',
        address: d.address,
        city: d.city,
        pincode: d.pincode,
        panNumber: d.panNumber.toUpperCase().trim(),
        gstin: d.gstin.toUpperCase().trim(),
        budgetRange: d.budgetRange,
        preferredCategory: d.preferredCategory,
        notes: d.notes,
      })
      .onConflictDoUpdate({
        target: [customers.shopId, customers.phone],
        set: {
          name: d.name.trim(),
          email: d.email || '',
          address: d.address,
          city: d.city,
          panNumber: d.panNumber.toUpperCase().trim(),
          gstin: d.gstin.toUpperCase().trim(),
          budgetRange: d.budgetRange,
          notes: d.notes,
        },
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'CUSTOMER_SAVED',
      entityType: 'Customer',
      entityId: saved.id,
      ipAddress: req.ip || '',
      details: `Saved customer ${saved.name} (${saved.phone})`,
    });

    res.status(201).json({ customer: saved });
  } catch (err) {
    console.error('Save customer error:', err);
    res.status(500).json({ error: 'Failed to save customer.' });
  }
});

// -------------------------------------------------------------
// SUPPLIERS & PURCHASES (Restricted: owner, manager, ca ONLY — salesperson blocked!)
// -------------------------------------------------------------
router.get('/suppliers', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(suppliers)
      .where(eq(suppliers.shopId, req.params.shopId))
      .orderBy(desc(suppliers.createdAt));
    res.json({ suppliers: rows });
  } catch (err) {
    console.error('List suppliers error:', err);
    res.status(500).json({ error: 'Failed to load suppliers.' });
  }
});

router.post('/suppliers', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      name: z.string().min(2).max(120),
      companyName: z.string().min(2).max(150),
      phone: z.string().min(6).max(20),
      email: z.string().email().optional().or(z.literal('')),
      address: z.string().max(250).optional().default(''),
      gstin: z.string().max(20).optional().default(''),
      categoriesSupplied: z.array(z.string()).optional().default([]),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid supplier details are required.' });
    }
    const d = parsed.data;
    const [created] = await db
      .insert(suppliers)
      .values({
        id: `sup_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        name: d.name.trim(),
        companyName: d.companyName.trim(),
        phone: d.phone.trim(),
        email: d.email || '',
        address: d.address,
        gstin: d.gstin.toUpperCase().trim(),
        categoriesSupplied: d.categoriesSupplied,
      })
      .returning();

    res.status(201).json({ supplier: created });
  } catch (err) {
    console.error('Create supplier error:', err);
    res.status(500).json({ error: 'Failed to create supplier.' });
  }
});

router.get('/purchases', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(purchases)
      .where(eq(purchases.shopId, req.params.shopId))
      .orderBy(desc(purchases.date));
    res.json({ purchases: rows });
  } catch (err) {
    console.error('List purchases error:', err);
    res.status(500).json({ error: 'Failed to load purchases.' });
  }
});

router.post('/purchases', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      branchId: z.string().optional().default('main'),
      billNumber: z.string().min(2).max(60),
      supplierId: z.string().min(1),
      items: z.array(z.any()).min(1),
      subtotal: z.number().min(0).optional(),
      gstAmount: z.number().min(0).optional().default(0),
      totalAmount: z.number().positive(),
      amountPaid: z.number().min(0).optional().default(0),
      notes: z.string().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid purchase bill details are required.' });
    }
    const d = parsed.data;

    const result = await db.transaction(async (tx) => {
      const supRows = await tx
        .select()
        .from(suppliers)
        .where(and(eq(suppliers.id, d.supplierId), eq(suppliers.shopId, shopId)))
        .for('update');
      const sup = supRows[0];
      if (!sup) return null;

      const balanceDue = Math.max(0, d.totalAmount - d.amountPaid);
      const paymentStatus = balanceDue === 0 ? 'paid' : d.amountPaid > 0 ? 'partial' : 'unpaid';

      const [created] = await tx
        .insert(purchases)
        .values({
          id: `pur_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          branchId: d.branchId,
          billNumber: d.billNumber.trim(),
          supplierId: sup.id,
          supplierName: sup.companyName,
          items: d.items,
          subtotal: d.subtotal ?? d.totalAmount - d.gstAmount,
          gstAmount: d.gstAmount,
          totalAmount: d.totalAmount,
          amountPaid: d.amountPaid,
          balanceDue,
          paymentStatus,
          notes: d.notes,
        })
        .returning();

      await tx
        .update(suppliers)
        .set({
          totalPurchased: sup.totalPurchased + d.totalAmount,
          outstandingBalance: sup.outstandingBalance + balanceDue,
        })
        .where(eq(suppliers.id, sup.id));

      return created;
    });

    if (!result) return res.status(404).json({ error: 'Supplier not found in this shop.' });

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'PURCHASE_RECORDED',
      entityType: 'Purchase',
      entityId: result.id,
      ipAddress: req.ip || '',
      details: `Recorded purchase bill ${result.billNumber} from ${result.supplierName} for ₹${result.totalAmount}`,
    });

    res.status(201).json({ purchase: result });
  } catch (err) {
    console.error('Create purchase error:', err);
    res.status(500).json({ error: 'Failed to record purchase.' });
  }
});

// -------------------------------------------------------------
// OLD GOLD EXCHANGES
// -------------------------------------------------------------
router.get('/exchanges', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(oldGoldExchanges)
      .where(eq(oldGoldExchanges.shopId, req.params.shopId))
      .orderBy(desc(oldGoldExchanges.date));
    res.json({ exchanges: rows });
  } catch (err) {
    console.error('List exchanges error:', err);
    res.status(500).json({ error: 'Failed to load exchanges.' });
  }
});

router.post('/exchanges', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      customerId: z.string().min(1),
      customerName: z.string().min(2),
      customerPhone: z.string().optional().default(''),
      itemDescription: z.string().min(2).max(200),
      grossWeight: z.number().positive(),
      stoneDeductionWeight: z.number().min(0).optional().default(0),
      purityPercent: z.number().min(10).max(100),
      meltingLossPercent: z.number().min(0).max(50).optional().default(1.5),
      approvedValue: z.number().min(0).optional(),
      notes: z.string().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid exchange assay weights and purity are required.' });
    }
    const d = parsed.data;
    if (d.stoneDeductionWeight > d.grossWeight) {
      return res.status(400).json({ error: 'Stone deduction cannot exceed gross weight.' });
    }

    const [ratesRow] = await db.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1);
    const gold24kRate = ratesRow?.gold24k || 7480;
    const calc = calculateOldGoldExchange({
      grossWeight: d.grossWeight,
      stoneDeductionWeight: d.stoneDeductionWeight,
      purityPercent: d.purityPercent,
      meltingLossPercent: d.meltingLossPercent,
      gold24kRate,
    });

    const approvedValue =
      (req.user!.role === 'owner' || req.user!.role === 'manager') && d.approvedValue !== undefined
        ? Math.round(d.approvedValue)
        : calc.calculatedValue;

    const [created] = await db
      .insert(oldGoldExchanges)
      .values({
        id: `ex_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        customerId: d.customerId,
        customerName: d.customerName,
        customerPhone: d.customerPhone,
        itemDescription: d.itemDescription,
        grossWeight: d.grossWeight,
        stoneDeductionWeight: d.stoneDeductionWeight,
        netWeight: calc.netWeight,
        testedPurity: `${d.purityPercent}% (${(d.purityPercent * 0.24).toFixed(1)}K Assayed)`,
        purityPercent: d.purityPercent,
        fineMetalWeight: calc.fineMetalWeight,
        currentRatePerGram: gold24kRate,
        meltingLossPercent: d.meltingLossPercent,
        calculatedValue: calc.calculatedValue,
        approvedValue,
        status: 'approved',
        testedBy: req.user!.name,
        notes: d.notes,
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'OLD_GOLD_EXCHANGE',
      entityType: 'OldGoldExchange',
      entityId: created.id,
      newValue: { fineMetalWeight: created.fineMetalWeight, approvedValue: created.approvedValue },
      ipAddress: req.ip || '',
      details: `Assayed ${created.itemDescription} (${created.netWeight}g net, ${created.fineMetalWeight}g fine) -> ₹${created.approvedValue}`,
    });

    res.status(201).json({ exchange: created });
  } catch (err) {
    console.error('Create exchange error:', err);
    res.status(500).json({ error: 'Failed to create exchange evaluation.' });
  }
});

// -------------------------------------------------------------
// KARIGAR PROFILES, KARIGAR JOBS & REPAIRS (No karigar logins)
// -------------------------------------------------------------
router.get('/karigars', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db.select().from(karigarProfiles).where(eq(karigarProfiles.shopId, req.params.shopId));
    res.json({ karigars: rows });
  } catch (err) {
    console.error('List karigars error:', err);
    res.status(500).json({ error: 'Failed to load karigar profiles.' });
  }
});

router.post('/karigars', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      name: z.string().min(2).max(120),
      phone: z.string().min(6).max(20),
      specialization: z.array(z.string()).optional().default([]),
      workTypes: z.array(z.string()).optional().default([]),
      experienceYears: z.number().int().min(0).optional().default(0),
      notes: z.string().max(400).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid karigar name and phone are required.' });

    const [created] = await db
      .insert(karigarProfiles)
      .values({
        id: `kp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        name: parsed.data.name,
        phone: parsed.data.phone,
        specialization: parsed.data.specialization,
        workTypes: parsed.data.workTypes,
        experienceYears: parsed.data.experienceYears,
        notes: parsed.data.notes,
      })
      .returning();

    res.status(201).json({ karigar: created });
  } catch (err) {
    console.error('Create karigar error:', err);
    res.status(500).json({ error: 'Failed to add karigar.' });
  }
});

router.get('/karigar-jobs', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(karigarJobs)
      .where(eq(karigarJobs.shopId, req.params.shopId))
      .orderBy(desc(karigarJobs.startedAt));
    res.json({ jobs: rows });
  } catch (err) {
    console.error('List karigar jobs error:', err);
    res.status(500).json({ error: 'Failed to load karigar jobs.' });
  }
});

router.post('/karigar-jobs', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const d = req.body || {};
    if (!d.karigarName || !d.designName) {
      return res.status(400).json({ error: 'Karigar name and design name are required.' });
    }

    const [created] = await db
      .insert(karigarJobs)
      .values({
        id: `kj_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        branchId: d.branchId || 'main',
        jobOrderNumber: d.jobOrderNumber || `KJ-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        karigarId: d.karigarId || null,
        karigarName: d.karigarName,
        karigarPhone: d.karigarPhone || '',
        customerName: d.customerName || '',
        designName: d.designName,
        category: d.category || 'gold',
        purity: d.purity || '22K',
        description: d.description || '',
        issuedMetalWeight: Number(d.issuedMetalWeight) || 0,
        expectedFinishedWeight: Number(d.expectedFinishedWeight) || 0,
        wastageAllowedPercent: Number(d.wastageAllowedPercent ?? 2),
        labourCharges: Number(d.labourCharges) || 0,
        dueDate: d.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
        status: d.status || 'assigned',
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'KARIGAR_JOB_CREATED',
      entityType: 'KarigarJob',
      entityId: created.id,
      ipAddress: req.ip || '',
      details: `Issued ${created.issuedMetalWeight}g (${created.purity}) to ${created.karigarName} for ${created.designName}`,
    });

    res.status(201).json({ job: created });
  } catch (err) {
    console.error('Create karigar job error:', err);
    res.status(500).json({ error: 'Failed to create karigar job.' });
  }
});

router.patch('/karigar-jobs/:id', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const rows = await db
      .select()
      .from(karigarJobs)
      .where(and(eq(karigarJobs.id, id), eq(karigarJobs.shopId, shopId)))
      .limit(1);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ error: 'Karigar job not found.' });

    const b = req.body || {};
    const actualFinished = b.actualFinishedWeight !== undefined ? Number(b.actualFinishedWeight) : existing.actualFinishedWeight;
    const scrapReturned = b.scrapReturnedWeight !== undefined ? Number(b.scrapReturnedWeight) : existing.scrapReturnedWeight;

    let weightVariance = existing.weightVariance;
    let hasAnomaly = existing.hasAnomaly;
    if (actualFinished !== null && actualFinished !== undefined) {
      const allowedLoss = (existing.issuedMetalWeight * existing.wastageAllowedPercent) / 100;
      const expectedMinimum = existing.issuedMetalWeight - allowedLoss;
      const accounted = actualFinished + (scrapReturned || 0);
      weightVariance = Number((accounted - expectedMinimum).toFixed(3));
      hasAnomaly = weightVariance < -0.5;
    }

    const [updated] = await db
      .update(karigarJobs)
      .set({
        status: b.status ?? existing.status,
        actualFinishedWeight: actualFinished,
        scrapReturnedWeight: scrapReturned,
        weightVariance,
        hasAnomaly,
        anomalyNotes: b.anomalyNotes ?? existing.anomalyNotes,
        completedAt: b.status === 'completed' ? new Date() : existing.completedAt,
      })
      .where(and(eq(karigarJobs.id, id), eq(karigarJobs.shopId, shopId)))
      .returning();

    res.json({ job: updated });
  } catch (err) {
    console.error('Update karigar job error:', err);
    res.status(500).json({ error: 'Failed to update karigar job.' });
  }
});

router.get('/repairs', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(repairs)
      .where(eq(repairs.shopId, req.params.shopId))
      .orderBy(desc(repairs.createdAt));
    res.json({ repairs: rows });
  } catch (err) {
    console.error('List repairs error:', err);
    res.status(500).json({ error: 'Failed to load repairs.' });
  }
});

router.post('/repairs', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const d = req.body || {};
    if (!d.customerName || !d.itemDescription) {
      return res.status(400).json({ error: 'Customer name and item description are required.' });
    }
    const [created] = await db
      .insert(repairs)
      .values({
        id: `rep_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        branchId: d.branchId || 'main',
        repairNumber: d.repairNumber || `RP-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`,
        customerName: d.customerName,
        customerPhone: d.customerPhone || '',
        itemDescription: d.itemDescription,
        category: d.category || 'gold',
        issueDescription: d.issueDescription || '',
        grossWeight: Number(d.grossWeight) || 0,
        estimatedCost: Number(d.estimatedCost) || 0,
        actualCost: Number(d.actualCost) || 0,
        assignedTo: d.assignedTo || '',
        status: d.status || 'received',
        receivedDate: d.receivedDate || new Date().toISOString().split('T')[0],
        expectedDeliveryDate: d.expectedDeliveryDate || new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
        notes: d.notes || '',
      })
      .returning();

    res.status(201).json({ repair: created });
  } catch (err) {
    console.error('Create repair error:', err);
    res.status(500).json({ error: 'Failed to create repair ticket.' });
  }
});

router.patch('/repairs/:id', requireShopRole('owner', 'manager', 'salesperson'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, id } = req.params;
    const rows = await db.select().from(repairs).where(and(eq(repairs.id, id), eq(repairs.shopId, shopId))).limit(1);
    const existing = rows[0];
    if (!existing) return res.status(404).json({ error: 'Repair ticket not found.' });

    const [updated] = await db
      .update(repairs)
      .set({
        status: req.body?.status ?? existing.status,
        actualCost: req.body?.actualCost !== undefined ? Number(req.body.actualCost) : existing.actualCost,
        assignedTo: req.body?.assignedTo ?? existing.assignedTo,
        actualDeliveryDate: req.body?.status === 'delivered' ? new Date().toISOString().split('T')[0] : existing.actualDeliveryDate,
        notes: req.body?.notes ?? existing.notes,
      })
      .where(and(eq(repairs.id, id), eq(repairs.shopId, shopId)))
      .returning();

    res.json({ repair: updated });
  } catch (err) {
    console.error('Update repair error:', err);
    res.status(500).json({ error: 'Failed to update repair ticket.' });
  }
});

// -------------------------------------------------------------
// EXPENSES & ACCOUNTING / GST REPORTS (Restricted: owner, manager, ca)
// -------------------------------------------------------------
router.get('/expenses', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(expenses)
      .where(eq(expenses.shopId, req.params.shopId))
      .orderBy(desc(expenses.createdAt));
    res.json({ expenses: rows });
  } catch (err) {
    console.error('List expenses error:', err);
    res.status(500).json({ error: 'Failed to load expenses.' });
  }
});

router.post('/expenses', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      branchId: z.string().optional().default('main'),
      date: z.string().optional(),
      category: z.string().min(1),
      title: z.string().min(2).max(200),
      amount: z.number().positive(),
      paymentMode: z.enum(['cash', 'upi', 'bank_transfer']),
      paidTo: z.string().max(120).optional().default(''),
      receiptNumber: z.string().max(60).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid expense details are required.' });
    const d = parsed.data;

    const [created] = await db
      .insert(expenses)
      .values({
        id: `exp_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        branchId: d.branchId,
        date: d.date || new Date().toISOString().split('T')[0],
        category: d.category,
        title: d.title,
        amount: d.amount,
        paymentMode: d.paymentMode,
        paidTo: d.paidTo,
        receiptNumber: d.receiptNumber,
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'EXPENSE_RECORDED',
      entityType: 'Expense',
      entityId: created.id,
      ipAddress: req.ip || '',
      details: `Recorded expense "${created.title}" for ₹${created.amount}`,
    });

    res.status(201).json({ expense: created });
  } catch (err) {
    console.error('Create expense error:', err);
    res.status(500).json({ error: 'Failed to record expense.' });
  }
});

// Accurate HSN, Billing, Returns & Financial Reports (100% real DB records)
router.get('/reports/summary', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const fromFilter = String(req.query.from || '').trim();
    const toFilter = String(req.query.to || '').trim();

    const [allSalesRaw, allReturnsRaw, allPurchases, allExpenses, allProducts, allCustomers] = await Promise.all([
      db.select().from(sales).where(eq(sales.shopId, shopId)),
      db.select().from(saleReturns).where(eq(saleReturns.shopId, shopId)).orderBy(desc(saleReturns.createdAt)),
      db.select().from(purchases).where(eq(purchases.shopId, shopId)),
      db.select().from(expenses).where(eq(expenses.shopId, shopId)),
      db.select().from(products).where(eq(products.shopId, shopId)),
      db.select().from(customers).where(eq(customers.shopId, shopId)),
    ]);

    const fromMs = fromFilter ? new Date(`${fromFilter}T00:00:00.000Z`).getTime() : NaN;
    const toMs = toFilter ? new Date(`${toFilter}T23:59:59.999Z`).getTime() : NaN;
    const inRange = (d: Date | string) => {
      const ms = new Date(d).getTime();
      if (Number.isFinite(fromMs) && ms < fromMs) return false;
      if (Number.isFinite(toMs) && ms > toMs) return false;
      return true;
    };

    const allSales = allSalesRaw.filter((s) => inRange(s.date));
    const allReturns = allReturnsRaw.filter((r) => inRange(r.createdAt));

    const completedSales = allSales.filter((s) => s.saleStatus === 'completed' || s.saleStatus === 'partially_returned');
    const saleMap = new Map(allSalesRaw.map((s) => [s.id, s]));

    const hsnBuckets: Record<string, { hsnCode: string; description: string; taxable: number; cgst: number; sgst: number; igst: number; totalGst: number }> = {
      '7113': { hsnCode: '7113', description: 'Gold, Diamond & Platinum Jewellery', taxable: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0 },
      '7114': { hsnCode: '7114', description: 'Silver Jewellery & Articles', taxable: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0 },
      '7118': { hsnCode: '7118', description: 'Bullion & Coins', taxable: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0 },
      '7117': { hsnCode: '7117', description: 'Imitation & Fashion Jewellery', taxable: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0 },
    };

    const dailyMap: Record<string, { date: string; bills: number; taxable: number; gst: number; total: number; paid: number }> = {};
    const monthlyMap: Record<string, { month: string; bills: number; taxable: number; gst: number; total: number }> = {};
    const categoryMap: Record<string, { category: string; bills: number; qty: number; taxable: number; gst: number; total: number }> = {};
    const paymentMethodMap: Record<string, { method: string; count: number; amount: number }> = {};

    let cgstCollected = 0;
    let sgstCollected = 0;
    let igstCollected = 0;

    for (const s of completedSales) {
      const iso = new Date(s.date).toISOString();
      const dayKey = iso.slice(0, 10);
      const monthKey = iso.slice(0, 7);

      if (!dailyMap[dayKey]) dailyMap[dayKey] = { date: dayKey, bills: 0, taxable: 0, gst: 0, total: 0, paid: 0 };
      dailyMap[dayKey].bills += 1;
      dailyMap[dayKey].taxable += Math.max(0, (s.subtotal || 0) - (s.discountAmount || 0) + (s.otherCharges || 0));
      dailyMap[dayKey].gst += s.gstTotal || 0;
      dailyMap[dayKey].total += s.grandTotal || 0;
      dailyMap[dayKey].paid += s.amountPaid || 0;

      if (!monthlyMap[monthKey]) monthlyMap[monthKey] = { month: monthKey, bills: 0, taxable: 0, gst: 0, total: 0 };
      monthlyMap[monthKey].bills += 1;
      monthlyMap[monthKey].taxable += Math.max(0, (s.subtotal || 0) - (s.discountAmount || 0) + (s.otherCharges || 0));
      monthlyMap[monthKey].gst += s.gstTotal || 0;
      monthlyMap[monthKey].total += s.grandTotal || 0;

      // Payment methods breakdown
      const payList = Array.isArray(s.payments) ? s.payments : [];
      for (const p of payList) {
        const method = String(p.method || 'cash');
        if (!paymentMethodMap[method]) paymentMethodMap[method] = { method, count: 0, amount: 0 };
        paymentMethodMap[method].count += 1;
        paymentMethodMap[method].amount += Number(p.amount || 0);
      }

      // Invoice-level GST split (back-compatible for pre-upgrade invoices where cgstTotal/sgstTotal/igstTotal are 0)
      if (s.isTaxApplicable && (s.gstTotal || 0) > 0) {
        if ((s.cgstTotal || 0) + (s.sgstTotal || 0) + (s.igstTotal || 0) > 0) {
          cgstCollected += s.cgstTotal || 0;
          sgstCollected += s.sgstTotal || 0;
          igstCollected += s.igstTotal || 0;
        } else {
          const split = splitGstAmount(s.gstTotal || 0, Boolean(s.isInterState));
          cgstCollected += split.cgst;
          sgstCollected += split.sgst;
          igstCollected += split.igst;
        }
      }

      const itemsList = Array.isArray(s.items) ? s.items : [];
      const seenCats = new Set<string>();
      for (const it of itemsList) {
        const cat = String(it.category || 'gold').toLowerCase();
        const itemTaxable = Number(it.taxableAmount ?? it.totalPrice ?? 0);
        const itemGst = s.isTaxApplicable ? Number(it.gstAmount ?? Math.round((itemTaxable * (it.gstPercent ?? 3)) / 100)) : 0;
        const itemTotal = Number(it.totalAmount ?? itemTaxable + itemGst);

        if (!categoryMap[cat]) categoryMap[cat] = { category: cat, bills: 0, qty: 0, taxable: 0, gst: 0, total: 0 };
        if (!seenCats.has(cat)) {
          categoryMap[cat].bills += 1;
          seenCats.add(cat);
        }
        categoryMap[cat].qty += Number(it.quantity || 1);
        categoryMap[cat].taxable += itemTaxable;
        categoryMap[cat].gst += itemGst;
        categoryMap[cat].total += itemTotal;

        if (!s.isTaxApplicable || s.gstTotal <= 0) continue;
        const hsn = String(it.hsnCode || getDefaultHsnCode(cat));
        if (!hsnBuckets[hsn]) {
          hsnBuckets[hsn] = { hsnCode: hsn, description: 'Other Jewellery', taxable: 0, cgst: 0, sgst: 0, igst: 0, totalGst: 0 };
        }
        const split =
          (Number(it.cgstAmount || 0) + Number(it.sgstAmount || 0) + Number(it.igstAmount || 0) > 0)
            ? { cgst: Number(it.cgstAmount || 0), sgst: Number(it.sgstAmount || 0), igst: Number(it.igstAmount || 0) }
            : splitGstAmount(itemGst, Boolean(s.isInterState));
        hsnBuckets[hsn].taxable += itemTaxable;
        hsnBuckets[hsn].cgst += split.cgst;
        hsnBuckets[hsn].sgst += split.sgst;
        hsnBuckets[hsn].igst += split.igst;
        hsnBuckets[hsn].totalGst += itemGst;
      }
    }

    const approvedReturns = allReturns.filter((r) => r.status === 'approved');
    const pendingReturns = allReturns.filter((r) => r.status === 'pending');
    const totalRefundAmount = approvedReturns.reduce((sum, r) => sum + (r.refundAmount || 0), 0);
    const totalGstReversed = approvedReturns.reduce((sum, r) => sum + (r.gstReversed || 0), 0);

    const nowMs = Date.now();
    const outstandingBalances = completedSales
      .filter((s) => (s.balanceDue || 0) > 0)
      .map((s) => ({
        saleId: s.id,
        invoiceNumber: s.invoiceNumber,
        date: s.date,
        customerName: s.customerName,
        customerPhone: s.customerPhone,
        grandTotal: s.grandTotal,
        amountPaid: s.amountPaid,
        balanceDue: s.balanceDue,
        paymentStatus: s.paymentStatus,
        ageDays: Math.max(0, Math.floor((nowMs - new Date(s.date).getTime()) / 86400000)),
      }))
      .sort((a, b) => b.balanceDue - a.balanceDue);

    const totalRevenue = completedSales.reduce((sum, s) => sum + s.grandTotal, 0);
    const totalGstCollected = completedSales.reduce((sum, s) => sum + s.gstTotal, 0);
    const totalItc = allPurchases.reduce((sum, p) => sum + p.gstAmount, 0);
    const totalExpenses = allExpenses.reduce((sum, e) => sum + e.amount, 0);
    const receivables = completedSales.reduce((sum, s) => sum + s.balanceDue, 0);
    const stockValuation = allProducts
      .filter((p) => !p.isArchived && p.status === 'available')
      .reduce((sum, p) => sum + p.sellingPrice * p.stockCount, 0);

    res.json({
      totalRevenue,
      totalGstCollected,
      cgstCollected,
      sgstCollected,
      igstCollected,
      totalGstReversed,
      totalItc,
      netGstPayable: Math.max(0, totalGstCollected - totalGstReversed - totalItc),
      totalExpenses,
      receivables,
      stockValuation,
      customerCount: allCustomers.length,
      hsnSummary: Object.values(hsnBuckets),
      dailySales: Object.values(dailyMap).sort((a, b) => b.date.localeCompare(a.date)),
      monthlySales: Object.values(monthlyMap).sort((a, b) => b.month.localeCompare(a.month)),
      categorySales: Object.values(categoryMap).sort((a, b) => b.total - a.total),
      paymentMethodSales: Object.values(paymentMethodMap).sort((a, b) => b.amount - a.amount),
      returnsSummary: {
        totalReturns: allReturns.length,
        approvedCount: approvedReturns.length,
        pendingCount: pendingReturns.length,
        cancelledCount: approvedReturns.filter((r) => r.returnType === 'cancellation').length,
        totalRefundAmount,
        totalGstReversed,
        creditNotes: allReturns.slice(0, 50).map((r) => ({
          id: r.id,
          saleId: r.saleId,
          invoiceNumber: saleMap.get(r.saleId)?.invoiceNumber || '',
          customerName: saleMap.get(r.saleId)?.customerName || '',
          creditNoteNumber: r.creditNoteNumber,
          returnType: r.returnType,
          status: r.status,
          refundMethod: r.refundMethod,
          refundAmount: r.refundAmount,
          gstReversed: r.gstReversed,
          restockApproved: r.restockApproved,
          reason: r.reason,
          createdAt: r.createdAt,
        })),
      },
      outstandingBalances,
    });
  } catch (err) {
    console.error('Reports summary error:', err);
    res.status(500).json({ error: 'Failed to generate financial reports.' });
  }
});

// -------------------------------------------------------------
// METAL BULLION RATES
// -------------------------------------------------------------
router.get('/metal-rates', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const [rates] = await db.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1);
    const history = await db
      .select()
      .from(metalRateHistory)
      .where(eq(metalRateHistory.shopId, shopId))
      .orderBy(desc(metalRateHistory.recordedAt))
      .limit(25);

    res.json({
      rates: rates || {
        shopId,
        gold24k: 7480,
        gold22k: 6857,
        gold18k: 5610,
        gold14k: 4363,
        silver999: 94,
        silver925: 87,
        platinum950: 3150,
        updatedAt: new Date(),
      },
      history,
    });
  } catch (err) {
    console.error('Get metal rates error:', err);
    res.status(500).json({ error: 'Failed to load metal rates.' });
  }
});

router.post('/metal-rates', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      gold24k: z.number().positive(),
      gold22k: z.number().positive(),
      gold18k: z.number().positive(),
      gold14k: z.number().positive(),
      silver999: z.number().positive(),
      silver925: z.number().positive(),
      platinum950: z.number().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid positive bullion rates are required.' });

    const d = parsed.data;
    const now = new Date();
    const prev = (await db.select().from(metalRates).where(eq(metalRates.shopId, shopId)).limit(1))[0];

    const [updated] = await db
      .insert(metalRates)
      .values({
        shopId,
        ...d,
        updatedBy: req.user!.name,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: metalRates.shopId,
        set: { ...d, updatedBy: req.user!.name, updatedAt: now },
      })
      .returning();

    await db.insert(metalRateHistory).values({
      id: `rh_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      shopId,
      ...d,
      updatedBy: req.user!.name,
      recordedAt: now,
    });

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'METAL_RATES_UPDATED',
      entityType: 'MetalRates',
      entityId: shopId,
      previousValue: prev ? { gold24k: prev.gold24k, gold22k: prev.gold22k } : null,
      newValue: { gold24k: d.gold24k, gold22k: d.gold22k },
      ipAddress: req.ip || '',
      details: `Updated Gold 24K=₹${d.gold24k}/g, 22K=₹${d.gold22k}/g, Silver 925=₹${d.silver925}/g`,
    });

    res.json({ rates: updated });
  } catch (err) {
    console.error('Update metal rates error:', err);
    res.status(500).json({ error: 'Failed to update metal rates.' });
  }
});

// -------------------------------------------------------------
// SETTINGS, BRANCHES, STAFF, SUPPORT GRANTS & PASSPORTS
// -------------------------------------------------------------
router.get('/passports', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db.select().from(digitalPassports).where(eq(digitalPassports.shopId, req.params.shopId));
    res.json({ passports: rows });
  } catch (err) {
    console.error('List passports error:', err);
    res.status(500).json({ error: 'Failed to load digital passports.' });
  }
});

router.get('/settings', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const [[shop], [tax], [store], shopBranches] = await Promise.all([
      db.select().from(shops).where(eq(shops.id, shopId)).limit(1),
      db.select().from(taxSettings).where(eq(taxSettings.shopId, shopId)).limit(1),
      db.select().from(storeSettings).where(eq(storeSettings.shopId, shopId)).limit(1),
      db.select().from(branches).where(eq(branches.shopId, shopId)),
    ]);

    res.json({
      shop,
      taxSettings: tax,
      storeSettings: store,
      branches: shopBranches,
    });
  } catch (err) {
    console.error('Get settings error:', err);
    res.status(500).json({ error: 'Failed to load shop settings.' });
  }
});

router.post('/settings', requireShopRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const { shopUpdates, taxSettings: taxInput, storeSettings: storeInput } = req.body || {};
    const now = new Date();

    if (shopUpdates && typeof shopUpdates === 'object') {
      const allowedShopUpdates: any = { updatedAt: now };
      for (const k of ['name', 'gstin', 'pan', 'phone', 'email', 'address', 'city', 'state', 'pincode']) {
        if (shopUpdates[k] !== undefined) allowedShopUpdates[k] = String(shopUpdates[k]);
      }
      await db.update(shops).set(allowedShopUpdates).where(eq(shops.id, shopId));
    }

    if (taxInput && typeof taxInput === 'object') {
      const safePrefix = String(taxInput.invoicePrefix || 'INV')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 8) || 'INV';
      const safeTaxValues = {
        isGstRegistered: Boolean(taxInput.isGstRegistered ?? true),
        gstin: String(taxInput.gstin || ''),
        pan: String(taxInput.pan || ''),
        defaultGstPercent: Math.max(0, Math.min(28, Number(taxInput.defaultGstPercent ?? 3))),
        categoryGstRules: taxInput.categoryGstRules || {},
        billingFormulas: taxInput.billingFormulas && typeof taxInput.billingFormulas === 'object' ? taxInput.billingFormulas : {},
        invoiceTerms: String(taxInput.invoiceTerms || '').slice(0, 1200),
        invoicePrefix: safePrefix,
        pricingType: taxInput.pricingType === 'tax_exclusive' ? 'tax_exclusive' : 'tax_inclusive',
        allowNonGstSales: Boolean(taxInput.allowNonGstSales ?? true),
        interStateIgst: Boolean(taxInput.interStateIgst ?? false),
        taxNotes: String(taxInput.taxNotes || ''),
        updatedAt: now,
      };
      await db
        .insert(taxSettings)
        .values({ shopId, ...safeTaxValues })
        .onConflictDoUpdate({
          target: taxSettings.shopId,
          set: safeTaxValues,
        });
    }

    if (storeInput && typeof storeInput === 'object') {
      await db
        .insert(storeSettings)
        .values({
          shopId,
          storeName: String(storeInput.storeName || 'Showroom'),
          tagline: String(storeInput.tagline || ''),
          phone: String(storeInput.phone || ''),
          address: String(storeInput.address || ''),
          openingHours: String(storeInput.openingHours || ''),
          isEnabled: Boolean(storeInput.isEnabled ?? true),
          allowOnlineBookings: Boolean(storeInput.allowOnlineBookings ?? true),
          reservationDurationHours: Number(storeInput.reservationDurationHours || 48),
          bookingNotice: String(storeInput.bookingNotice || ''),
          showLivePrice: Boolean(storeInput.showLivePrice ?? true),
          allowAppointments: Boolean(storeInput.allowAppointments ?? true),
          showWeightBreakdown: Boolean(storeInput.showWeightBreakdown ?? true),
          enableBudgetOptimizer: Boolean(storeInput.enableBudgetOptimizer ?? true),
          pickupPolicyNotice: String(storeInput.pickupPolicyNotice || ''),
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: storeSettings.shopId,
          set: {
            storeName: String(storeInput.storeName || 'Showroom'),
            tagline: String(storeInput.tagline || ''),
            phone: String(storeInput.phone || ''),
            address: String(storeInput.address || ''),
            openingHours: String(storeInput.openingHours || ''),
            isEnabled: Boolean(storeInput.isEnabled ?? true),
            allowOnlineBookings: Boolean(storeInput.allowOnlineBookings ?? true),
            reservationDurationHours: Number(storeInput.reservationDurationHours || 48),
            bookingNotice: String(storeInput.bookingNotice || ''),
            showLivePrice: Boolean(storeInput.showLivePrice ?? true),
            allowAppointments: Boolean(storeInput.allowAppointments ?? true),
            showWeightBreakdown: Boolean(storeInput.showWeightBreakdown ?? true),
            enableBudgetOptimizer: Boolean(storeInput.enableBudgetOptimizer ?? true),
            pickupPolicyNotice: String(storeInput.pickupPolicyNotice || ''),
            updatedAt: now,
          },
        });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'SHOP_SETTINGS_UPDATED',
      entityType: 'Settings',
      entityId: shopId,
      ipAddress: req.ip || '',
      details: 'Updated shop profile, GST tax rules, or online store settings.',
    });

    res.json({ message: 'Shop settings updated successfully.' });
  } catch (err) {
    console.error('Update settings error:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

router.post('/branches', requireShopRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      name: z.string().min(2).max(120),
      code: z.string().min(2).max(20),
      address: z.string().max(250).optional().default(''),
      city: z.string().max(80).optional().default(''),
      state: z.string().max(80).optional().default(''),
      pincode: z.string().max(12).optional().default(''),
      phone: z.string().max(20).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid branch name and code are required.' });

    const [created] = await db
      .insert(branches)
      .values({
        id: `branch_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        ...parsed.data,
        isMain: false,
      })
      .returning();

    res.status(201).json({ branch: created });
  } catch (err) {
    console.error('Create branch error:', err);
    res.status(500).json({ error: 'Failed to add branch.' });
  }
});

// Staff Management (Owner ONLY; strict role whitelist blocks platform_admin / owner / karigar escalation)
router.get('/staff', requireShopRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db.select().from(users).where(eq(users.shopId, req.params.shopId));
    res.json({
      staff: rows.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: u.phone,
        role: u.role,
        status: u.status,
        mfaEnabled: u.mfaEnabled,
        createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    console.error('List staff error:', err);
    res.status(500).json({ error: 'Failed to load staff.' });
  }
});

router.post('/staff', requireShopRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const { name, email, phone, role, password } = req.body || {};

    if (!name || !email || !role || !password) {
      return res.status(400).json({ error: 'Name, email, role, and password are required.' });
    }

    if (role === 'karigar') {
      return res.status(400).json({ error: 'Karigars do not have login access. Manage them in Karigar Work.' });
    }

    if (!ALLOWED_STAFF_ROLES.includes(role)) {
      return res.status(403).json({
        error: `Role "${role}" cannot be assigned. Allowed staff roles: ${ALLOWED_STAFF_ROLES.join(', ')}.`,
      });
    }

    const strengthErr = validatePasswordStrength(password);
    if (strengthErr) {
      return res.status(400).json({ error: strengthErr });
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const existing = await db.select().from(users).where(eq(users.email, cleanEmail)).limit(1);
    if (existing.length > 0) {
      return res.status(400).json({ error: `A user with email "${cleanEmail}" already exists.` });
    }

    const creds = hashPassword(password);
    const [created] = await db
      .insert(users)
      .values({
        id: `user_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        branchId: req.user!.branchId || 'main',
        name: String(name).trim(),
        email: cleanEmail,
        phone: String(phone || '').trim(),
        passwordHash: creds.hash,
        salt: creds.salt,
        hashAlgorithm: 'pbkdf2_sha512_210k',
        role,
        status: 'active',
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'STAFF_INVITED',
      entityType: 'User',
      entityId: created.id,
      newValue: { email: created.email, role: created.role },
      ipAddress: req.ip || '',
      details: `Added staff member ${created.name} (${created.role})`,
    });

    res.status(201).json({
      message: 'Staff member added successfully.',
      user: {
        id: created.id,
        name: created.name,
        email: created.email,
        phone: created.phone,
        role: created.role,
        status: created.status,
      },
    });
  } catch (err) {
    console.error('Invite staff error:', err);
    res.status(500).json({ error: 'Failed to add staff member.' });
  }
});

router.patch('/staff/:userId/status', requireShopRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, userId } = req.params;
    const status = req.body?.status;
    if (status !== 'active' && status !== 'inactive') {
      return res.status(400).json({ error: 'Status must be active or inactive.' });
    }
    if (userId === req.user!.id) {
      return res.status(400).json({ error: 'You cannot deactivate your own owner account.' });
    }

    const rows = await db.select().from(users).where(and(eq(users.id, userId), eq(users.shopId, shopId))).limit(1);
    const target = rows[0];
    if (!target) return res.status(404).json({ error: 'Staff member not found.' });

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ status, tokenVersion: target.tokenVersion + 1, updatedAt: new Date() })
        .where(eq(users.id, target.id));
      if (status === 'inactive') {
        await tx.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.userId, target.id));
      }
    });

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'STAFF_STATUS_CHANGED',
      entityType: 'User',
      entityId: userId,
      previousValue: { status: target.status },
      newValue: { status },
      ipAddress: req.ip || '',
      details: `Changed ${target.name} status to ${status}`,
    });

    res.json({ message: `Staff member status updated to ${status}.` });
  } catch (err) {
    console.error('Staff status error:', err);
    res.status(500).json({ error: 'Failed to update staff status.' });
  }
});

// Owner-issued single-use recovery code for shop staff (never exposed publicly)
router.post('/staff/:userId/issue-reset', requireShopRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, userId } = req.params;
    const rows = await db.select().from(users).where(and(eq(users.id, userId), eq(users.shopId, shopId))).limit(1);
    const target = rows[0];
    if (!target) return res.status(404).json({ error: 'Staff member not found in your shop.' });

    const { rawToken, tokenHash } = generateResetToken();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await db.insert((await import('../../db/schema.ts')).passwordResets).values({
      id: `rst_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      userId: target.id,
      tokenHash,
      expiresAt,
      requestedIp: req.ip || '',
    });

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'STAFF_RESET_TOKEN_ISSUED',
      entityType: 'User',
      entityId: target.id,
      ipAddress: req.ip || '',
      details: `Owner generated 15-minute password recovery code for ${target.email}`,
    });

    res.json({ resetToken: rawToken, expiresAt: expiresAt.toISOString() });
  } catch (err) {
    console.error('Issue staff reset error:', err);
    res.status(500).json({ error: 'Failed to issue password recovery token.' });
  }
});

// Owner-controlled Platform Support Authorization Grants
router.get('/support-grants', requireRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(shopSupportGrants)
      .where(eq(shopSupportGrants.shopId, req.params.shopId))
      .orderBy(desc(shopSupportGrants.createdAt));
    res.json({ grants: rows });
  } catch (err) {
    console.error('List support grants error:', err);
    res.status(500).json({ error: 'Failed to load support grants.' });
  }
});

router.post('/support-grants', requireRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const schema = z.object({
      reason: z.string().min(4).max(200),
      ticketRef: z.string().max(60).optional().default(''),
      durationHours: z.number().int().min(1).max(72).optional().default(24),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Reason for support access is required.' });

    const [created] = await db
      .insert(shopSupportGrants)
      .values({
        id: `sgrant_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId,
        grantedByUserId: req.user!.id,
        reason: parsed.data.reason,
        ticketRef: parsed.data.ticketRef,
        expiresAt: new Date(Date.now() + parsed.data.durationHours * 60 * 60 * 1000),
      })
      .returning();

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: 'owner',
      action: 'SUPPORT_GRANT_CREATED',
      entityType: 'SupportGrant',
      entityId: created.id,
      ipAddress: req.ip || '',
      details: `Owner authorized temporary Platform Admin support (${parsed.data.durationHours}h): ${parsed.data.reason}`,
    });

    res.status(201).json({ grant: created });
  } catch (err) {
    console.error('Create support grant error:', err);
    res.status(500).json({ error: 'Failed to create support grant.' });
  }
});

router.delete('/support-grants/:grantId', requireRole('owner'), async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId, grantId } = req.params;
    await db
      .update(shopSupportGrants)
      .set({ revokedAt: new Date() })
      .where(and(eq(shopSupportGrants.id, grantId), eq(shopSupportGrants.shopId, shopId)));

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: 'owner',
      action: 'SUPPORT_GRANT_REVOKED',
      entityType: 'SupportGrant',
      entityId: grantId,
      ipAddress: req.ip || '',
      details: 'Owner revoked Platform Admin support access.',
    });

    res.json({ message: 'Support grant revoked.' });
  } catch (err) {
    console.error('Revoke support grant error:', err);
    res.status(500).json({ error: 'Failed to revoke support grant.' });
  }
});

// Append-only Audit Logs (Read-Only for owner, manager, ca ONLY — salesperson blocked, no update/delete routes!)
router.get('/audit-logs', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const rows = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.shopId, shopId))
      .orderBy(desc(auditLogs.timestamp))
      .limit(500);
    res.json({ logs: rows });
  } catch (err) {
    console.error('List audit logs error:', err);
    res.status(500).json({ error: 'Failed to load audit logs.' });
  }
});

// -------------------------------------------------------------
// SONAR AI INTELLIGENCE & SMART BUSINESS ANALYTICS (Tenant-Scoped)
// -------------------------------------------------------------
router.get('/ai/intelligence', requireShopRole('owner', 'manager', 'salesperson', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const intelligence = await getShopIntelligence(shopId, req.user!.role);
    res.json({ intelligence });
  } catch (err) {
    console.error('Get AI intelligence error:', err);
    res.status(500).json({ error: 'Failed to compute AI business intelligence.' });
  }
});

router.post('/ai/alerts/:alertKey/action', requireShopRole('owner', 'manager'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const alertKey = String(req.params.alertKey || '').trim().slice(0, 120);
    if (!alertKey || !/^[a-zA-Z0-9_-]+$/.test(alertKey)) {
      return res.status(400).json({ error: 'Invalid alert key.' });
    }

    const schema = z.object({
      action: z.enum(['dismiss', 'review', 'restore']),
      title: z.string().max(200).optional().default('Smart Business Alert'),
      category: z.string().max(50).optional().default('general'),
      severity: z.string().max(20).optional().default('medium'),
      note: z.string().max(500).optional().default(''),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid alert action (dismiss, review, restore) is required.' });
    }

    const { action, title, category, severity, note } = parsed.data;
    const now = new Date();

    if (action === 'restore') {
      await db
        .delete(aiAlertStates)
        .where(and(eq(aiAlertStates.shopId, shopId), eq(aiAlertStates.alertKey, alertKey)));
    } else {
      const nextStatus = action === 'dismiss' ? 'dismissed' : 'reviewed';
      await db
        .insert(aiAlertStates)
        .values({
          id: `alst_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId,
          alertKey,
          alertCategory: category,
          severity,
          title,
          status: nextStatus,
          actionedByUserId: req.user!.id,
          actionedByName: req.user!.name,
          note,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [aiAlertStates.shopId, aiAlertStates.alertKey],
          set: {
            status: nextStatus,
            title,
            actionedByUserId: req.user!.id,
            actionedByName: req.user!.name,
            note,
            updatedAt: now,
          },
        });
    }

    await recordAuditLog({
      shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'AI_ALERT_ACTION',
      entityType: 'SmartAlert',
      entityId: alertKey,
      newValue: { action, note },
      ipAddress: req.ip || '',
      details: `${req.user!.name} marked smart alert "${alertKey}" as ${action}`,
    });

    res.json({
      alertKey,
      status: action === 'restore' ? 'active' : action === 'dismiss' ? 'dismissed' : 'reviewed',
      actionedByName: req.user!.name,
      updatedAt: now.toISOString(),
    });
  } catch (err) {
    console.error('AI alert action error:', err);
    res.status(500).json({ error: 'Failed to update business alert state.' });
  }
});

router.get('/ai/reports', requireShopRole('owner', 'manager', 'ca'), async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const rawType = String(req.query.type || 'monthly').toLowerCase();
    const validTypes: ReportType[] = ['daily', 'weekly', 'monthly', 'inventory', 'sales', 'customer'];
    if (!validTypes.includes(rawType as ReportType)) {
      return res.status(400).json({ error: `Report type must be one of: ${validTypes.join(', ')}` });
    }

    if (req.user!.role === 'ca' && rawType === 'customer') {
      return res.status(403).json({
        error: 'Access denied: CA / Accountant role cannot export individual customer activity reports.',
      });
    }

    const report = await generateShopBusinessReport(shopId, req.user!.role, rawType as ReportType);
    const format = String(req.query.format || 'json').toLowerCase();

    if (format === 'csv') {
      const csvText = convertReportToCsv(report);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="sonar-${rawType}-report-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      return res.send(csvText);
    }

    res.json({ report });
  } catch (err) {
    console.error('AI report error:', err);
    res.status(500).json({ error: 'Failed to generate AI business report.' });
  }
});

router.post('/ai/assistant', requireShopRole('owner', 'manager', 'salesperson', 'ca'), aiLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const shopId = req.params.shopId;
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question || question.length > 1000) {
      return res.status(400).json({ error: 'Valid business question (max 1000 chars) is required.' });
    }

    const { result } = await answerShopQuestionWithHybridAi(shopId, req.user!.role, question);
    res.json(result);
  } catch (err) {
    console.error('Shop AI assistant error:', err);
    res.status(500).json({ error: 'Failed to process AI assistant query.' });
  }
});

export default router;
