import express from 'express';
const { Router } = express;
import crypto from 'crypto';
import { desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import {
  auditLogs,
  bookings,
  branches,
  customers,
  databaseBackups,
  passwordResets,
  products,
  sales,
  sessions,
  shops,
  shopSupportGrants,
  users,
} from '../../db/schema.ts';
import { ALLOWED_STAFF_ROLES, generateResetToken } from '../security.ts';
import { authenticate, type AuthenticatedRequest, requireRole } from '../middleware.ts';
import { recordAuditLog } from '../auditService.ts';
import {
  createDatabaseBackup,
  restoreDatabaseFromBackup,
  verifyBackupIntegrity,
} from '../backupService.ts';

const router = Router();

router.use(authenticate, requireRole('platform_admin'));

function toSanitizedUser(u: {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  shopId: string;
  branchId: string;
  status: string;
  mfaEnabled: boolean;
  hashAlgorithm?: string | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    phone: u.phone,
    role: u.role,
    shopId: u.shopId,
    branchId: u.branchId,
    status: u.status,
    mfaEnabled: Boolean(u.mfaEnabled),
    needsInitialClaim: u.hashAlgorithm === 'unclaimed',
    lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : null,
    createdAt: u.createdAt ? new Date(u.createdAt).toISOString() : null,
  };
}

// -------------------------------------------------------------
// REGISTERED SHOPS DIRECTORY (Search, Filter, Sort, Pagination)
// -------------------------------------------------------------
router.get('/shops', async (req: AuthenticatedRequest, res) => {
  try {
    const [allShops, allProducts, allSales, allBookings, allUsers, allGrants] = await Promise.all([
      db.select().from(shops).orderBy(desc(shops.createdAt)),
      db.select({ id: products.id, shopId: products.shopId }).from(products),
      db.select({ id: sales.id, shopId: sales.shopId }).from(sales),
      db.select({ id: bookings.id, shopId: bookings.shopId }).from(bookings),
      db
        .select({
          id: users.id,
          shopId: users.shopId,
          role: users.role,
          name: users.name,
          email: users.email,
          phone: users.phone,
          status: users.status,
          lastLoginAt: users.lastLoginAt,
        })
        .from(users),
      db.select().from(shopSupportGrants),
    ]);

    const now = new Date();
    let shopsWithStats = allShops.map((s) => {
      const shopUsers = allUsers.filter((u) => u.shopId === s.id);
      const owner = shopUsers.find((u) => u.role === 'owner');
      const hasActiveSupportGrant = allGrants.some(
        (g) => g.shopId === s.id && !g.revokedAt && new Date(g.expiresAt) > now
      );

      let latestLoginMs = 0;
      for (const u of shopUsers) {
        if (u.lastLoginAt) {
          const t = new Date(u.lastLoginAt).getTime();
          if (t > latestLoginMs) latestLoginMs = t;
        }
      }

      return {
        ...s,
        ownerName: owner?.name || 'Owner',
        ownerEmail: owner?.email || s.email || '',
        ownerPhone: owner?.phone || s.phone || '',
        lastLoginAt: latestLoginMs > 0 ? new Date(latestLoginMs).toISOString() : null,
        productsCount: allProducts.filter((p) => p.shopId === s.id).length,
        salesCount: allSales.filter((sl) => sl.shopId === s.id).length,
        bookingsCount: allBookings.filter((b) => b.shopId === s.id).length,
        staffCount: shopUsers.length,
        activeStaffCount: shopUsers.filter((u) => u.status === 'active').length,
        hasActiveSupportGrant,
      };
    });

    // Optional filtering
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const planFilter = typeof req.query.plan === 'string' ? req.query.plan.trim().toLowerCase() : '';

    if (search) {
      shopsWithStats = shopsWithStats.filter(
        (s) =>
          s.id.toLowerCase().includes(search) ||
          s.name.toLowerCase().includes(search) ||
          s.slug.toLowerCase().includes(search) ||
          s.ownerName.toLowerCase().includes(search) ||
          s.ownerEmail.toLowerCase().includes(search) ||
          (s.phone && s.phone.toLowerCase().includes(search)) ||
          (s.city && s.city.toLowerCase().includes(search)) ||
          (s.state && s.state.toLowerCase().includes(search))
      );
    }

    if (statusFilter && statusFilter !== 'all') {
      shopsWithStats = shopsWithStats.filter((s) => s.status.toLowerCase() === statusFilter);
    }

    if (planFilter && planFilter !== 'all') {
      shopsWithStats = shopsWithStats.filter((s) => s.plan.toLowerCase() === planFilter);
    }

    // Optional sorting
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'createdAt';
    const sortDir = req.query.sortDir === 'asc' ? 1 : -1;
    shopsWithStats.sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name) * sortDir;
      if (sortBy === 'staffCount') return (a.staffCount - b.staffCount) * sortDir;
      if (sortBy === 'lastLoginAt') {
        const ta = a.lastLoginAt ? new Date(a.lastLoginAt).getTime() : 0;
        const tb = b.lastLoginAt ? new Date(b.lastLoginAt).getTime() : 0;
        return (ta - tb) * sortDir;
      }
      const ca = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const cb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return (ca - cb) * sortDir;
    });

    const totalCount = shopsWithStats.length;
    const rawPage = Number(req.query.page || 1);
    const rawPageSize = req.query.pageSize ? Number(req.query.pageSize) : 0;
    const page = Number.isFinite(rawPage) && rawPage > 0 ? Math.floor(rawPage) : 1;
    const pageSize =
      Number.isFinite(rawPageSize) && rawPageSize > 0 ? Math.min(100, Math.floor(rawPageSize)) : totalCount || 50;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const pagedShops =
      req.query.pageSize || req.query.page
        ? shopsWithStats.slice((page - 1) * pageSize, page * pageSize)
        : shopsWithStats;

    res.json({
      shops: pagedShops,
      totalCount,
      page,
      pageSize,
      totalPages,
    });
  } catch (err) {
    console.error('Admin shops list error:', err);
    res.status(500).json({ error: 'Failed to load shops overview.' });
  }
});

// -------------------------------------------------------------
// DETAILED SHOP TENANT PROFILE (No private customer/invoice PII leaked)
// -------------------------------------------------------------
router.get('/shops/:shopId', async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId } = req.params;
    const [shopRows, shopUsers, shopBranches, prodRows, saleRows, bookingRows, custRows, grantRows, activityRows] =
      await Promise.all([
        db.select().from(shops).where(eq(shops.id, shopId)).limit(1),
        db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            phone: users.phone,
            role: users.role,
            shopId: users.shopId,
            branchId: users.branchId,
            status: users.status,
            mfaEnabled: users.mfaEnabled,
            hashAlgorithm: users.hashAlgorithm,
            lastLoginAt: users.lastLoginAt,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(eq(users.shopId, shopId)),
        db.select().from(branches).where(eq(branches.shopId, shopId)),
        db.select({ id: products.id }).from(products).where(eq(products.shopId, shopId)),
        db.select({ id: sales.id }).from(sales).where(eq(sales.shopId, shopId)),
        db.select({ id: bookings.id }).from(bookings).where(eq(bookings.shopId, shopId)),
        db.select({ id: customers.id }).from(customers).where(eq(customers.shopId, shopId)),
        db
          .select({
            id: shopSupportGrants.id,
            reason: shopSupportGrants.reason,
            ticketRef: shopSupportGrants.ticketRef,
            expiresAt: shopSupportGrants.expiresAt,
            revokedAt: shopSupportGrants.revokedAt,
            createdAt: shopSupportGrants.createdAt,
          })
          .from(shopSupportGrants)
          .where(eq(shopSupportGrants.shopId, shopId))
          .orderBy(desc(shopSupportGrants.createdAt)),
        db
          .select({
            id: auditLogs.id,
            action: auditLogs.action,
            entityType: auditLogs.entityType,
            entityId: auditLogs.entityId,
            userName: auditLogs.userName,
            userRole: auditLogs.userRole,
            details: auditLogs.details,
            timestamp: auditLogs.timestamp,
          })
          .from(auditLogs)
          .where(or(eq(auditLogs.shopId, shopId), eq(auditLogs.entityId, shopId)))
          .orderBy(desc(auditLogs.timestamp))
          .limit(40),
      ]);

    const shop = shopRows[0];
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    const sanitizedUsers = shopUsers.map(toSanitizedUser);
    const owner = sanitizedUsers.find((u) => u.role === 'owner') || null;

    const registrationActions = new Set([
      'SHOP_ONBOARDED',
      'INITIAL_ACCESS_CLAIMED',
      'SHOP_ACTIVE',
      'SHOP_SUSPENDED',
      'SHOP_PENDING',
      'SHOP_PLAN_UPDATED',
    ]);
    const registrationHistory = activityRows.filter((a) => registrationActions.has(a.action));

    const lastActivityAt = activityRows[0]?.timestamp
      ? new Date(activityRows[0].timestamp).toISOString()
      : shop.updatedAt
      ? new Date(shop.updatedAt).toISOString()
      : null;

    res.json({
      shop,
      owner,
      users: sanitizedUsers,
      branches: shopBranches,
      usageStats: {
        productsCount: prodRows.length,
        salesCount: saleRows.length,
        bookingsCount: bookingRows.length,
        customersCount: custRows.length,
        employeesCount: sanitizedUsers.length,
        activeEmployeesCount: sanitizedUsers.filter((u) => u.status === 'active').length,
        branchesCount: shopBranches.length,
        lastActivityAt,
      },
      registrationHistory,
      recentActivity: activityRows.slice(0, 20),
      supportGrants: grantRows,
    });
  } catch (err) {
    console.error('Admin shop details error:', err);
    res.status(500).json({ error: 'Failed to load shop profile details.' });
  }
});

// -------------------------------------------------------------
// INITIALIZE OR PREPARE SHOP OWNER ACCOUNT (Platform Admin only; never uses hardcoded passwords)
// -------------------------------------------------------------
const initOwnerSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  email: z.string().email().optional(),
  phone: z.string().max(30).optional(),
  issueResetToken: z.boolean().optional().default(true),
});

router.post('/shops/:shopId/owner/initialize', async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId } = req.params;
    const parsed = initOwnerSchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid owner details.' });
    }

    const shopRows = await db.select().from(shops).where(eq(shops.id, shopId)).limit(1);
    const shop = shopRows[0];
    if (!shop) {
      return res.status(404).json({ error: 'Shop not found.' });
    }

    const shopUsers = await db.select().from(users).where(eq(users.shopId, shopId));
    const existingOwner = shopUsers.find((u) => u.role === 'owner');
    const shopBranches = await db.select().from(branches).where(eq(branches.shopId, shopId));
    const mainBranch = shopBranches.find((b) => b.isMain) || shopBranches[0];
    const now = new Date();

    const requestedEmail = parsed.data.email ? parsed.data.email.toLowerCase().trim() : '';
    if (requestedEmail && (!existingOwner || existingOwner.email !== requestedEmail)) {
      const collision = await db.select({ id: users.id }).from(users).where(eq(users.email, requestedEmail)).limit(1);
      if (collision.length > 0 && collision[0].id !== existingOwner?.id) {
        return res.status(409).json({ error: `Email "${requestedEmail}" is already associated with another account.` });
      }
    }

    const txResult = await db.transaction(async (tx) => {
      let ownerRecord: any;
      let actionType: 'SHOP_OWNER_INITIALIZED' | 'SHOP_OWNER_SETUP_UPDATED' = 'SHOP_OWNER_SETUP_UPDATED';
      let setupToken: string | null = null;
      let expiresAt: string | null = null;

      if (!existingOwner) {
        const emailToUse = requestedEmail || shop.email?.toLowerCase().trim();
        if (!emailToUse) {
          throw Object.assign(new Error('An email address is required to initialize the shop owner account.'), { statusCode: 400 });
        }
        const newOwnerId = `user_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
        const [created] = await tx
          .insert(users)
          .values({
            id: newOwnerId,
            shopId,
            branchId: mainBranch?.id || '',
            name: (parsed.data.name || `${shop.name} Owner`).trim(),
            email: emailToUse,
            phone: (parsed.data.phone || shop.phone || '').trim(),
            passwordHash: '',
            salt: '',
            hashAlgorithm: 'unclaimed',
            role: 'owner',
            status: 'active',
            mfaEnabled: false,
            mustChangePassword: true,
            tokenVersion: 1,
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        ownerRecord = created;
        actionType = 'SHOP_OWNER_INITIALIZED';
      } else {
        const nextEmail = requestedEmail || existingOwner.email;
        const emailChanged = nextEmail !== existingOwner.email;
        const nextName = parsed.data.name ? parsed.data.name.trim() : existingOwner.name;
        const nextPhone = parsed.data.phone !== undefined ? parsed.data.phone.trim() : existingOwner.phone;

        const [updated] = await tx
          .update(users)
          .set({
            name: nextName,
            email: nextEmail,
            phone: nextPhone,
            uid: emailChanged ? null : existingOwner.uid,
            tokenVersion: emailChanged ? (existingOwner.tokenVersion || 1) + 1 : existingOwner.tokenVersion,
            status: 'active',
            updatedAt: now,
          })
          .where(eq(users.id, existingOwner.id))
          .returning();

        if (emailChanged) {
          await tx.update(sessions).set({ revokedAt: now }).where(eq(sessions.userId, existingOwner.id));
        }
        ownerRecord = updated;
      }

      if (parsed.data.issueResetToken) {
        const { rawToken, tokenHash } = generateResetToken();
        const expiryDate = new Date(now.getTime() + 15 * 60 * 1000);
        await tx.insert(passwordResets).values({
          id: `rst_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
          userId: ownerRecord.id,
          tokenHash,
          expiresAt: expiryDate,
          requestedIp: req.ip || '',
        });
        setupToken = rawToken;
        expiresAt = expiryDate.toISOString();
      }

      return { ownerRecord, actionType, setupToken, expiresAt };
    });

    const { ownerRecord, actionType, setupToken, expiresAt } = txResult;

    await recordAuditLog({
      shopId: 'platform',
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: 'platform_admin',
      action: actionType,
      entityType: 'User',
      entityId: ownerRecord.id,
      newValue: { shopId, ownerEmail: ownerRecord.email, tokenIssued: Boolean(setupToken) },
      ipAddress: req.ip || '',
      details:
        actionType === 'SHOP_OWNER_INITIALIZED'
          ? `Initialized missing owner account (${ownerRecord.email}) for shop "${shop.name}" (${shopId}).`
          : `Updated/prepared owner account (${ownerRecord.email}) for shop "${shop.name}" (${shopId})${
              setupToken ? ' and issued a single-use 15-minute setup token.' : '.'
            }`,
    });

    res.status(actionType === 'SHOP_OWNER_INITIALIZED' ? 201 : 200).json({
      message:
        actionType === 'SHOP_OWNER_INITIALIZED'
          ? 'Shop owner account initialized securely. Share the one-time setup code privately or have the owner claim access via Initial Setup / Google Sign-In.'
          : 'Shop owner account updated securely.',
      owner: toSanitizedUser(ownerRecord),
      setupToken,
      expiresAt,
    });
  } catch (err: any) {
    if (err?.statusCode === 400) {
      return res.status(400).json({ error: err.message });
    }
    if (err?.code === '23505') {
      return res.status(409).json({ error: 'That email address is already registered to another user.' });
    }
    console.error('Admin owner initialize error:', err);
    res.status(500).json({ error: 'Failed to initialize shop owner account.' });
  }
});

// -------------------------------------------------------------
// SHOP ACCOUNT MANAGEMENT (Activate / Suspend / Reactivate — preserves all shop data)
// -------------------------------------------------------------
router.patch('/shops/:shopId/status', async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId } = req.params;
    const status = req.body?.status;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 240) : '';

    if (status !== 'active' && status !== 'suspended' && status !== 'pending') {
      return res.status(400).json({ error: 'Status must be active, pending, or suspended.' });
    }

    const existingRows = await db.select().from(shops).where(eq(shops.id, shopId)).limit(1);
    const existing = existingRows[0];
    if (!existing) return res.status(404).json({ error: 'Shop not found.' });

    const now = new Date();
    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(shops)
        .set({ status, updatedAt: now })
        .where(eq(shops.id, shopId))
        .returning();

      // When suspending or moving to pending, immediately revoke active sessions for this tenant (never delete business data!)
      if (status === 'suspended' || status === 'pending') {
        await tx.update(sessions).set({ revokedAt: now }).where(eq(sessions.shopId, shopId));
      }
      return row;
    });

    await recordAuditLog({
      shopId: 'platform',
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: 'platform_admin',
      action: `SHOP_${status.toUpperCase()}`,
      entityType: 'Shop',
      entityId: shopId,
      previousValue: { status: existing.status },
      newValue: { status },
      ipAddress: req.ip || '',
      details: `Platform Admin changed shop "${updated.name}" status from ${existing.status} to ${status}.${
        reason ? ` Reason: ${reason}` : ''
      }`,
    });

    res.json({ message: `Shop is now ${status}.`, shop: updated });
  } catch (err) {
    console.error('Admin shop status error:', err);
    res.status(500).json({ error: 'Failed to update shop status.' });
  }
});

router.patch('/shops/:shopId/plan', async (req: AuthenticatedRequest, res) => {
  try {
    const { shopId } = req.params;
    const plan = req.body?.plan;
    if (!['starter', 'growth', 'pro', 'enterprise'].includes(plan)) {
      return res.status(400).json({ error: 'Invalid subscription plan.' });
    }

    const [updated] = await db
      .update(shops)
      .set({ plan, updatedAt: new Date() })
      .where(eq(shops.id, shopId))
      .returning();

    if (!updated) return res.status(404).json({ error: 'Shop not found.' });

    await recordAuditLog({
      shopId: 'platform',
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: 'platform_admin',
      action: 'SHOP_PLAN_UPDATED',
      entityType: 'Shop',
      entityId: shopId,
      newValue: { plan },
      ipAddress: req.ip || '',
      details: `Updated subscription plan for "${updated.name}" to ${plan}.`,
    });

    res.json({ message: `Plan updated to ${plan}.`, shop: updated });
  } catch (err) {
    console.error('Admin shop plan error:', err);
    res.status(500).json({ error: 'Failed to update plan.' });
  }
});

// -------------------------------------------------------------
// SHOP USER MANAGEMENT (Explicitly sanitized; never exposes secrets/hashes/MFA keys)
// -------------------------------------------------------------
router.get('/users', async (req: AuthenticatedRequest, res) => {
  try {
    const [allUsers, allShops] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          role: users.role,
          shopId: users.shopId,
          branchId: users.branchId,
          status: users.status,
          mfaEnabled: users.mfaEnabled,
          lastLoginAt: users.lastLoginAt,
          createdAt: users.createdAt,
        })
        .from(users)
        .orderBy(desc(users.createdAt)),
      db.select({ id: shops.id, name: shops.name, slug: shops.slug }).from(shops),
    ]);

    const shopMap = new Map(allShops.map((s) => [s.id, s]));

    let formatted = allUsers.map((u) => {
      const shop = shopMap.get(u.shopId);
      return {
        ...toSanitizedUser(u),
        shopName: u.shopId === 'platform' ? 'SONAR Platform' : shop?.name || u.shopId,
        shopSlug: shop?.slug || '',
      };
    });

    const shopFilter = typeof req.query.shopId === 'string' ? req.query.shopId.trim() : '';
    const roleFilter = typeof req.query.role === 'string' ? req.query.role.trim().toLowerCase() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim().toLowerCase() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    if (shopFilter && shopFilter !== 'all') {
      formatted = formatted.filter((u) => u.shopId === shopFilter);
    }
    if (roleFilter && roleFilter !== 'all') {
      formatted = formatted.filter((u) => u.role.toLowerCase() === roleFilter);
    }
    if (statusFilter && statusFilter !== 'all') {
      formatted = formatted.filter((u) => u.status.toLowerCase() === statusFilter);
    }
    if (search) {
      formatted = formatted.filter(
        (u) =>
          u.name.toLowerCase().includes(search) ||
          u.email.toLowerCase().includes(search) ||
          u.shopId.toLowerCase().includes(search) ||
          u.shopName.toLowerCase().includes(search) ||
          u.role.toLowerCase().includes(search)
      );
    }

    res.json({ users: formatted });
  } catch (err) {
    console.error('Admin users list error:', err);
    res.status(500).json({ error: 'Failed to load shop users.' });
  }
});

router.patch('/users/:userId/status', async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = req.params;
    const status = req.body?.status;
    if (status !== 'active' && status !== 'inactive') {
      return res.status(400).json({ error: 'Status must be active or inactive.' });
    }
    if (userId === req.user!.id) {
      return res.status(400).json({ error: 'You cannot deactivate your own platform administrator account.' });
    }

    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: users.role,
        shopId: users.shopId,
        branchId: users.branchId,
        status: users.status,
        mfaEnabled: users.mfaEnabled,
        tokenVersion: users.tokenVersion,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const target = rows[0];
    if (!target) return res.status(404).json({ error: 'User not found.' });

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          status,
          tokenVersion: (target.tokenVersion || 1) + 1,
          updatedAt: now,
        })
        .where(eq(users.id, target.id));

      if (status === 'inactive') {
        await tx.update(sessions).set({ revokedAt: now }).where(eq(sessions.userId, target.id));
      }
    });

    await recordAuditLog({
      shopId: 'platform',
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: 'platform_admin',
      action: 'ADMIN_USER_STATUS_UPDATED',
      entityType: 'User',
      entityId: target.id,
      previousValue: { status: target.status, shopId: target.shopId },
      newValue: { status, shopId: target.shopId },
      ipAddress: req.ip || '',
      details: `Platform Admin set user ${target.email} (${target.shopId}) status to ${status}.`,
    });

    res.json({
      message: `User ${target.name} is now ${status}.`,
      user: toSanitizedUser({ ...target, status }),
    });
  } catch (err) {
    console.error('Admin user status error:', err);
    res.status(500).json({ error: 'Failed to update user status.' });
  }
});

router.patch('/users/:userId/role', async (req: AuthenticatedRequest, res) => {
  try {
    const { userId } = req.params;
    const parsed = z.object({ role: z.enum(ALLOWED_STAFF_ROLES) }).safeParse(req.body);
    if (!parsed.success) {
      return res.status(403).json({
        error: `Role change denied. Allowed staff roles: ${ALLOWED_STAFF_ROLES.join(', ')}.`,
      });
    }

    const rows = await db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: users.role,
        shopId: users.shopId,
        branchId: users.branchId,
        status: users.status,
        mfaEnabled: users.mfaEnabled,
        tokenVersion: users.tokenVersion,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    const target = rows[0];
    if (!target) return res.status(404).json({ error: 'User not found.' });
    if (target.role === 'owner' || target.role === 'platform_admin' || target.shopId === 'platform') {
      return res.status(403).json({
        error: 'Cannot reassign roles for Shop Owner or Platform Administrator accounts.',
      });
    }

    const nextRole = parsed.data.role;
    await db
      .update(users)
      .set({
        role: nextRole,
        tokenVersion: (target.tokenVersion || 1) + 1,
        updatedAt: new Date(),
      })
      .where(eq(users.id, target.id));

    await recordAuditLog({
      shopId: 'platform',
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: 'platform_admin',
      action: 'ADMIN_USER_ROLE_UPDATED',
      entityType: 'User',
      entityId: target.id,
      previousValue: { role: target.role, shopId: target.shopId },
      newValue: { role: nextRole, shopId: target.shopId },
      ipAddress: req.ip || '',
      details: `Platform Admin updated staff role for ${target.email} (${target.shopId}) from ${target.role} to ${nextRole}.`,
    });

    res.json({
      message: `Updated ${target.name}'s role to ${nextRole}.`,
      user: toSanitizedUser({ ...target, role: nextRole }),
    });
  } catch (err) {
    console.error('Admin user role error:', err);
    res.status(500).json({ error: 'Failed to update user role.' });
  }
});

// -------------------------------------------------------------
// LIVE PLATFORM STATISTICS (Computed strictly from PostgreSQL)
// -------------------------------------------------------------
router.get('/stats', async (_req: AuthenticatedRequest, res) => {
  try {
    const [allShops, allProducts, allSales, allBookings, allUsers] = await Promise.all([
      db.select({ id: shops.id, status: shops.status, createdAt: shops.createdAt }).from(shops),
      db.select({ id: products.id }).from(products),
      db.select({ grandTotal: sales.grandTotal, saleStatus: sales.saleStatus }).from(sales),
      db.select({ id: bookings.id }).from(bookings),
      db
        .select({
          id: users.id,
          shopId: users.shopId,
          role: users.role,
          hashAlgorithm: users.hashAlgorithm,
        })
        .from(users),
    ]);

    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

    const totalGMV = allSales
      .filter((s) => s.saleStatus === 'completed')
      .reduce((sum, s) => sum + (s.grandTotal || 0), 0);

    const unclaimedShopIds = new Set(
      allUsers.filter((u) => u.role === 'owner' && u.hashAlgorithm === 'unclaimed').map((u) => u.shopId)
    );

    const pendingShops = allShops.filter((s) => s.status === 'pending').length;
    const pendingRegistrations = allShops.filter(
      (s) => s.status === 'pending' || unclaimedShopIds.has(s.id)
    ).length;

    res.json({
      totalShops: allShops.length,
      activeShops: allShops.filter((s) => s.status === 'active').length,
      pendingShops,
      pendingRegistrations,
      suspendedShops: allShops.filter((s) => s.status === 'suspended').length,
      totalShopUsers: allUsers.filter((u) => u.shopId !== 'platform').length,
      newRegistrationsThisMonth: allShops.filter((s) => new Date(s.createdAt) >= startOfMonth).length,
      totalProducts: allProducts.length,
      totalSalesCount: allSales.length,
      totalGMV,
      totalBookings: allBookings.length,
      totalUsers: allUsers.length,
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    res.status(500).json({ error: 'Failed to load platform stats.' });
  }
});

router.get('/audit-logs', async (_req: AuthenticatedRequest, res) => {
  try {
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.timestamp)).limit(500);
    res.json({ logs });
  } catch (err) {
    console.error('Admin audit logs error:', err);
    res.status(500).json({ error: 'Failed to load platform audit logs.' });
  }
});

// Database Backup & Recovery endpoints
router.get('/backups', async (_req: AuthenticatedRequest, res) => {
  try {
    const backups = await db
      .select()
      .from(databaseBackups)
      .orderBy(desc(databaseBackups.createdAt));
    res.json({ backups });
  } catch (err) {
    console.error('List backups error:', err);
    res.status(500).json({ error: 'Failed to list database backups.' });
  }
});

router.post('/backups', async (req: AuthenticatedRequest, res) => {
  try {
    const backup = await createDatabaseBackup({
      triggerType: 'manual',
      createdByUserId: req.user!.id,
    });
    res.status(201).json({ backup });
  } catch (err) {
    console.error('Create backup error:', err);
    res.status(500).json({ error: 'Failed to create database backup.' });
  }
});

router.post('/backups/:backupId/verify', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await verifyBackupIntegrity(req.params.backupId);
    res.json(result);
  } catch (err: any) {
    console.error('Verify backup error:', err);
    res.status(404).json({ error: err.message || 'Failed to verify backup.' });
  }
});

router.post('/backups/:backupId/restore', async (req: AuthenticatedRequest, res) => {
  try {
    const result = await restoreDatabaseFromBackup(req.params.backupId, req.user!.id);
    res.json({ message: 'Database restored successfully from verified snapshot.', ...result });
  } catch (err: any) {
    console.error('Restore backup error:', err);
    res.status(400).json({ error: err.message || 'Failed to restore backup.' });
  }
});

export default router;
