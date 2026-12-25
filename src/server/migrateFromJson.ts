import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { count } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  shops,
  branches,
  users,
  categories,
  metalRates,
  metalRateHistory,
  taxSettings,
  storeSettings,
  products,
  customers,
  suppliers,
  purchases,
  bookings,
  sales,
  oldGoldExchanges,
  karigarProfiles,
  karigarJobs,
  repairs,
  expenses,
  digitalPassports,
  auditLogs,
} from '../db/schema.ts';
import { computeFineWeight, getDefaultHsnCode } from '../shared/jewelleryMath.ts';
import { sha256Hex } from './security.ts';

const JSON_DB_PATH = path.resolve(process.cwd(), 'data', 'sonar-db.json');

let migrationPromise: Promise<void> | null = null;
let migrationCompleted = false;

export async function migrateJsonToPostgresIfNeeded(): Promise<void> {
  if (migrationCompleted) return;
  if (migrationPromise) return migrationPromise;

  migrationPromise = (async () => {
    try {
      const existingShops = await db.select({ value: count() }).from(shops);
      if ((existingShops[0]?.value ?? 0) > 0) {
        migrationCompleted = true;
        return;
      }

      if (!fs.existsSync(JSON_DB_PATH)) {
        migrationCompleted = true;
        return;
      }

      const rawText = fs.readFileSync(JSON_DB_PATH, 'utf-8');
      const legacy = JSON.parse(rawText);

      await db.transaction(async (tx) => {
        // Double-check inside transaction
        const insideCheck = await tx.select({ value: count() }).from(shops);
        if ((insideCheck[0]?.value ?? 0) > 0) {
          return;
        }

        // 1. Shops
        if (Array.isArray(legacy.shops)) {
          for (const s of legacy.shops) {
            await tx
              .insert(shops)
              .values({
                id: s.id,
                name: s.name,
                slug: s.slug,
                gstin: s.gstin || '',
                pan: s.pan || '',
                phone: s.phone || '',
                email: s.email || '',
                address: s.address || '',
                city: s.city || '',
                state: s.state || '',
                pincode: s.pincode || '',
                currency: s.currency || 'INR',
                status: s.status === 'suspended' ? 'suspended' : 'active',
                plan: s.plan || 'pro',
                createdAt: s.createdAt ? new Date(s.createdAt) : new Date(),
                updatedAt: s.updatedAt ? new Date(s.updatedAt) : new Date(),
              })
              .onConflictDoNothing();
          }
        }

        // 2. Branches
        if (Array.isArray(legacy.branches)) {
          for (const b of legacy.branches) {
            await tx
              .insert(branches)
              .values({
                id: b.id,
                shopId: b.shopId || b.orgId,
                name: b.name,
                code: b.code || 'HQ-01',
                address: b.address || '',
                city: b.city || '',
                state: b.state || '',
                pincode: b.pincode || '',
                phone: b.phone || '',
                isMain: Boolean(b.isMain),
              })
              .onConflictDoNothing();
          }
        }

        // 3. Users — strip legacy weak 1000-iter hardcoded passwords -> require secure initial claim or Google Sign-In
        if (Array.isArray(legacy.users)) {
          for (const u of legacy.users) {
            await tx
              .insert(users)
              .values({
                id: u.id,
                shopId: u.shopId,
                branchId: u.branchId || '',
                name: u.name,
                email: String(u.email).toLowerCase().trim(),
                phone: u.phone || '',
                passwordHash: '',
                salt: '',
                hashAlgorithm: 'unclaimed',
                role: u.role,
                status: u.status === 'inactive' ? 'inactive' : 'active',
                mfaEnabled: false,
                mustChangePassword: true,
                createdAt: u.createdAt ? new Date(u.createdAt) : new Date(),
                updatedAt: new Date(),
              })
              .onConflictDoNothing();
          }
        }

        // 4. Default Categories per shop
        const shopIds = (legacy.shops || []).map((s: any) => s.id);
        for (const sid of shopIds) {
          const defaultCats = [
            { id: `cat_${sid}_gold`, name: 'Gold Jewellery', slug: 'gold', icon: 'crown', displayOrder: 1, gstPercent: 3, hsnCode: '7113' },
            { id: `cat_${sid}_silver`, name: 'Silver Jewellery', slug: 'silver', icon: 'sparkles', displayOrder: 2, gstPercent: 3, hsnCode: '7114' },
            { id: `cat_${sid}_diamond`, name: 'Diamond Jewellery', slug: 'diamond', icon: 'gem', displayOrder: 3, gstPercent: 3, hsnCode: '7113' },
            { id: `cat_${sid}_platinum`, name: 'Platinum Jewellery', slug: 'platinum', icon: 'shield', displayOrder: 4, gstPercent: 3, hsnCode: '7113' },
            { id: `cat_${sid}_gemstone`, name: 'Gemstone Jewellery', slug: 'gemstone', icon: 'diamond', displayOrder: 5, gstPercent: 3, hsnCode: '7113' },
            { id: `cat_${sid}_one_gram`, name: '1 Gram Jewellery', slug: 'one_gram', icon: 'star', displayOrder: 6, gstPercent: 3, hsnCode: '7117' },
            { id: `cat_${sid}_coins`, name: 'Coins and Bars', slug: 'coins', icon: 'coins', displayOrder: 7, gstPercent: 3, hsnCode: '7118' },
            { id: `cat_${sid}_imitation`, name: 'Artificial Jewellery', slug: 'imitation', icon: 'sparkles', displayOrder: 8, gstPercent: 5, hsnCode: '7117' },
            { id: `cat_${sid}_other`, name: 'Other Jewellery Items', slug: 'other', icon: 'package', displayOrder: 9, gstPercent: 3, hsnCode: '7113' },
          ];
          for (const c of defaultCats) {
            await tx
              .insert(categories)
              .values({
                id: c.id,
                shopId: sid,
                name: c.name,
                slug: c.slug,
                icon: c.icon,
                displayOrder: c.displayOrder,
                showOnline: true,
                isActive: true,
                gstPercent: c.gstPercent,
                hsnCode: c.hsnCode,
                subcategories: [],
              })
              .onConflictDoNothing();
          }
        }

        // 5. Metal Rates + History
        if (legacy.metalRates && typeof legacy.metalRates === 'object') {
          for (const [sid, r] of Object.entries<any>(legacy.metalRates)) {
            await tx
              .insert(metalRates)
              .values({
                shopId: sid,
                gold24k: Number(r.gold24k) || 7480,
                gold22k: Number(r.gold22k) || 6857,
                gold18k: Number(r.gold18k) || 5610,
                gold14k: Number(r.gold14k) || 4363,
                silver999: Number(r.silver999) || 94,
                silver925: Number(r.silver925) || 87,
                platinum950: Number(r.platinum950) || 3150,
                updatedBy: 'Migrated Bullion Desk',
                updatedAt: r.updatedAt ? new Date(r.updatedAt) : new Date(),
              })
              .onConflictDoNothing();

            await tx
              .insert(metalRateHistory)
              .values({
                id: `ratehist_${sid}_init`,
                shopId: sid,
                gold24k: Number(r.gold24k) || 7480,
                gold22k: Number(r.gold22k) || 6857,
                gold18k: Number(r.gold18k) || 5610,
                gold14k: Number(r.gold14k) || 4363,
                silver999: Number(r.silver999) || 94,
                silver925: Number(r.silver925) || 87,
                platinum950: Number(r.platinum950) || 3150,
                updatedBy: 'Initial Migration',
                recordedAt: r.updatedAt ? new Date(r.updatedAt) : new Date(),
              })
              .onConflictDoNothing();
          }
        }

        // 6. Tax Settings
        if (legacy.taxSettings && typeof legacy.taxSettings === 'object') {
          for (const [sid, t] of Object.entries<any>(legacy.taxSettings)) {
            await tx
              .insert(taxSettings)
              .values({
                shopId: sid,
                isGstRegistered: t.isGstRegistered !== false,
                gstin: t.gstin || '',
                pan: t.pan || '',
                defaultGstPercent: Number(t.defaultGstPercent ?? 3),
                categoryGstRules: t.categoryGstRules || {
                  gold: 3,
                  silver: 3,
                  platinum: 3,
                  diamond: 3,
                  gemstone: 3,
                  bridal: 3,
                  coins: 3,
                  one_gram: 3,
                  imitation: 5,
                },
                pricingType: t.pricingType || 'tax_inclusive',
                allowNonGstSales: t.allowNonGstSales !== false,
                interStateIgst: Boolean(t.interStateIgst),
                taxNotes: t.taxNotes || '',
              })
              .onConflictDoNothing();
          }
        }

        // 7. Store Settings
        if (legacy.storeSettings && typeof legacy.storeSettings === 'object') {
          for (const [sid, st] of Object.entries<any>(legacy.storeSettings)) {
            await tx
              .insert(storeSettings)
              .values({
                shopId: sid,
                storeName: st.storeName || 'Jewellery Showroom',
                tagline: st.tagline || '',
                phone: st.phone || '',
                address: st.address || '',
                openingHours: st.openingHours || '',
                isEnabled: st.isEnabled !== false,
                allowOnlineBookings: st.allowOnlineBookings !== false,
                reservationDurationHours: Number(st.reservationDurationHours) || 48,
                bookingNotice: st.bookingNotice || '',
                showLivePrice: st.showLivePrice !== false,
                allowAppointments: st.allowAppointments !== false,
                showWeightBreakdown: st.showWeightBreakdown !== false,
                enableBudgetOptimizer: st.enableBudgetOptimizer !== false,
                pickupPolicyNotice: st.pickupPolicyNotice || '',
              })
              .onConflictDoNothing();
          }
        }

        // 8. Products
        if (Array.isArray(legacy.products)) {
          for (const p of legacy.products) {
            const netWt = Number(p.netWeight) || 0;
            const fineWt = computeFineWeight(netWt, p.purity || '22K', p.metalType || p.category);
            await tx
              .insert(products)
              .values({
                id: p.id,
                shopId: p.shopId,
                branchId: p.branchId || 'main',
                sku: p.sku,
                barcode: p.barcode || '',
                huid: p.huid || '',
                hsnCode: p.hsnCode || getDefaultHsnCode(p.category),
                name: p.name,
                category: p.category,
                subcategory: p.subcategory || 'custom',
                collection: p.collection || '',
                description: p.description || '',
                imageUrl: p.imageUrl || '',
                grossWeight: Number(p.grossWeight) || 0,
                stoneWeight: Number(p.stoneWeight) || 0,
                netWeight: netWt,
                metalType: p.metalType || p.category,
                purity: p.purity || '22K',
                fineWeight: Number(p.fineWeight) || fineWt,
                makingChargeType: p.makingChargeType || 'per_gram',
                makingChargeValue: Number(p.makingChargeValue) || 0,
                wastagePercent: Number(p.wastagePercent) || 0,
                stoneCharges: Number(p.stoneCharges) || 0,
                purchaseCost: Number(p.purchaseCost) || 0,
                sellingPrice: Number(p.sellingPrice) || 0,
                taxApplicable: p.taxApplicable !== false,
                taxRate: Number(p.taxRate ?? 3),
                showOnline: p.showOnline !== false,
                allowBooking: p.allowBooking !== false,
                isFeatured: Boolean(p.isFeatured),
                showPriceOnline: p.showPriceOnline !== false,
                showWeightOnline: p.showWeightOnline !== false,
                diamonds: p.diamonds || [],
                gemstones: p.gemstones || [],
                status: p.status || 'available',
                location: p.location || 'main_counter',
                stockCount: Number(p.stockCount ?? 1),
                supplierId: p.supplierId || null,
                createdAt: p.createdAt ? new Date(p.createdAt) : new Date(),
                updatedAt: p.updatedAt ? new Date(p.updatedAt) : new Date(),
                lastMovedAt: p.lastMovedAt ? new Date(p.lastMovedAt) : new Date(),
              })
              .onConflictDoNothing();
          }
        }

        // 9. Customers
        if (Array.isArray(legacy.customers)) {
          for (const c of legacy.customers) {
            await tx
              .insert(customers)
              .values({
                id: c.id,
                shopId: c.shopId,
                name: c.name,
                phone: c.phone,
                email: c.email || '',
                address: c.address || '',
                city: c.city || '',
                pincode: c.pincode || '',
                panNumber: c.panNumber || '',
                gstin: c.gstin || '',
                budgetRange: c.budgetRange || '',
                preferredCategory: c.preferredCategory || 'gold',
                totalPurchases: Number(c.totalPurchases) || 0,
                orderCount: Number(c.orderCount) || (c.totalPurchases > 0 ? 1 : 0),
                loyaltyPoints: Number(c.loyaltyPoints) || 0,
                notes: c.notes || '',
                createdAt: c.createdAt ? new Date(c.createdAt) : new Date(),
              })
              .onConflictDoNothing();
          }
        }

        // 10. Suppliers & Purchases
        if (Array.isArray(legacy.suppliers)) {
          for (const sup of legacy.suppliers) {
            await tx
              .insert(suppliers)
              .values({
                id: sup.id,
                shopId: sup.shopId,
                name: sup.name,
                companyName: sup.companyName || sup.name,
                phone: sup.phone || '',
                email: sup.email || '',
                address: sup.address || '',
                gstin: sup.gstin || '',
                categoriesSupplied: sup.categoriesSupplied || [],
                totalPurchased: Number(sup.totalPurchased) || 0,
                outstandingBalance: Number(sup.outstandingBalance) || 0,
              })
              .onConflictDoNothing();
          }
        }

        if (Array.isArray(legacy.purchases)) {
          for (const pu of legacy.purchases) {
            await tx
              .insert(purchases)
              .values({
                id: pu.id,
                shopId: pu.shopId,
                branchId: pu.branchId || 'main',
                billNumber: pu.billNumber,
                date: pu.date ? new Date(pu.date) : new Date(),
                supplierId: pu.supplierId,
                supplierName: pu.supplierName,
                items: pu.items || [],
                subtotal: Number(pu.subtotal) || Number(pu.totalAmount) || 0,
                gstAmount: Number(pu.gstAmount) || 0,
                totalAmount: Number(pu.totalAmount) || 0,
                amountPaid: Number(pu.amountPaid) || 0,
                balanceDue: Number(pu.balanceDue) || 0,
                paymentStatus: pu.paymentStatus || 'unpaid',
                notes: pu.notes || '',
              })
              .onConflictDoNothing();
          }
        }

        // 11. Bookings
        if (Array.isArray(legacy.bookings)) {
          for (const bk of legacy.bookings) {
            const pin = String(crypto.randomInt(100000, 999999));
            await tx
              .insert(bookings)
              .values({
                id: bk.id,
                shopId: bk.shopId,
                branchId: bk.branchId || 'main',
                bookingNumber: bk.bookingNumber,
                verificationHash: sha256Hex(`${bk.bookingNumber}:${pin}`),
                productId: bk.productId,
                productName: bk.productName,
                productSku: bk.productSku,
                productImageUrl: bk.productImageUrl || '',
                productPrice: Number(bk.productPrice) || 0,
                productPurity: bk.productPurity || '',
                productWeight: Number(bk.productWeight) || 0,
                customerId: bk.customerId || null,
                customerName: bk.customerName,
                customerPhone: bk.customerPhone,
                customerEmail: bk.customerEmail || '',
                visitDate: bk.visitDate,
                visitTimeSlot: bk.visitTimeSlot || 'Anytime',
                status: bk.status || 'requested',
                notes: bk.notes || '',
                convertedSaleId: bk.convertedSaleId || null,
                expiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
                createdAt: bk.createdAt ? new Date(bk.createdAt) : new Date(),
              })
              .onConflictDoNothing();
          }
        }

        // 12. Sales & Digital Passport
        if (Array.isArray(legacy.sales)) {
          for (const sl of legacy.sales) {
            await tx
              .insert(sales)
              .values({
                id: sl.id,
                shopId: sl.shopId,
                branchId: sl.branchId || 'main',
                invoiceNumber: sl.invoiceNumber,
                idempotencyKey: `migrated_${sl.id}`,
                date: sl.date ? new Date(sl.date) : new Date(),
                customerId: sl.customerId || 'walkin',
                customerName: sl.customerName,
                customerPhone: sl.customerPhone || '',
                customerPan: sl.customerPan || '',
                items: sl.items || [],
                subtotal: Number(sl.subtotal) || 0,
                makingChargesTotal: Number(sl.makingChargesTotal) || 0,
                discountAmount: Number(sl.discountAmount) || 0,
                isTaxApplicable: sl.isTaxApplicable !== false,
                taxExemptionReason: sl.taxExemptionReason || '',
                gstTotal: Number(sl.gstTotal) || 0,
                exchangeValueDeduction: Number(sl.exchangeValueDeduction) || 0,
                grandTotal: Number(sl.grandTotal) || 0,
                amountPaid: Number(sl.amountPaid) || 0,
                balanceDue: Number(sl.balanceDue) || 0,
                paymentStatus: sl.paymentStatus || 'paid',
                saleStatus: 'completed',
                payments: sl.payments || [],
                salespersonId: sl.salespersonId || 'user_ananya',
                salespersonName: sl.salespersonName || 'Staff',
                bookingId: sl.bookingId || null,
                notes: sl.notes || '',
              })
              .onConflictDoNothing();

            // Seed digital passport for migrated sale items
            if (Array.isArray(sl.items)) {
              for (let idx = 0; idx < sl.items.length; idx++) {
                const it = sl.items[idx];
                await tx
                  .insert(digitalPassports)
                  .values({
                    jewelleryId: `JID-2026-GLD-${sl.id.replace(/[^0-9]/g, '') || '101'}${idx}`,
                    shopId: sl.shopId,
                    productId: it.productId || 'prod_peacock_jhumka',
                    productName: it.productName,
                    category: it.category || 'gold',
                    purity: it.purity || '22K',
                    grossWeight: Number(it.grossWeight) || 0,
                    netWeight: Number(it.netWeight) || 0,
                    huid: it.huid || 'JH1024',
                    hallmarkCenter: 'BIS Certified Assay Center, Mumbai',
                    purchaseDate: (sl.date || new Date().toISOString()).split('T')[0],
                    invoiceNumber: sl.invoiceNumber,
                    storeName: 'New Tehare Jewellers',
                    warrantyValidUntil: '2029-10-27',
                    serviceHistory: [
                      {
                        date: (sl.date || new Date().toISOString()).split('T')[0],
                        type: 'Hallmark Verification & Handover',
                        notes: 'BIS HUID authenticated at Zaveri Bazaar showroom.',
                      },
                    ],
                  })
                  .onConflictDoNothing();
              }
            }
          }
        }

        // 13. Exchanges, Karigar, Repairs
        if (Array.isArray(legacy.exchanges)) {
          for (const ex of legacy.exchanges) {
            await tx
              .insert(oldGoldExchanges)
              .values({
                id: ex.id,
                shopId: ex.shopId,
                saleId: ex.saleId || null,
                invoiceNumber: ex.invoiceNumber || '',
                customerId: ex.customerId || 'walkin',
                customerName: ex.customerName,
                customerPhone: ex.customerPhone || '',
                itemDescription: ex.itemDescription || 'Old Gold Ornament',
                grossWeight: Number(ex.grossWeight) || 0,
                stoneDeductionWeight: Number(ex.stoneDeductionWeight) || 0,
                netWeight: Number(ex.netWeight) || Number(ex.grossWeight) || 0,
                testedPurity: ex.testedPurity || ex.purity || '22K',
                purityPercent: Number(ex.purityPercent) || 91.6,
                fineMetalWeight: Number(ex.fineMetalWeight) || Number(ex.netPureWeight) || 0,
                currentRatePerGram: Number(ex.currentRatePerGram) || 7480,
                meltingLossPercent: Number(ex.meltingLossPercent) || 0,
                calculatedValue: Number(ex.calculatedValue) || Number(ex.valuationAmount) || 0,
                approvedValue: Number(ex.approvedValue) || Number(ex.valuationAmount) || 0,
                status: ex.status || 'approved',
                testedBy: ex.testedBy || 'Owner',
                notes: ex.notes || '',
                date: ex.date ? new Date(ex.date) : new Date(),
              })
              .onConflictDoNothing();
          }
        }

        if (Array.isArray(legacy.karigarJobs)) {
          for (const kj of legacy.karigarJobs) {
            await tx
              .insert(karigarJobs)
              .values({
                id: kj.id,
                shopId: kj.shopId,
                branchId: kj.branchId || 'main',
                jobOrderNumber: kj.jobOrderNumber || `KJ-${kj.id}`,
                karigarId: kj.karigarId || null,
                karigarName: kj.karigarName,
                karigarPhone: kj.karigarPhone || '',
                customerName: kj.customerName || '',
                designName: kj.designName || 'Custom Ornament',
                category: kj.category || 'gold',
                purity: kj.purity || '22K',
                description: kj.description || '',
                issuedMetalWeight: Number(kj.issuedMetalWeight) || 0,
                expectedFinishedWeight: Number(kj.expectedFinishedWeight) || 0,
                wastageAllowedPercent: Number(kj.wastageAllowedPercent) || 2,
                labourCharges: Number(kj.labourCharges) || 0,
                dueDate: kj.dueDate || new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
                status: kj.status || 'assigned',
              })
              .onConflictDoNothing();
          }
        }

        if (Array.isArray(legacy.repairs)) {
          for (const rp of legacy.repairs) {
            await tx
              .insert(repairs)
              .values({
                id: rp.id,
                shopId: rp.shopId,
                branchId: rp.branchId || 'main',
                repairNumber: rp.repairNumber || `RP-${rp.id}`,
                customerName: rp.customerName,
                customerPhone: rp.customerPhone || '',
                itemDescription: rp.itemDescription || '',
                category: rp.category || 'gold',
                issueDescription: rp.issueDescription || '',
                grossWeight: Number(rp.grossWeight) || 0,
                estimatedCost: Number(rp.estimatedCost) || 0,
                actualCost: Number(rp.actualCost) || 0,
                status: rp.status || 'received',
                receivedDate: rp.receivedDate || new Date().toISOString().split('T')[0],
                expectedDeliveryDate: rp.expectedDeliveryDate || new Date().toISOString().split('T')[0],
              })
              .onConflictDoNothing();
          }
        }

        // 14. Audit Logs
        if (Array.isArray(legacy.auditLogs)) {
          for (const l of legacy.auditLogs) {
            await tx
              .insert(auditLogs)
              .values({
                id: l.id,
                shopId: l.shopId || 'platform',
                userId: l.userId || '',
                userName: l.userName || 'System',
                userRole: l.role || l.userRole || 'system',
                action: l.action,
                entityType: l.entity || l.entityType || 'System',
                entityId: l.entityId || '',
                ipAddress: l.ip || '',
                details: l.details || '',
                timestamp: l.timestamp ? new Date(l.timestamp) : new Date(),
              })
              .onConflictDoNothing();
          }
        }

        // Seed initial Karigar Profiles + Sample Expense for New Tehare Jewellers if shop_tehare exists
        if (shopIds.includes('shop_tehare')) {
          await tx
            .insert(karigarProfiles)
            .values([
              {
                id: 'kp_harish',
                shopId: 'shop_tehare',
                name: 'Harishchandra Soni',
                phone: '+91 98204 55110',
                specialization: ['22K Temple Nakshi', 'Bridal Chokers'],
                workTypes: ['Handcrafted Gold', 'Polki Setting'],
                experienceYears: 18,
                currentWorkload: 0,
                isActive: true,
                notes: 'Senior Zaveri Bazaar master karigar.',
              },
              {
                id: 'kp_mohan',
                shopId: 'shop_tehare',
                name: 'Mohanlal Goldsmith Works',
                phone: '+91 98207 77889',
                specialization: ['Chains', 'Mangalsutras', 'Repairs'],
                workTypes: ['Laser Soldering', 'Rhodium Polish'],
                experienceYears: 12,
                currentWorkload: 0,
                isActive: true,
                notes: 'Quick turnaround repair and chain specialist.',
              },
            ])
            .onConflictDoNothing();

          await tx
            .insert(expenses)
            .values({
              id: 'exp_rent_init',
              shopId: 'shop_tehare',
              branchId: 'branch_tehare_flagship',
              date: new Date().toISOString().split('T')[0],
              category: 'rent',
              title: 'Zaveri Bazaar Flagship Showroom Maintenance',
              amount: 45000,
              paymentMode: 'bank_transfer',
              paidTo: 'Gold Souk Association',
            })
            .onConflictDoNothing();
        }
      });

      migrationCompleted = true;
    } catch (err) {
      migrationPromise = null;
      throw err;
    }
  })();

  return migrationPromise;
}
