import express from 'express';
const { Router } = express;
import crypto from 'crypto';
import { z } from 'zod';
import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  appointments,
  bookings,
  customers,
  digitalPassports,
  metalRates,
  products,
  repairs,
  shops,
  storeSettings,
  taxSettings,
} from '../../db/schema.ts';
import { calculateProductPrice } from '../../shared/jewelleryMath.ts';
import { generateBookingCredentials, verifyBookingPin } from '../security.ts';
import { publicLimiter } from '../middleware.ts';
import { recordAuditLog } from '../auditService.ts';

const router = Router();

function normalizePhoneDigits(phone: string): string {
  return (phone || '').replace(/\D/g, '').slice(-10);
}

// Get public storefront data by slug (strictly stripped of cost/margins/PII)
router.get('/store/:shopSlug', publicLimiter, async (req, res) => {
  try {
    const slug = (req.params.shopSlug || '').toLowerCase().trim();
    const shopRows = await db.select().from(shops).where(eq(shops.slug, slug)).limit(1);
    const shop = shopRows[0];

    if (!shop) {
      return res.status(404).json({ error: `Jewellery shop "${slug}" not found.` });
    }

    if (shop.status === 'suspended' || shop.status === 'pending') {
      return res.status(403).json({
        error: shop.status === 'pending' ? 'Store Pending Activation' : 'Store Temporarily Inactive',
        message:
          shop.status === 'pending'
            ? `The online showroom for ${shop.name} is awaiting platform administrator activation.`
            : `The online showroom for ${shop.name} is currently offline.`,
      });
    }

    const [settingsRows, rateRows, taxRows, rawProducts] = await Promise.all([
      db.select().from(storeSettings).where(eq(storeSettings.shopId, shop.id)).limit(1),
      db.select().from(metalRates).where(eq(metalRates.shopId, shop.id)).limit(1),
      db.select().from(taxSettings).where(eq(taxSettings.shopId, shop.id)).limit(1),
      db
        .select()
        .from(products)
        .where(and(eq(products.shopId, shop.id), eq(products.showOnline, true), eq(products.status, 'available'))),
    ]);

    const settings = settingsRows[0] || {
      storeName: shop.name,
      tagline: 'Fine Hallmarked Jewellery',
      phone: shop.phone,
      address: shop.address,
      openingHours: '10:30 AM – 8:30 PM',
      isEnabled: true,
      allowOnlineBookings: true,
      reservationDurationHours: 48,
      bookingNotice: 'Reserve online, inspect in showroom, and pay at counter.',
      showLivePrice: true,
      allowAppointments: true,
      showWeightBreakdown: true,
      enableBudgetOptimizer: true,
    };

    if (!settings.isEnabled) {
      return res.status(403).json({
        error: 'Online Store Disabled',
        message: `${shop.name} has temporarily paused online showroom browsing.`,
      });
    }

    const rates = rateRows[0] || {
      gold24k: 7480,
      gold22k: 6857,
      gold18k: 5610,
      gold14k: 4363,
      silver999: 94,
      silver925: 87,
      platinum950: 3150,
      updatedAt: new Date(),
    };
    const taxCfg = taxRows[0] || null;

    const publishedProducts = rawProducts
      .filter((p) => p.stockCount > 0 && !p.isArchived && p.status !== 'archived')
      .map((p) => {
        const calc = calculateProductPrice(
          p.netWeight,
          p.category,
          p.purity,
          p.makingChargeType,
          p.makingChargeValue,
          p.wastagePercent,
          p.stoneCharges,
          rates,
          {
            metalType: p.metalType,
            taxApplicable: p.taxApplicable,
            taxRate: p.taxRate,
            taxSettings: taxCfg as any,
            isTaxInvoice: true,
          }
        );

        const displayPrice = calc.metalRate > 0 ? calc.totalSellingPrice : p.sellingPrice;
        const gallery = Array.isArray(p.galleryImages)
          ? (p.galleryImages as string[]).filter((u) => typeof u === 'string' && u.length > 0)
          : [];
        const galleryImages =
          p.imageUrl && !gallery.includes(p.imageUrl) ? [p.imageUrl, ...gallery] : gallery;

        return {
          id: p.id,
          name: p.name,
          sku: p.sku,
          category: p.category,
          subcategory: p.subcategory,
          collection: p.collection,
          description: p.description,
          imageUrl: p.imageUrl,
          galleryImages,
          grossWeight: p.showWeightOnline ? p.grossWeight : undefined,
          stoneWeight: p.showWeightOnline ? p.stoneWeight : undefined,
          netWeight: p.showWeightOnline ? p.netWeight : undefined,
          purity: p.purity,
          metalType: p.metalType,
          sellingPrice: p.showPriceOnline ? displayPrice : null,
          huid: p.huid,
          stoneDetails: p.stoneDetails || '',
          makingChargeValue: p.showPriceOnline ? p.makingChargeValue : undefined,
          makingChargeType: p.makingChargeType,
          stoneCharges: p.showPriceOnline ? p.stoneCharges : undefined,
          allowBooking: p.allowBooking,
          isFeatured: p.isFeatured,
          showPriceOnline: p.showPriceOnline,
          showWeightOnline: p.showWeightOnline,
          stockCount: p.stockCount,
          status: p.status,
          diamonds: p.diamonds,
          gemstones: p.gemstones,
        };
      });

    res.json({
      shop: {
        id: shop.id,
        name: shop.name,
        slug: shop.slug,
        phone: shop.phone,
        email: shop.email,
        address: shop.address,
        city: shop.city,
        state: shop.state,
        pincode: shop.pincode,
      },
      settings,
      rates: {
        gold24k: rates.gold24k,
        gold22k: rates.gold22k,
        gold18k: rates.gold18k,
        gold14k: rates.gold14k,
        silver999: rates.silver999,
        silver925: rates.silver925,
        platinum950: rates.platinum950,
        updatedAt: rates.updatedAt,
      },
      products: publishedProducts,
    });
  } catch (err) {
    console.error('Public storefront error:', err);
    res.status(500).json({ error: 'Unable to load storefront catalog.' });
  }
});

// Guest booking submission with stock availability & reservation hold checks
const bookingSchema = z.object({
  productId: z.string().min(1),
  customerName: z.string().min(2).max(120),
  customerPhone: z.string().min(8).max(20),
  customerEmail: z.string().email().optional().or(z.literal('')),
  visitDate: z.string().min(8).max(20),
  visitTimeSlot: z.string().max(80).optional(),
  notes: z.string().max(400).optional(),
});

router.post('/store/:shopSlug/book', publicLimiter, async (req, res) => {
  try {
    const slug = (req.params.shopSlug || '').toLowerCase().trim();
    const parsed = bookingSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid booking details.' });
    }

    const input = parsed.data;
    const shopRows = await db.select().from(shops).where(eq(shops.slug, slug)).limit(1);
    const shop = shopRows[0];
    if (!shop) return res.status(404).json({ error: 'Shop not found.' });
    if (shop.status === 'suspended') return res.status(403).json({ error: 'Shop is currently suspended.' });

    const settingsRows = await db.select().from(storeSettings).where(eq(storeSettings.shopId, shop.id)).limit(1);
    const settings = settingsRows[0];
    if (settings && (!settings.isEnabled || !settings.allowOnlineBookings)) {
      return res.status(403).json({ error: 'Online bookings are currently disabled by this showroom.' });
    }

    const durationHours = settings?.reservationDurationHours || 48;
    const { bookingNumber, verificationPin, verificationHash } = generateBookingCredentials();
    const now = new Date();
    const expiresAt = new Date(now.getTime() + durationHours * 60 * 60 * 1000);

    const bookingResult = await db.transaction(async (tx) => {
      // Lock product row to prevent race conditions on unique pieces
      const prodLock = await tx
        .select()
        .from(products)
        .where(and(eq(products.id, input.productId), eq(products.shopId, shop.id)))
        .for('update');

      const product = prodLock[0];
      if (!product || !product.showOnline || !product.allowBooking || product.status !== 'available' || product.stockCount <= 0) {
        return { error: 'The selected jewellery article is no longer available for booking.', status: 409 as const };
      }

      // Prevent overlapping active reservation on unique 1-quantity items
      if (product.stockCount === 1) {
        const activeHolds = await tx
          .select()
          .from(bookings)
          .where(
            and(
              eq(bookings.shopId, shop.id),
              eq(bookings.productId, product.id),
              inArray(bookings.status, ['reserved', 'customer_visiting']),
              gt(bookings.expiresAt, now)
            )
          );
        if (activeHolds.length > 0) {
          return { error: 'This unique piece is currently held under an active customer reservation.', status: 409 as const };
        }
      }

      const cleanPhone = input.customerPhone.trim();
      const existingCustomers = await tx
        .select()
        .from(customers)
        .where(and(eq(customers.shopId, shop.id), eq(customers.phone, cleanPhone)))
        .limit(1);

      let customerId = existingCustomers[0]?.id;
      if (!customerId) {
        customerId = `cust_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        await tx
          .insert(customers)
          .values({
            id: customerId,
            shopId: shop.id,
            name: input.customerName.trim(),
            phone: cleanPhone,
            email: (input.customerEmail || '').trim(),
          })
          .onConflictDoNothing();
      }

      const [created] = await tx
        .insert(bookings)
        .values({
          id: `book_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
          shopId: shop.id,
          branchId: product.branchId || 'main',
          bookingNumber,
          verificationHash,
          productId: product.id,
          productName: product.name,
          productSku: product.sku,
          productImageUrl: product.imageUrl,
          productPrice: product.sellingPrice,
          productPurity: product.purity,
          productWeight: product.netWeight,
          customerId,
          customerName: input.customerName.trim(),
          customerPhone: cleanPhone,
          customerEmail: (input.customerEmail || '').trim(),
          visitDate: input.visitDate,
          visitTimeSlot: input.visitTimeSlot || 'Anytime during shop hours',
          status: 'requested',
          notes: input.notes || 'Booked online for shop trial & viewing.',
          expiresAt,
          createdAt: now,
        })
        .returning();

      return { booking: created };
    });

    if ('error' in bookingResult) {
      return res.status(bookingResult.status ?? 400).json({ error: bookingResult.error });
    }

    await recordAuditLog({
      shopId: shop.id,
      action: 'BOOKING_CREATED',
      entityType: 'CustomerBooking',
      entityId: bookingResult.booking.id,
      ipAddress: req.ip || '',
      details: `New online booking ${bookingNumber} for "${bookingResult.booking.productName}" by ${input.customerName}.`,
    });

    const { verificationHash: _hidden, ...safeBooking } = bookingResult.booking;

    res.status(201).json({
      message: 'Booking request confirmed! Keep your Booking Number and Tracking PIN to check status.',
      booking: safeBooking,
      verificationPin,
    });
  } catch (err) {
    console.error('Public booking error:', err);
    res.status(500).json({ error: 'Failed to submit showroom booking.' });
  }
});

// Guest general showroom appointment booking
router.post('/store/:shopSlug/appointments', publicLimiter, async (req, res) => {
  try {
    const slug = (req.params.shopSlug || '').toLowerCase().trim();
    const schema = z.object({
      customerName: z.string().min(2).max(120),
      customerPhone: z.string().min(8).max(20),
      customerEmail: z.string().email().optional().or(z.literal('')),
      type: z.enum(['bridal_consultation', 'custom_jewellery', 'exchange_evaluation', 'repair_service', 'general_viewing']),
      date: z.string().min(8).max(20),
      timeSlot: z.string().min(2).max(60),
      notes: z.string().max(400).optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid appointment details are required.' });
    }

    const shopRows = await db.select().from(shops).where(eq(shops.slug, slug)).limit(1);
    const shop = shopRows[0];
    if (!shop || shop.status === 'suspended') {
      return res.status(404).json({ error: 'Shop not available.' });
    }

    const [appt] = await db
      .insert(appointments)
      .values({
        id: `appt_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        shopId: shop.id,
        branchId: 'main',
        customerName: parsed.data.customerName.trim(),
        customerPhone: parsed.data.customerPhone.trim(),
        customerEmail: (parsed.data.customerEmail || '').trim(),
        type: parsed.data.type,
        date: parsed.data.date,
        timeSlot: parsed.data.timeSlot,
        status: 'pending',
        notes: parsed.data.notes || '',
      })
      .returning();

    res.status(201).json({ appointment: appt });
  } catch (err) {
    console.error('Appointment creation error:', err);
    res.status(500).json({ error: 'Failed to book showroom appointment.' });
  }
});

// Secure exact-match booking verification lookup (no substring enumeration or cross-shop leak!)
const lookupSchema = z.object({
  shopSlug: z.string().min(1),
  bookingNumber: z.string().min(5),
  phone: z.string().min(8),
  pin: z.string().regex(/^\d{6}$/, '6-digit verification PIN is required'),
});

router.post('/bookings/lookup', publicLimiter, async (req, res) => {
  try {
    const parsed = lookupSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: 'Exact Shop Slug, Booking Number, Phone Number, and 6-digit Tracking PIN are required.',
      });
    }

    const shopRows = await db
      .select()
      .from(shops)
      .where(eq(shops.slug, parsed.data.shopSlug.toLowerCase().trim()))
      .limit(1);
    const shop = shopRows[0];
    if (!shop) {
      return res.status(404).json({ error: 'No matching booking found.' });
    }

    const bkRows = await db
      .select()
      .from(bookings)
      .where(
        and(
          eq(bookings.shopId, shop.id),
          eq(bookings.bookingNumber, parsed.data.bookingNumber.trim().toUpperCase())
        )
      )
      .limit(1);

    const booking = bkRows[0];
    if (!booking) {
      return res.status(404).json({ error: 'No matching booking found.' });
    }

    const phoneMatches =
      normalizePhoneDigits(booking.customerPhone) === normalizePhoneDigits(parsed.data.phone);
    const pinMatches = verifyBookingPin(booking.bookingNumber, parsed.data.pin, booking.verificationHash);

    if (!phoneMatches || !pinMatches) {
      return res.status(404).json({ error: 'No matching booking found.' });
    }

    res.json({
      bookings: [
        {
          bookingNumber: booking.bookingNumber,
          shopName: shop.name,
          shopPhone: shop.phone,
          shopAddress: shop.address,
          productName: booking.productName,
          productImageUrl: booking.productImageUrl,
          productPrice: booking.productPrice,
          visitDate: booking.visitDate,
          visitTimeSlot: booking.visitTimeSlot,
          status: booking.status,
          expiresAt: booking.expiresAt,
          createdAt: booking.createdAt,
        },
      ],
    });
  } catch (err) {
    console.error('Booking lookup error:', err);
    res.status(500).json({ error: 'Failed to verify booking status.' });
  }
});

// Explicitly block unverified substring GET enumeration
router.get('/bookings/lookup', publicLimiter, (_req, res) => {
  res.status(400).json({
    error: 'Booking lookup requires exact verification via Booking Number, Phone Number, and 6-digit PIN.',
  });
});

// Public Digital Jewellery Passport verification scoped by shopSlug + exact jewelleryId
router.get('/store/:shopSlug/passport/:jewelleryId', publicLimiter, async (req, res) => {
  try {
    const slug = (req.params.shopSlug || '').toLowerCase().trim();
    const jid = (req.params.jewelleryId || '').trim().toUpperCase();
    const shopRows = await db.select().from(shops).where(eq(shops.slug, slug)).limit(1);
    const shop = shopRows[0];
    if (!shop) return res.status(404).json({ error: 'Shop not found.' });

    const rows = await db
      .select()
      .from(digitalPassports)
      .where(and(eq(digitalPassports.shopId, shop.id), eq(digitalPassports.jewelleryId, jid)))
      .limit(1);

    if (!rows[0]) {
      return res.status(404).json({ error: 'Digital Jewellery Passport not found.' });
    }
    res.json({ passport: rows[0] });
  } catch (err) {
    console.error('Passport lookup error:', err);
    res.status(500).json({ error: 'Unable to verify passport.' });
  }
});

// Public Repair Status tracker scoped by shopSlug + exact repairNumber + last 4 phone digits
router.get('/store/:shopSlug/repair/:repairNumber', publicLimiter, async (req, res) => {
  try {
    const slug = (req.params.shopSlug || '').toLowerCase().trim();
    const repairNumber = (req.params.repairNumber || '').trim().toUpperCase();
    const phoneLast4 = String(req.query.phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (phoneLast4.length !== 4) {
      return res.status(400).json({ error: 'Last 4 digits of registered phone number are required.' });
    }

    const shopRows = await db.select().from(shops).where(eq(shops.slug, slug)).limit(1);
    const shop = shopRows[0];
    if (!shop) return res.status(404).json({ error: 'Shop not found.' });

    const rows = await db
      .select()
      .from(repairs)
      .where(and(eq(repairs.shopId, shop.id), eq(repairs.repairNumber, repairNumber)))
      .limit(1);

    const repair = rows[0];
    if (!repair || repair.customerPhone.replace(/\D/g, '').slice(-4) !== phoneLast4) {
      return res.status(404).json({ error: 'Repair job not found.' });
    }

    res.json({
      repair: {
        repairNumber: repair.repairNumber,
        itemDescription: repair.itemDescription,
        category: repair.category,
        status: repair.status,
        estimatedCost: repair.estimatedCost,
        receivedDate: repair.receivedDate,
        expectedDeliveryDate: repair.expectedDeliveryDate,
      },
    });
  } catch (err) {
    console.error('Repair tracker error:', err);
    res.status(500).json({ error: 'Failed to fetch repair status.' });
  }
});

export default router;
