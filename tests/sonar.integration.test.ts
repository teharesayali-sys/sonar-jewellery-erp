import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { eq, inArray, like } from 'drizzle-orm';

dotenv.config();

import { createApp } from '../server.ts';
import { db, pool } from '../src/db/index.ts';
import {
  aiAlertStates,
  auditLogs,
  bookings,
  branches,
  categories,
  customers,
  databaseBackups,
  digitalPassports,
  draftBills,
  expenses,
  inventoryMovements,
  karigarJobs,
  karigarProfiles,
  metalRateHistory,
  metalRates,
  oldGoldExchanges,
  passwordResets,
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
} from '../src/db/schema.ts';
import {
  calculateOldGoldExchange,
  calculateProductPrice,
  computeFineWeight,
  resolveGstPercent,
} from '../src/shared/jewelleryMath.ts';
import { generateTotpCode, hashPassword, verifyPassword } from '../src/server/security.ts';
import {
  buildInvoicePdfBuffer,
  buildCreditNotePdfBuffer,
} from '../src/utils/invoicePdf.ts';

let server: http.Server;
let baseUrl = '';
const runTag = `${Date.now()}_${Math.floor(Math.random() * 1000)}`;

// Track created IDs for guaranteed cleanup
const testShopIds: string[] = [];
const testUserIds: string[] = [];
const testBackupIds: string[] = [];

// Shared test tokens & entities
let shopAId = '';
let shopASlug = '';
let ownerAToken = '';
let ownerAId = '';
let salesAToken = '';
let salesAId = '';
let caAToken = '';
let productAUniqueId = '';
let productABulkId = '';
let supplierAId = '';
let partialSaleId = '';

let shopBId = '';
let shopBSlug = '';
let ownerBToken = '';
let salesBEmail = '';
let productBId = '';

let testAdminId = '';
let testAdminToken = '';
let supportGrantId = '';
let refreshedOwnerBToken = '';
let refreshedSalesAToken = '';

async function apiCall(
  method: string,
  urlPath: string,
  body?: unknown,
  token?: string
): Promise<{ status: number; data: any }> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'SONAR-SPA',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  // Trigger DB readiness / migration check
  const health = await apiCall('GET', '/api/health');
  assert.equal(health.status, 200);
});

after(async () => {
  try {
    // Clean up test shops & child records in FK-safe order
    if (testShopIds.length > 0) {
      await db.delete(saleReturns).where(inArray(saleReturns.shopId, testShopIds));
      await db.delete(draftBills).where(inArray(draftBills.shopId, testShopIds));
      await db.delete(inventoryMovements).where(inArray(inventoryMovements.shopId, testShopIds));
      await db.delete(bookings).where(inArray(bookings.shopId, testShopIds));
      await db.delete(sales).where(inArray(sales.shopId, testShopIds));
      await db.delete(purchases).where(inArray(purchases.shopId, testShopIds));
      await db.delete(oldGoldExchanges).where(inArray(oldGoldExchanges.shopId, testShopIds));
      await db.delete(karigarJobs).where(inArray(karigarJobs.shopId, testShopIds));
      await db.delete(karigarProfiles).where(inArray(karigarProfiles.shopId, testShopIds));
      await db.delete(repairs).where(inArray(repairs.shopId, testShopIds));
      await db.delete(expenses).where(inArray(expenses.shopId, testShopIds));
      await db.delete(digitalPassports).where(inArray(digitalPassports.shopId, testShopIds));
      await db.delete(products).where(inArray(products.shopId, testShopIds));
      await db.delete(customers).where(inArray(customers.shopId, testShopIds));
      await db.delete(suppliers).where(inArray(suppliers.shopId, testShopIds));
      await db.delete(categories).where(inArray(categories.shopId, testShopIds));
      await db.delete(metalRateHistory).where(inArray(metalRateHistory.shopId, testShopIds));
      await db.delete(metalRates).where(inArray(metalRates.shopId, testShopIds));
      await db.delete(taxSettings).where(inArray(taxSettings.shopId, testShopIds));
      await db.delete(storeSettings).where(inArray(storeSettings.shopId, testShopIds));
      await db.delete(shopSupportGrants).where(inArray(shopSupportGrants.shopId, testShopIds));
      await db.delete(aiAlertStates).where(inArray(aiAlertStates.shopId, testShopIds));
      await db.delete(branches).where(inArray(branches.shopId, testShopIds));
      await db.delete(auditLogs).where(inArray(auditLogs.shopId, testShopIds));
    }

    if (testUserIds.length > 0) {
      await db.delete(passwordResets).where(inArray(passwordResets.userId, testUserIds));
      await db.delete(sessions).where(inArray(sessions.userId, testUserIds));
      await db.delete(users).where(inArray(users.id, testUserIds));
    }

    if (testShopIds.length > 0) {
      await db.delete(shops).where(inArray(shops.id, testShopIds));
    }

    // Remove test platform admin & test backup snapshots
    await db.delete(auditLogs).where(like(auditLogs.userId, `%${runTag}%`));
    if (testBackupIds.length > 0) {
      const bkpRows = await db
        .select()
        .from(databaseBackups)
        .where(inArray(databaseBackups.id, testBackupIds));
      for (const b of bkpRows) {
        const fp = path.resolve(process.cwd(), 'data', 'backups', path.basename(b.fileName));
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      }
      await db.delete(databaseBackups).where(inArray(databaseBackups.id, testBackupIds));
    }
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
  }
});

// -------------------------------------------------------------------
// SUITE 1: Seeded Data Integrity (New Tehare Jewellers preserved)
// -------------------------------------------------------------------
test('Suite 1: Seeded New Tehare Jewellers integrity & unclaimed initial access', async () => {
  const pubStore = await apiCall('GET', '/api/public/store/new-tehare');
  assert.equal(pubStore.status, 200);
  assert.equal(pubStore.data.shop.name, 'New Tehare Jewellers');
  assert.equal(pubStore.data.products.length, 6);

  const [tehareCustomers, tehareSales, tehareBookings] = await Promise.all([
    db.select().from(customers).where(eq(customers.shopId, 'shop_tehare')),
    db.select().from(sales).where(eq(sales.shopId, 'shop_tehare')),
    db.select().from(bookings).where(eq(bookings.shopId, 'shop_tehare')),
  ]);

  assert.equal(tehareCustomers.length, 4);
  assert.ok(tehareSales.some((s) => s.id === 'sale_101'));
  assert.equal(tehareBookings.length, 3);

  const setupStatus = await apiCall('GET', '/api/auth/setup-status');
  assert.equal(setupStatus.status, 200);
  assert.equal(typeof setupStatus.data.needsInitialClaim, 'boolean');

  // Verify no passwordHash or salt is ever exposed in setup-status
  for (const acc of setupStatus.data.unclaimedAccounts || []) {
    assert.equal(acc.passwordHash, undefined);
    assert.equal(acc.salt, undefined);
  }
});

// -------------------------------------------------------------------
// SUITE 2: Shop Onboarding, PBKDF2-210k Auth Security, MFA, Lockout & AI Auth
// -------------------------------------------------------------------
test('Suite 2: Shop onboarding, PBKDF2-210k auth, lockout, session revocation, MFA, AI guard', async () => {
  // Unauthenticated AI Copilot MUST be rejected
  const unauthAi = await apiCall('POST', '/api/gemini/copilot', { query: 'How are sales?' });
  assert.equal(unauthAi.status, 401);

  // Register Shop A (independent test shop)
  shopASlug = `test-shop-a-${runTag}`.replace(/_/g, '-');
  const regA = await apiCall('POST', '/api/auth/register-shop', {
    shopName: `Test Jewellers A ${runTag}`,
    shopSlug: shopASlug,
    ownerName: 'Aarav Owner',
    ownerEmail: `owner.a.${runTag}@example.com`,
    ownerPhone: '+91 9811100001',
    password: 'StrongPass!2026A',
    address: 'Lane 1, Gold Market',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400002',
    gstin: '27TESTA0001A1Z5',
    defaultGstPercent: 3,
    staffInvites: [
      {
        name: 'Sales A',
        email: `sales.a.${runTag}@example.com`,
        phone: '+91 9811100002',
        role: 'salesperson',
        password: 'SalesPass!2026A',
      },
      {
        name: 'CA A',
        email: `ca.a.${runTag}@example.com`,
        phone: '+91 9811100003',
        role: 'ca',
        password: 'CaPass!2026A',
      },
    ],
  });

  assert.equal(regA.status, 201);
  assert.ok(regA.data.token);
  shopAId = regA.data.shop.id;
  ownerAToken = regA.data.token;
  ownerAId = regA.data.user.id;
  testShopIds.push(shopAId);
  testUserIds.push(ownerAId);

  // Verify PBKDF2-SHA512 210k stored in DB & never leaked in API
  assert.equal(regA.data.user.passwordHash, undefined);
  assert.equal(regA.data.user.salt, undefined);
  const [ownerRow] = await db.select().from(users).where(eq(users.id, ownerAId));
  assert.equal(ownerRow.hashAlgorithm, 'pbkdf2_sha512_210k');
  assert.ok(verifyPassword('StrongPass!2026A', ownerRow.passwordHash, ownerRow.salt, ownerRow.hashAlgorithm));
  assert.equal(verifyPassword('WrongPass!1', ownerRow.passwordHash, ownerRow.salt, ownerRow.hashAlgorithm), false);

  // Register Shop B (independent second tenant)
  shopBSlug = `test-shop-b-${runTag}`.replace(/_/g, '-');
  salesBEmail = `sales.b.${runTag}@example.com`;
  const regB = await apiCall('POST', '/api/auth/register-shop', {
    shopName: `Test Jewellers B ${runTag}`,
    shopSlug: shopBSlug,
    ownerName: 'Bhavna Owner',
    ownerEmail: `owner.b.${runTag}@example.com`,
    ownerPhone: '+91 9822200001',
    password: 'StrongPass!2026B',
    address: 'MG Road',
    city: 'Pune',
    state: 'Maharashtra',
    pincode: '411001',
    staffInvites: [
      {
        name: 'Sales B',
        email: salesBEmail,
        phone: '+91 9822200002',
        role: 'salesperson',
        password: 'SalesPass!2026B',
      },
    ],
  });

  assert.equal(regB.status, 201);
  shopBId = regB.data.shop.id;
  ownerBToken = regB.data.token;
  testShopIds.push(shopBId);
  testUserIds.push(regB.data.user.id);

  // Track staff user IDs for cleanup
  const staffA = await apiCall('GET', `/api/shops/${shopAId}/staff`, undefined, ownerAToken);
  assert.equal(staffA.status, 200);
  for (const s of staffA.data.staff) {
    if (!testUserIds.includes(s.id)) testUserIds.push(s.id);
    if (s.role === 'salesperson') salesAId = s.id;
  }

  const staffB = await apiCall('GET', `/api/shops/${shopBId}/staff`, undefined, ownerBToken);
  for (const s of staffB.data.staff) {
    if (!testUserIds.includes(s.id)) testUserIds.push(s.id);
  }

  // Login Sales A & CA A
  const loginSalesA = await apiCall('POST', '/api/auth/login', {
    email: `sales.a.${runTag}@example.com`,
    password: 'SalesPass!2026A',
  });
  assert.equal(loginSalesA.status, 200);
  salesAToken = loginSalesA.data.token;

  const loginCaA = await apiCall('POST', '/api/auth/login', {
    email: `ca.a.${runTag}@example.com`,
    password: 'CaPass!2026A',
  });
  assert.equal(loginCaA.status, 200);
  caAToken = loginCaA.data.token;

  // Invalid password rejected with 401 + brute-force lockout after 5 failures -> 429
  for (let i = 0; i < 5; i++) {
    const bad = await apiCall('POST', '/api/auth/login', {
      email: salesBEmail,
      password: 'WrongPassword123!',
    });
    assert.equal(bad.status, 401);
  }
  const locked = await apiCall('POST', '/api/auth/login', {
    email: salesBEmail,
    password: 'SalesPass!2026B',
  });
  assert.equal(locked.status, 429);

  // Owner-issued reset token + password change/reset revokes old session
  const resetIssue = await apiCall(
    'POST',
    `/api/shops/${shopAId}/staff/${salesAId}/issue-reset`,
    {},
    ownerAToken
  );
  assert.equal(resetIssue.status, 200);
  assert.ok(resetIssue.data.resetToken);

  const resetExec = await apiCall('POST', '/api/auth/reset-password', {
    token: resetIssue.data.resetToken,
    newPassword: 'SalesPass!2026A_New',
  });
  assert.equal(resetExec.status, 200);

  // Previous Sales A token MUST now be rejected (tokenVersion bumped & session revoked)
  const staleCheck = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, salesAToken);
  assert.equal(staleCheck.status, 401);

  // Re-login Sales A with new password & verify logout revokes token
  const reloginSalesA = await apiCall('POST', '/api/auth/login', {
    email: `sales.a.${runTag}@example.com`,
    password: 'SalesPass!2026A_New',
  });
  assert.equal(reloginSalesA.status, 200);
  const tempToken = reloginSalesA.data.token;
  const logoutRes = await apiCall('POST', '/api/auth/logout', {}, tempToken);
  assert.equal(logoutRes.status, 200);
  const postLogout = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, tempToken);
  assert.equal(postLogout.status, 401);

  // Re-acquire Sales A token cleanly for downstream RBAC tests
  const freshSalesA = await apiCall('POST', '/api/auth/login', {
    email: `sales.a.${runTag}@example.com`,
    password: 'SalesPass!2026A_New',
  });
  salesAToken = freshSalesA.data.token;

  // TOTP MFA Setup -> Enable -> Login challenge (403 until verified -> 200 after verify)
  const mfaSetup = await apiCall('POST', '/api/auth/mfa/setup', {}, ownerAToken);
  assert.equal(mfaSetup.status, 200);
  const mfaSecret = mfaSetup.data.secret;
  const validCode = generateTotpCode(mfaSecret);
  const mfaEnable = await apiCall(
    'POST',
    '/api/auth/mfa/enable',
    { secret: mfaSecret, code: validCode },
    ownerAToken
  );
  assert.equal(mfaEnable.status, 200);

  const mfaLogin = await apiCall('POST', '/api/auth/login', {
    email: `owner.a.${runTag}@example.com`,
    password: 'StrongPass!2026A',
  });
  assert.equal(mfaLogin.status, 200);
  assert.equal(mfaLogin.data.mfaRequired, true);
  const pendingMfaToken = mfaLogin.data.token;

  // Protected ERP endpoint MUST block with 403 while MFA pending
  const blockedMfa = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, pendingMfaToken);
  assert.equal(blockedMfa.status, 403);

  // Complete MFA verification
  const verifyMfa = await apiCall(
    'POST',
    '/api/auth/mfa/verify',
    { code: generateTotpCode(mfaSecret) },
    pendingMfaToken
  );
  assert.equal(verifyMfa.status, 200);
  ownerAToken = pendingMfaToken;

  const postMfa = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, ownerAToken);
  assert.equal(postMfa.status, 200);
});

// -------------------------------------------------------------------
// SUITE 3: Strict Multi-Tenant Data Isolation (Shop A vs Shop B & tehare)
// -------------------------------------------------------------------
test('Suite 3: Multi-tenant isolation across all ERP endpoints between Shop A and Shop B', async () => {
  // Seed operational data in Shop A & Shop B
  const prodARes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: `A-UNIQ-${runTag}`,
      name: 'Shop A Unique Gold Necklace',
      category: 'gold',
      purity: '22K',
      grossWeight: 20,
      stoneWeight: 0,
      makingChargeType: 'per_gram',
      makingChargeValue: 600,
      wastagePercent: 2,
      purchaseCost: 110000,
      stockCount: 1,
      showOnline: true,
      allowBooking: true,
    },
    ownerAToken
  );
  assert.equal(prodARes.status, 201);
  productAUniqueId = prodARes.data.product.id;

  const prodABulkRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: `A-BULK-${runTag}`,
      name: 'Shop A Silver Coins Pack',
      category: 'coins',
      purity: '999',
      grossWeight: 10,
      stoneWeight: 0,
      makingChargeType: 'fixed',
      makingChargeValue: 500,
      wastagePercent: 0,
      purchaseCost: 900,
      stockCount: 5,
    },
    ownerAToken
  );
  assert.equal(prodABulkRes.status, 201);
  productABulkId = prodABulkRes.data.product.id;

  const supARes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/suppliers`,
    {
      name: 'Bullion Trader A',
      companyName: 'A Bullion House',
      phone: '+91 9833300001',
    },
    ownerAToken
  );
  assert.equal(supARes.status, 201);
  supplierAId = supARes.data.supplier.id;

  const purARes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/purchases`,
    {
      billNumber: `PUR-A-${runTag}`,
      supplierId: supplierAId,
      items: [{ description: '24K Gold Bar', weight: 50 }],
      subtotal: 374000,
      gstAmount: 11220,
      totalAmount: 385220,
      amountPaid: 200000,
    },
    ownerAToken
  );
  assert.equal(purARes.status, 201);

  const expARes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/expenses`,
    {
      category: 'rent',
      title: 'Shop A Showroom Rent',
      amount: 35000,
      paymentMode: 'bank_transfer',
    },
    ownerAToken
  );
  assert.equal(expARes.status, 201);

  const kjARes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/karigar-jobs`,
    {
      karigarName: 'Raju Karigar',
      designName: 'Temple Bracelet',
      issuedMetalWeight: 15,
      expectedFinishedWeight: 14.7,
    },
    ownerAToken
  );
  assert.equal(kjARes.status, 201);

  const repARes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/repairs`,
    {
      customerName: 'Meera Patron',
      customerPhone: '+91 9844400001',
      itemDescription: 'Gold Chain Clasp',
      estimatedCost: 850,
    },
    ownerAToken
  );
  assert.equal(repARes.status, 201);

  // Create product in Shop B
  const prodBRes = await apiCall(
    'POST',
    `/api/shops/${shopBId}/products`,
    {
      sku: `B-UNIQ-${runTag}`,
      name: 'Shop B Diamond Ring',
      category: 'diamond',
      purity: '18K',
      grossWeight: 5,
      stoneWeight: 0.5,
      makingChargeType: 'fixed',
      makingChargeValue: 7500,
      purchaseCost: 42000,
      stockCount: 1,
    },
    ownerBToken
  );
  assert.equal(prodBRes.status, 201);
  productBId = prodBRes.data.product.id;

  // Cross-tenant attempts: Shop B Owner MUST receive 403 on every Shop A & shop_tehare route!
  const crossRoutes = [
    ['GET', `/api/shops/${shopAId}/products`],
    ['GET', `/api/shops/${shopAId}/customers`],
    ['GET', `/api/shops/${shopAId}/suppliers`],
    ['GET', `/api/shops/${shopAId}/purchases`],
    ['GET', `/api/shops/${shopAId}/sales`],
    ['GET', `/api/shops/${shopAId}/exchanges`],
    ['GET', `/api/shops/${shopAId}/karigar-jobs`],
    ['GET', `/api/shops/${shopAId}/repairs`],
    ['GET', `/api/shops/${shopAId}/expenses`],
    ['GET', `/api/shops/${shopAId}/reports/summary`],
    ['GET', `/api/shops/${shopAId}/bookings`],
    ['GET', `/api/shops/${shopAId}/settings`],
    ['GET', `/api/shops/${shopAId}/audit-logs`],
    ['GET', `/api/shops/shop_tehare/products`],
  ] as const;

  for (const [method, pathUrl] of crossRoutes) {
    const r = await apiCall(method, pathUrl, undefined, ownerBToken);
    assert.equal(r.status, 403, `Expected 403 for cross-tenant ${method} ${pathUrl}`);
  }

  // Shop A Owner cannot modify or sell Shop B's product ID even under Shop A's URL
  const crossProductSale = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      customerName: 'Cross Attack',
      customerPhone: '+91 9800099999',
      items: [{ productId: productBId, quantity: 1 }],
    },
    ownerAToken
  );
  assert.equal(crossProductSale.status, 404);
});

// -------------------------------------------------------------------
// SUITE 4: Role-Based Access Control (Admin Support Grant, Salesperson, CA, Karigar)
// -------------------------------------------------------------------
test('Suite 4: Strict server-side RBAC for Platform Admin (Support Grant), Salesperson, CA, and Karigar', async () => {
  // Insert temporary test platform_admin user & session directly
  testAdminId = `user_admin_${runTag}`;
  const adminCreds = hashPassword('AdminPass!2026');
  await db.insert(users).values({
    id: testAdminId,
    shopId: 'platform',
    branchId: 'platform',
    name: 'Test Platform Admin',
    email: `admin.${runTag}@sonar.local`,
    phone: '+91 9000000000',
    passwordHash: adminCreds.hash,
    salt: adminCreds.salt,
    hashAlgorithm: 'pbkdf2_sha512_210k',
    role: 'platform_admin',
    status: 'active',
  });
  testUserIds.push(testAdminId);

  const rawAdminToken = `snr_test_admin_${runTag}`;
  const { sha256Hex } = await import('../src/server/security.ts');
  await db.insert(sessions).values({
    id: `sess_admin_${runTag}`,
    userId: testAdminId,
    shopId: 'platform',
    tokenHash: sha256Hex(rawAdminToken),
    tokenVersion: 1,
    mfaVerified: true,
    expiresAt: new Date(Date.now() + 3600_000),
  });
  testAdminToken = rawAdminToken;

  // Platform Admin WITHOUT owner support grant MUST get 403 on Shop A operational data
  const adminNoGrant = await apiCall('GET', `/api/shops/${shopAId}/sales`, undefined, testAdminToken);
  assert.equal(adminNoGrant.status, 403);

  // Shop A Owner creates temporary Support Grant -> Platform Admin now gets 200
  const grantRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/support-grants`,
    { reason: 'Verify GST billing reconciliation', durationHours: 4 },
    ownerAToken
  );
  assert.equal(grantRes.status, 201);
  supportGrantId = grantRes.data.grant.id;

  const adminWithGrant = await apiCall('GET', `/api/shops/${shopAId}/sales`, undefined, testAdminToken);
  assert.equal(adminWithGrant.status, 200);

  // Owner revokes Support Grant -> Platform Admin returns to 403 immediately
  const revokeRes = await apiCall(
    'DELETE',
    `/api/shops/${shopAId}/support-grants/${supportGrantId}`,
    undefined,
    ownerAToken
  );
  assert.equal(revokeRes.status, 200);

  const adminPostRevoke = await apiCall('GET', `/api/shops/${shopAId}/sales`, undefined, testAdminToken);
  assert.equal(adminPostRevoke.status, 403);

  // Salesperson RBAC:
  // 1) purchaseCost MUST be stripped from products list
  const salesProds = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, salesAToken);
  assert.equal(salesProds.status, 200);
  assert.equal(salesProds.data.products[0].purchaseCost, undefined);

  // 2) Blocked (403) from suppliers, purchases, expenses, reports, audit-logs, staff
  for (const blockedPath of [
    `/api/shops/${shopAId}/suppliers`,
    `/api/shops/${shopAId}/purchases`,
    `/api/shops/${shopAId}/expenses`,
    `/api/shops/${shopAId}/reports/summary`,
    `/api/shops/${shopAId}/audit-logs`,
    `/api/shops/${shopAId}/staff`,
  ]) {
    const r = await apiCall('GET', blockedPath, undefined, salesAToken);
    assert.equal(r.status, 403, `Salesperson must get 403 on ${blockedPath}`);
  }

  // 3) Discount > 10% rejected with 403
  const highDiscSale = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      customerName: 'Discount Test',
      customerPhone: '+91 9855500001',
      items: [{ productId: productABulkId, quantity: 1 }],
      discountAmount: 5000, // well over 10%
    },
    salesAToken
  );
  assert.equal(highDiscSale.status, 403);

  // CA RBAC:
  // Can read reports & audit-logs (200), blocked (403) from POS billing, product creation, staff management
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/reports/summary`, undefined, caAToken)).status, 200);
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/audit-logs`, undefined, caAToken)).status, 200);
  assert.equal(
    (
      await apiCall(
        'POST',
        `/api/shops/${shopAId}/sales`,
        {
          customerName: 'CA POS Attempt',
          customerPhone: '+91 9866600001',
          items: [{ productId: productABulkId, quantity: 1 }],
        },
        caAToken
      )
    ).status,
    403
  );

  // Karigar role cannot be created as a login account
  const karigarUserAttempt = await apiCall(
    'POST',
    `/api/shops/${shopAId}/staff`,
    {
      name: 'No Login Karigar',
      email: `karigar.${runTag}@example.com`,
      phone: '+91 9877700001',
      role: 'karigar',
      password: 'StrongPass!2026K',
    },
    ownerAToken
  );
  assert.equal(karigarUserAttempt.status, 400);
});

// -------------------------------------------------------------------
// SUITE 5: Concurrency, ACID Transactions, Idempotency, Partial Pay & Returns
// -------------------------------------------------------------------
test('Suite 5: Concurrency double-sale/double-booking locks, idempotency, balance payment & restock return', async () => {
  // Simultaneous double-booking on unique stockCount=1 product -> after first is 'reserved', second must fail;
  // Let's also verify simultaneous double-sale on unique item: one 201, one 409!
  const idemKey = `idem_${runTag}_1`;

  // Create a 1-stock item specifically for concurrent sale race test
  const raceProdRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: `A-RACE-${runTag}`,
      name: 'Concurrent Race Bangle',
      category: 'gold',
      purity: '22K',
      grossWeight: 12,
      stoneWeight: 0,
      makingChargeType: 'fixed',
      makingChargeValue: 4000,
      purchaseCost: 70000,
      stockCount: 1,
      showOnline: true,
      allowBooking: true,
    },
    ownerAToken
  );
  assert.equal(raceProdRes.status, 201);
  const raceProdId = raceProdRes.data.product.id;

  // Simultaneous double-sale race on raceProdId
  const [sale1, sale2] = await Promise.all([
    apiCall(
      'POST',
      `/api/shops/${shopAId}/sales`,
      {
        idempotencyKey: `${idemKey}_A`,
        customerName: 'Buyer One',
        customerPhone: '+91 9888800001',
        items: [{ productId: raceProdId, quantity: 1 }],
        payments: [{ method: 'upi', amount: 10000 }], // Partial payment
      },
      ownerAToken
    ),
    apiCall(
      'POST',
      `/api/shops/${shopAId}/sales`,
      {
        idempotencyKey: `${idemKey}_B`,
        customerName: 'Buyer Two',
        customerPhone: '+91 9888800002',
        items: [{ productId: raceProdId, quantity: 1 }],
        payments: [{ method: 'cash', amount: 10000 }],
      },
      ownerAToken
    ),
  ]);

  const statuses = [sale1.status, sale2.status].sort();
  assert.deepEqual(statuses, [201, 409]);

  const winner = sale1.status === 201 ? sale1 : sale2;
  const winnerIdemKey = sale1.status === 201 ? `${idemKey}_A` : `${idemKey}_B`;
  partialSaleId = winner.data.sale.id;

  // Idempotency replay with same key returns 200 & exact same invoice without double deduction
  const replay = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: winnerIdemKey,
      customerName: 'Buyer Replay',
      customerPhone: '+91 9888800001',
      items: [{ productId: raceProdId, quantity: 1 }],
    },
    ownerAToken
  );
  assert.equal(replay.status, 200);
  assert.equal(replay.data.idempotentReplay, true);
  assert.equal(replay.data.sale.id, partialSaleId);

  // Record remaining balance payment on partialSaleId
  const remainingDue = winner.data.sale.balanceDue;
  assert.ok(remainingDue > 0);
  const payRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales/${partialSaleId}/payments`,
    { method: 'card', amount: remainingDue, referenceNumber: 'POS-991' },
    salesAToken
  );
  assert.equal(payRes.status, 200);
  assert.equal(payRes.data.sale.balanceDue, 0);
  assert.equal(payRes.data.sale.paymentStatus, 'paid');

  // Return / Cancel sale -> atomically restores stockCount=1 & status='available'
  const retRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales/${partialSaleId}/return`,
    { returnType: 'return', reason: 'Customer upgraded design' },
    ownerAToken
  );
  assert.equal(retRes.status, 200);
  assert.equal(retRes.data.sale.saleStatus, 'returned');

  const prodsAfterReturn = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, ownerAToken);
  const restocked = prodsAfterReturn.data.products.find((p: any) => p.id === raceProdId);
  assert.equal(restocked.stockCount, 1);
  assert.equal(restocked.status, 'available');

  // Concurrent double-booking check on reserved item
  const book1 = await apiCall(
    'POST',
    `/api/public/store/${shopASlug}/book`,
    {
      productId: productAUniqueId,
      customerName: 'Booking Patron 1',
      customerPhone: '+91 9899900001',
      visitDate: '2026-12-20',
      visitTimeSlot: '11:00 AM',
    }
  );
  assert.equal(book1.status, 201);
  const bookingId = book1.data.booking.id;
  const bookingNumber = book1.data.booking.bookingNumber;
  const verificationPin = book1.data.verificationPin;

  // Owner marks booking as 'reserved' -> second public booking on stockCount=1 item must get 409!
  const markReserved = await apiCall(
    'PATCH',
    `/api/shops/${shopAId}/bookings/${bookingId}`,
    { status: 'reserved' },
    ownerAToken
  );
  assert.equal(markReserved.status, 200);

  const book2 = await apiCall(
    'POST',
    `/api/public/store/${shopASlug}/book`,
    {
      productId: productAUniqueId,
      customerName: 'Booking Patron 2',
      customerPhone: '+91 9899900002',
      visitDate: '2026-12-20',
      visitTimeSlot: '12:00 PM',
    }
  );
  assert.equal(book2.status, 409);

  // Suite 7 check inline on the booking we just created:
  // Unverified GET lookup rejected
  const unverifiedGet = await apiCall('GET', `/api/public/bookings/lookup?phone=9899900001`);
  assert.equal(unverifiedGet.status, 400);

  // Wrong PIN returns 404
  const wrongPin = await apiCall('POST', '/api/public/bookings/lookup', {
    shopSlug: shopASlug,
    bookingNumber,
    phone: '+91 9899900001',
    pin: '000000',
  });
  assert.equal(wrongPin.status, 404);

  // Exact verified match returns 200
  const goodLookup = await apiCall('POST', '/api/public/bookings/lookup', {
    shopSlug: shopASlug,
    bookingNumber,
    phone: '+91 9899900001',
    pin: verificationPin,
  });
  assert.equal(goodLookup.status, 200);
  assert.equal(goodLookup.data.bookings.length, 1);
  assert.equal(goodLookup.data.bookings[0].bookingNumber, bookingNumber);
});

// -------------------------------------------------------------------
// SUITE 6: Jewellery Domain Calculations & Tax Rules
// -------------------------------------------------------------------
test('Suite 6: Jewellery math (24K 0.999, diamond mounting, category GST override, old gold exchange)', () => {
  // 24K -> 0.999 fine weight
  assert.equal(computeFineWeight(10, '24K', 'gold'), 9.99);

  // Diamond mounting purity (e.g. 18K gold mounting uses gold18k rate)
  const rates = {
    gold24k: 8000,
    gold22k: 7328,
    gold18k: 6000,
    gold14k: 4680,
    silver999: 100,
    silver925: 93,
    platinum950: 3200,
  };
  const diamondCalc = calculateProductPrice(4, 'diamond', '18K', 'fixed', 5000, 0, 20000, rates);
  assert.equal(diamondCalc.metalRate, 6000);
  assert.equal(diamondCalc.metalValue, 24000);
  assert.equal(diamondCalc.taxableAmount, 49000);
  assert.equal(diamondCalc.gstPercent, 3);
  assert.equal(diamondCalc.gstAmount, 1470);
  assert.equal(diamondCalc.totalSellingPrice, 50470);

  // Configurable category GST override (5% on imitation)
  const imitationGst = resolveGstPercent({
    category: 'imitation',
    taxSettings: { isGstRegistered: true, defaultGstPercent: 3, categoryGstRules: { imitation: 5 } },
    isTaxInvoice: true,
  });
  assert.equal(imitationGst, 5);

  // Old gold exchange calculation
  const ex = calculateOldGoldExchange({
    grossWeight: 12,
    stoneDeductionWeight: 2,
    purityPercent: 91.6,
    meltingLossPercent: 1.5,
    gold24kRate: 8000,
  });
  assert.equal(ex.netWeight, 10);
  assert.equal(ex.fineMetalWeight, 9.16);
  assert.equal(ex.grossMetalValue, 73280);
  assert.equal(ex.meltDeductionValue, 1099);
  assert.equal(ex.calculatedValue, 72181);
});

// -------------------------------------------------------------------
// SUITE 7: Append-Only Audit Log Immutability
// -------------------------------------------------------------------
test('Suite 7: Immutable audit logs recorded for operations', async () => {
  const logsRes = await apiCall('GET', `/api/shops/${shopAId}/audit-logs`, undefined, ownerAToken);
  assert.equal(logsRes.status, 200);
  assert.ok(logsRes.data.logs.length > 0);
  assert.ok(logsRes.data.logs.some((l: any) => l.action === 'SALE_COMPLETED'));
  assert.ok(logsRes.data.logs.some((l: any) => l.action === 'SALE_RETURNED'));
  assert.ok(logsRes.data.logs.some((l: any) => l.action === 'SUPPORT_GRANT_CREATED'));
  assert.ok(logsRes.data.logs.some((l: any) => l.action === 'PLATFORM_ADMIN_SUPPORT_ACCESS'));
});

// -------------------------------------------------------------------
// SUITE 9 (Run pre-restore): SONAR AI Intelligence, Forecast Gating, RBAC, Alerts & Reports
// -------------------------------------------------------------------
test('Suite 9: SONAR AI Intelligence deterministic DB metrics, RBAC redaction, cross-tenant isolation, alerts & CSV reports', async () => {
  // 1. Cross-tenant isolation: Shop B owner MUST receive 403 on all Shop A AI endpoints
  for (const [m, u] of [
    ['GET', `/api/shops/${shopAId}/ai/intelligence`],
    ['GET', `/api/shops/${shopAId}/ai/reports?type=monthly`],
  ] as const) {
    const r = await apiCall(m, u, undefined, ownerBToken);
    assert.equal(r.status, 403);
  }
  assert.equal(
    (await apiCall('POST', `/api/shops/${shopAId}/ai/assistant`, { question: 'What is my stock value?' }, ownerBToken)).status,
    403
  );
  assert.equal(
    (await apiCall('POST', `/api/shops/${shopAId}/ai/alerts/low_stock_shortage/action`, { action: 'dismiss' }, ownerBToken)).status,
    403
  );

  // 2. Platform Admin without active grant MUST receive 403
  assert.equal(
    (await apiCall('GET', `/api/shops/${shopAId}/ai/intelligence`, undefined, testAdminToken)).status,
    403
  );

  // 3. Shop A Owner gets verified deterministic intelligence & honest insufficient-history forecast
  const intelRes = await apiCall('GET', `/api/shops/${shopAId}/ai/intelligence`, undefined, ownerAToken);
  assert.equal(intelRes.status, 200);
  const intel = intelRes.data.intelligence;
  assert.equal(intel.shop.id, shopAId);
  assert.ok(intel.overview.totalCatalogSkus >= 2);
  assert.ok(intel.inventoryIntelligence.metalBreakdown.length >= 1);
  assert.equal(intel.salesForecasting.forecastStatus, 'insufficient_history');
  assert.equal(intel.salesForecasting.projectedNext30DaysRevenue, null);
  assert.equal(intel.salesForecasting.confidenceLabel, 'Insufficient Historical Data');
  assert.equal(intel.customerIntelligence.restricted, false);

  // 4. Salesperson RBAC: cost/profit/revenue metrics redacted; reports & alert dismissal blocked (403)
  const salesIntelRes = await apiCall('GET', `/api/shops/${shopAId}/ai/intelligence`, undefined, salesAToken);
  assert.equal(salesIntelRes.status, 200);
  const sIntel = salesIntelRes.data.intelligence;
  assert.equal(sIntel.roleScope.canViewFinancials, false);
  assert.equal(sIntel.overview.catalogCostValuation, null);
  assert.equal(sIntel.overview.completedRevenueTotal, null);
  assert.equal(sIntel.overview.totalExpensesRecorded, null);
  assert.equal(sIntel.overview.supplierOutstandingPayables, null);

  assert.equal(
    (await apiCall('GET', `/api/shops/${shopAId}/ai/reports?type=monthly`, undefined, salesAToken)).status,
    403
  );
  assert.equal(
    (
      await apiCall(
        'POST',
        `/api/shops/${shopAId}/ai/alerts/low_stock_shortage/action`,
        { action: 'dismiss' },
        salesAToken
      )
    ).status,
    403
  );

  // 5. CA RBAC: customer intelligence restricted; customer report 403; monthly report & CSV 200
  const caIntelRes = await apiCall('GET', `/api/shops/${shopAId}/ai/intelligence`, undefined, caAToken);
  assert.equal(caIntelRes.status, 200);
  assert.equal(caIntelRes.data.intelligence.customerIntelligence.restricted, true);
  assert.equal(caIntelRes.data.intelligence.customerIntelligence.topPatrons.length, 0);
  assert.equal(
    (await apiCall('GET', `/api/shops/${shopAId}/ai/reports?type=customer`, undefined, caAToken)).status,
    403
  );

  const caReportRes = await apiCall('GET', `/api/shops/${shopAId}/ai/reports?type=monthly`, undefined, caAToken);
  assert.equal(caReportRes.status, 200);
  assert.ok(caReportRes.data.report.actualDatabaseFigures.length > 0);
  assert.ok(caReportRes.data.report.statisticalEstimates.length > 0);

  const csvRes = await fetch(`${baseUrl}/api/shops/${shopAId}/ai/reports?type=inventory&format=csv`, {
    headers: { Authorization: `Bearer ${caAToken}`, 'X-Requested-With': 'SONAR-SPA' },
  });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes('ACTUAL DATABASE FIGURES'));
  assert.ok(csvText.includes('STATISTICAL / AI ESTIMATES'));

  // 6. Alert dismissal persistence in PostgreSQL + restore
  if (intel.alerts.length > 0) {
    const targetAlertKey = intel.alerts[0].alertKey;
    const dismissRes = await apiCall(
      'POST',
      `/api/shops/${shopAId}/ai/alerts/${targetAlertKey}/action`,
      { action: 'dismiss', title: intel.alerts[0].title },
      ownerAToken
    );
    assert.equal(dismissRes.status, 200);
    assert.equal(dismissRes.data.status, 'dismissed');

    const afterDismissIntel = await apiCall('GET', `/api/shops/${shopAId}/ai/intelligence`, undefined, ownerAToken);
    const dismissedItem = afterDismissIntel.data.intelligence.alerts.find((a: any) => a.alertKey === targetAlertKey);
    assert.equal(dismissedItem.status, 'dismissed');
    assert.equal(dismissedItem.actionedByName, 'Aarav Owner');

    const restoreRes = await apiCall(
      'POST',
      `/api/shops/${shopAId}/ai/alerts/${targetAlertKey}/action`,
      { action: 'restore' },
      ownerAToken
    );
    assert.equal(restoreRes.status, 200);
    assert.equal(restoreRes.data.status, 'active');
  }

  // 7. Business Assistant live PostgreSQL Q&A
  const astRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/ai/assistant`,
    { question: 'What is my current inventory value?' },
    ownerAToken
  );
  assert.equal(astRes.status, 200);
  assert.ok(typeof astRes.data.answer === 'string' && astRes.data.answer.length > 10);
  assert.ok(Array.isArray(astRes.data.supportingData) && astRes.data.supportingData.length > 0);
  assert.ok(['gemini-4-hydrogen', 'deterministic_db_only'].includes(astRes.data.aiServiceUsed));
});

// -------------------------------------------------------------------
// SUITE 8: Automated Backup, SHA-256 Verification & Transactional Restore
// -------------------------------------------------------------------
test('Suite 8: Backup creation, SHA-256 verification, and restore creates pre_restore snapshot', async () => {
  const bkpRes = await apiCall('POST', '/api/admin/backups', {}, testAdminToken);
  assert.equal(bkpRes.status, 201);
  const backupId = bkpRes.data.backup.id;
  testBackupIds.push(backupId);

  const verifyRes = await apiCall('POST', `/api/admin/backups/${backupId}/verify`, {}, testAdminToken);
  assert.equal(verifyRes.status, 200);
  assert.equal(verifyRes.data.valid, true);

  // Create a disposable product AFTER backup
  const tempSku = `TMP-RESTORE-${runTag}`;
  const tempProd = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: tempSku,
      name: 'Disposable Post-Backup Item',
      category: 'gold',
      purity: '22K',
      grossWeight: 5,
      stockCount: 1,
    },
    ownerAToken
  );
  assert.equal(tempProd.status, 201);

  // Restore database from verified backup -> disposable item must disappear, preRestore backup created
  const restoreRes = await apiCall('POST', `/api/admin/backups/${backupId}/restore`, {}, testAdminToken);
  assert.equal(restoreRes.status, 200);
  assert.ok(restoreRes.data.preRestoreBackupId);
  testBackupIds.push(restoreRes.data.preRestoreBackupId);

  const afterRestoreProds = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, ownerAToken);
  assert.equal(afterRestoreProds.status, 200);
  assert.equal(
    afterRestoreProds.data.products.some((p: any) => p.sku === tempSku),
    false
  );
});

// -------------------------------------------------------------------
// SUITE 10: Platform Admin Registered Shops, Shop Details, User Management & Tenant Isolation
// -------------------------------------------------------------------
test('Suite 10: Platform Admin workspace (Registered Shops, Shop Details, User Management, Suspension & Stats)', async () => {
  // 1. Strict RBAC: Unauthenticated & non-admin shop roles MUST get 401/403
  assert.equal((await apiCall('GET', '/api/admin/shops')).status, 401);
  for (const token of [ownerAToken, salesAToken, caAToken]) {
    assert.equal((await apiCall('GET', '/api/admin/shops', undefined, token)).status, 403);
    assert.equal((await apiCall('GET', `/api/admin/shops/${shopAId}`, undefined, token)).status, 403);
    assert.equal((await apiCall('GET', '/api/admin/users', undefined, token)).status, 403);
    assert.equal((await apiCall('GET', '/api/admin/stats', undefined, token)).status, 403);
    assert.equal(
      (await apiCall('PATCH', `/api/admin/users/${salesAId}/status`, { status: 'inactive' }, token)).status,
      403
    );
    assert.equal(
      (await apiCall('PATCH', `/api/admin/users/${salesAId}/role`, { role: 'manager' }, token)).status,
      403
    );
  }

  // 2. Duplicate shop registration MUST fail cleanly without creating duplicate records
  const dupReg = await apiCall('POST', '/api/auth/register-shop', {
    shopName: 'Duplicate Shop Attempt',
    shopSlug: shopASlug,
    ownerName: 'Dup Owner',
    ownerEmail: `dup.${runTag}@example.com`,
    ownerPhone: '+91 9811109999',
    password: 'StrongPass!2026D',
    address: 'Lane 2',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400001',
  });
  assert.ok([400, 409].includes(dupReg.status));

  // 3. Registered Shops Directory: lists shop_tehare + newly registered shops + search/filter/pagination
  const listRes = await apiCall('GET', '/api/admin/shops?page=1&pageSize=10&sortBy=createdAt&sortDir=desc', undefined, testAdminToken);
  assert.equal(listRes.status, 200);
  assert.ok(listRes.data.totalCount >= 3);
  assert.ok(Array.isArray(listRes.data.shops));

  const allShopsFull = await apiCall('GET', '/api/admin/shops', undefined, testAdminToken);
  const tehareShop = allShopsFull.data.shops.find((s: any) => s.id === 'shop_tehare');
  const shopARec = allShopsFull.data.shops.find((s: any) => s.id === shopAId);
  assert.ok(tehareShop, 'Default New Tehare Jewellers must remain present');
  assert.equal(tehareShop.name, 'New Tehare Jewellers');
  assert.ok(shopARec);
  assert.equal(shopARec.ownerName, 'Aarav Owner');
  assert.equal(shopARec.ownerEmail, `owner.a.${runTag}@example.com`);
  assert.equal(shopARec.city, 'Mumbai');
  assert.equal(shopARec.state, 'Maharashtra');
  assert.ok(shopARec.staffCount >= 3);

  const searchRes = await apiCall(
    'GET',
    `/api/admin/shops?search=${encodeURIComponent(shopASlug)}&status=active`,
    undefined,
    testAdminToken
  );
  assert.equal(searchRes.status, 200);
  assert.equal(searchRes.data.shops.length, 1);
  assert.equal(searchRes.data.shops[0].id, shopAId);

  // 4. Shop Details: complete profile with ZERO secret/hash/MFA key exposure
  const detailsRes = await apiCall('GET', `/api/admin/shops/${shopAId}`, undefined, testAdminToken);
  assert.equal(detailsRes.status, 200);
  assert.equal(detailsRes.data.shop.id, shopAId);
  assert.equal(detailsRes.data.owner.email, `owner.a.${runTag}@example.com`);
  assert.ok(detailsRes.data.users.length >= 3);
  assert.ok(detailsRes.data.usageStats.productsCount >= 2);
  assert.ok(Array.isArray(detailsRes.data.registrationHistory));
  assert.ok(Array.isArray(detailsRes.data.recentActivity));

  const detailsJson = JSON.stringify(detailsRes.data);
  assert.equal(detailsJson.includes('passwordHash'), false);
  assert.equal(detailsJson.includes('mfaSecretEnc'), false);
  assert.equal(detailsJson.includes('"salt"'), false);

  // 5. Shop User Management: list sanitized users, deactivate/reactivate & safe role assignment
  const usersRes = await apiCall('GET', `/api/admin/users?shopId=${shopAId}`, undefined, testAdminToken);
  assert.equal(usersRes.status, 200);
  assert.ok(usersRes.data.users.length >= 3);
  const usersJson = JSON.stringify(usersRes.data);
  assert.equal(usersJson.includes('passwordHash'), false);
  assert.equal(usersJson.includes('mfaSecretEnc'), false);

  // Escalating staff to owner or platform_admin MUST fail with 403
  const escalateAttempt = await apiCall(
    'PATCH',
    `/api/admin/users/${salesAId}/role`,
    { role: 'owner' },
    testAdminToken
  );
  assert.equal(escalateAttempt.status, 403);

  // Safe role toggle salesperson -> manager -> salesperson
  const promoteRes = await apiCall(
    'PATCH',
    `/api/admin/users/${salesAId}/role`,
    { role: 'manager' },
    testAdminToken
  );
  assert.equal(promoteRes.status, 200);
  assert.equal(promoteRes.data.user.role, 'manager');
  await apiCall('PATCH', `/api/admin/users/${salesAId}/role`, { role: 'salesperson' }, testAdminToken);

  // Deactivate Sales A -> login rejected & token invalidated -> Reactivate Sales A -> login works again
  const deactRes = await apiCall(
    'PATCH',
    `/api/admin/users/${salesAId}/status`,
    { status: 'inactive' },
    testAdminToken
  );
  assert.equal(deactRes.status, 200);

  const blockedSalesLogin = await apiCall('POST', '/api/auth/login', {
    email: `sales.a.${runTag}@example.com`,
    password: 'SalesPass!2026A_New',
  });
  assert.equal(blockedSalesLogin.status, 403);

  const reactSalesRes = await apiCall(
    'PATCH',
    `/api/admin/users/${salesAId}/status`,
    { status: 'active' },
    testAdminToken
  );
  assert.equal(reactSalesRes.status, 200);

  const restoredSalesLogin = await apiCall('POST', '/api/auth/login', {
    email: `sales.a.${runTag}@example.com`,
    password: 'SalesPass!2026A_New',
  });
  assert.equal(restoredSalesLogin.status, 200);

  // 6. Shop Account Management: Pending activation & Suspension WITHOUT deleting shop data
  const preSuspendDetails = await apiCall('GET', `/api/admin/shops/${shopBId}`, undefined, testAdminToken);
  assert.equal(preSuspendDetails.status, 200);
  const preSuspendProductsCount = preSuspendDetails.data.usageStats.productsCount;

  // Move Shop B to pending -> storefront & login blocked (403)
  const pendRes = await apiCall(
    'PATCH',
    `/api/admin/shops/${shopBId}/status`,
    { status: 'pending', reason: 'Pending KYC verification' },
    testAdminToken
  );
  assert.equal(pendRes.status, 200);
  assert.equal((await apiCall('GET', `/api/public/store/${shopBSlug}`)).status, 403);
  assert.equal(
    (
      await apiCall('POST', '/api/auth/login', {
        email: `owner.b.${runTag}@example.com`,
        password: 'StrongPass!2026B',
      })
    ).status,
    403
  );

  // Activate Shop B -> storefront & login allowed
  const actRes = await apiCall(
    'PATCH',
    `/api/admin/shops/${shopBId}/status`,
    { status: 'active', reason: 'KYC approved' },
    testAdminToken
  );
  assert.equal(actRes.status, 200);
  assert.equal((await apiCall('GET', `/api/public/store/${shopBSlug}`)).status, 200);

  // Suspend Shop B -> storefront & login blocked, business data preserved!
  const suspRes = await apiCall(
    'PATCH',
    `/api/admin/shops/${shopBId}/status`,
    { status: 'suspended', reason: 'Billing review' },
    testAdminToken
  );
  assert.equal(suspRes.status, 200);
  assert.equal((await apiCall('GET', `/api/public/store/${shopBSlug}`)).status, 403);
  assert.equal(
    (
      await apiCall('POST', '/api/auth/login', {
        email: `owner.b.${runTag}@example.com`,
        password: 'StrongPass!2026B',
      })
    ).status,
    403
  );

  const postSuspendDetails = await apiCall('GET', `/api/admin/shops/${shopBId}`, undefined, testAdminToken);
  assert.equal(postSuspendDetails.status, 200);
  assert.equal(
    postSuspendDetails.data.usageStats.productsCount,
    preSuspendProductsCount,
    'Suspending shop must never delete inventory data'
  );

  // Reactivate Shop B -> access & storefront restored
  const reactShopRes = await apiCall(
    'PATCH',
    `/api/admin/shops/${shopBId}/status`,
    { status: 'active', reason: 'Billing cleared' },
    testAdminToken
  );
  assert.equal(reactShopRes.status, 200);
  assert.equal((await apiCall('GET', `/api/public/store/${shopBSlug}`)).status, 200);
  const reloginOwnerB = await apiCall('POST', '/api/auth/login', {
    email: `owner.b.${runTag}@example.com`,
    password: 'StrongPass!2026B',
  });
  assert.equal(reloginOwnerB.status, 200);

  // 7. Live Platform Statistics & Audit Log Verification
  const statsRes = await apiCall('GET', '/api/admin/stats', undefined, testAdminToken);
  assert.equal(statsRes.status, 200);
  assert.ok(statsRes.data.totalShops >= 3);
  assert.ok(statsRes.data.activeShops >= 2);
  assert.equal(typeof statsRes.data.pendingRegistrations, 'number');
  assert.equal(typeof statsRes.data.suspendedShops, 'number');
  assert.ok(statsRes.data.totalShopUsers >= 4);
  assert.ok(statsRes.data.newRegistrationsThisMonth >= 2);

  const auditRes = await apiCall('GET', '/api/admin/audit-logs', undefined, testAdminToken);
  assert.equal(auditRes.status, 200);
  const actions = new Set((auditRes.data.logs || []).map((l: any) => l.action));
  assert.ok(actions.has('SHOP_SUSPENDED'));
  assert.ok(actions.has('SHOP_ACTIVE'));
  assert.ok(actions.has('ADMIN_USER_STATUS_UPDATED'));
  assert.ok(actions.has('ADMIN_USER_ROLE_UPDATED'));

  // 8. Owner initialization & one-time setup token (strictly platform_admin, zero secret leakage)
  const nonAdminInit = await apiCall(
    'POST',
    `/api/admin/shops/${shopBId}/owner/initialize`,
    { issueResetToken: true },
    ownerAToken
  );
  assert.equal(nonAdminInit.status, 403);

  const adminInitRes = await apiCall(
    'POST',
    `/api/admin/shops/${shopBId}/owner/initialize`,
    { issueResetToken: true },
    testAdminToken
  );
  assert.equal(adminInitRes.status, 200);
  assert.ok(typeof adminInitRes.data.setupToken === 'string' && adminInitRes.data.setupToken.length >= 16);
  const initJson = JSON.stringify(adminInitRes.data);
  assert.equal(initJson.includes('passwordHash'), false);
  assert.equal(initJson.includes('hashAlgorithm'), false);

  // One-time setup token works via /api/auth/reset-password and cannot be reused
  const useInitToken = await apiCall('POST', '/api/auth/reset-password', {
    token: adminInitRes.data.setupToken,
    newPassword: 'StrongPass!2026B_Reset',
  });
  assert.equal(useInitToken.status, 200);

  const reuseInitToken = await apiCall('POST', '/api/auth/reset-password', {
    token: adminInitRes.data.setupToken,
    newPassword: 'StrongPass!2026B_Again',
  });
  assert.equal(reuseInitToken.status, 400);

  // Setup status includes safe booleans without leaking secrets
  const statusCheck = await apiCall('GET', '/api/auth/setup-status');
  assert.equal(statusCheck.status, 200);
  assert.equal(typeof statusCheck.data.platformAdminExists, 'boolean');
  assert.equal(typeof statusCheck.data.platformAdminClaimed, 'boolean');
  assert.equal(typeof statusCheck.data.bootstrapKeyRequired, 'boolean');
});

// -------------------------------------------------------------------
// SUITE 11: Production Jewellery Inventory Management System
// -------------------------------------------------------------------
test('Suite 11: Complete inventory CRUD, categories, SKU uniqueness, stock movements, barcode, archive, RBAC, tenant isolation & CSV safety', async () => {
  // Refresh Shop B owner token (Suite 10 reset Shop B owner password) & Sales A token (Suite 10 deactivated/reactivated Sales A)
  const freshOwnerB = await apiCall('POST', '/api/auth/login', {
    email: `owner.b.${runTag}@example.com`,
    password: 'StrongPass!2026B_Reset',
  });
  assert.equal(freshOwnerB.status, 200);
  const suite11OwnerBToken = freshOwnerB.data.token;
  refreshedOwnerBToken = suite11OwnerBToken;

  const freshSalesA = await apiCall('POST', '/api/auth/login', {
    email: `sales.a.${runTag}@example.com`,
    password: 'SalesPass!2026A_New',
  });
  assert.equal(freshSalesA.status, 200);
  const suite11SalesAToken = freshSalesA.data.token;
  refreshedSalesAToken = suite11SalesAToken;

  // 0. Create a karigar profile in Shop A for valid supplier/karigar cross-reference checks
  const karigarRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/karigars`,
    {
      name: 'Mahesh Artisan',
      phone: '+91 9876543210',
      specialization: ['Diamond Setting'],
    },
    ownerAToken
  );
  assert.equal(karigarRes.status, 201);
  const karigarAId = karigarRes.data.karigar.id;

  // 1. Category CRUD + subcategory edit/deactivate + delete protection when in use
  const catCode = `custom_${runTag}`.toLowerCase().slice(0, 24);
  const catCreate = await apiCall(
    'POST',
    `/api/shops/${shopAId}/categories`,
    {
      name: 'Temple Heritage Collection',
      slug: catCode,
      displayOrder: 20,
      isActive: true,
      gstPercent: 3,
      hsnCode: '7113',
      subcategories: [
        { id: `sub_1_${runTag}`, name: 'Nakshi Haram', isActive: true, showOnline: true },
        { id: `sub_2_${runTag}`, name: 'Antique Oddiyanam', isActive: false, showOnline: false },
      ],
    },
    ownerAToken
  );
  assert.equal(catCreate.status, 201);
  const createdCatId = catCreate.data.category.id;
  assert.equal(catCreate.data.category.subcategories.length, 2);

  // Unused category can be deleted cleanly
  const unusedCat = await apiCall(
    'POST',
    `/api/shops/${shopAId}/categories`,
    {
      name: 'Unused Temp Category',
      slug: `unused_${runTag}`.toLowerCase().slice(0, 24),
      displayOrder: 99,
      isActive: true,
      subcategories: [],
    },
    ownerAToken
  );
  assert.equal(unusedCat.status, 201);
  const delUnused = await apiCall('DELETE', `/api/shops/${shopAId}/categories/${unusedCat.data.category.id}`, undefined, ownerAToken);
  assert.equal(delUnused.status, 200);

  // 2. Create diamond product with full conditional fields, gallery images, stone details, formula-like name for CSV check
  const diamondSku = `DIA-INV-${runTag}`;
  const diamondBarcode = `BC${runTag.slice(-8)}`;
  const validDataImg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';
  const createDia = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: diamondSku,
      name: '=SUM(1,2) Solitaire Pendant',
      category: 'diamond',
      subcategory: 'Solitaire',
      metalType: 'Gold',
      purity: '18K',
      grossWeight: 6.5,
      stoneWeight: 0.8,
      stoneDetails: '0.80ct VVS1 EF round natural solitaire',
      makingChargeType: 'fixed',
      makingChargeValue: 8500,
      wastagePercent: 1.5,
      huid: 'HUID1234',
      barcode: diamondBarcode,
      purchaseCost: 58000,
      stockCount: 3,
      lowStockThreshold: 2,
      supplierId: supplierAId,
      karigarId: karigarAId,
      internalNotes: 'CONFIDENTIAL_MARGIN_NOTE',
      galleryImages: [validDataImg, 'javascript:alert(1)'],
      showOnline: true,
      allowBooking: true,
    },
    ownerAToken
  );
  assert.equal(createDia.status, 201);
  const diaId = createDia.data.product.id;
  assert.equal(createDia.data.product.stoneDetails, '0.80ct VVS1 EF round natural solitaire');
  assert.equal(createDia.data.product.lowStockThreshold, 2);
  // Dangerous javascript: image URL must be sanitized out
  assert.equal(createDia.data.product.galleryImages.length, 1);
  assert.equal(createDia.data.product.galleryImages[0], validDataImg);

  // Also create an 'other' category product
  const otherProd = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: `OTH-INV-${runTag}`,
      name: 'Silver Pooja Kalash',
      category: 'other',
      metalType: 'Silver',
      purity: '925',
      grossWeight: 120,
      stoneWeight: 0,
      makingChargeType: 'fixed',
      makingChargeValue: 1200,
      purchaseCost: 9500,
      stockCount: 1,
      lowStockThreshold: 2,
      showOnline: false,
    },
    ownerAToken
  );
  assert.equal(otherProd.status, 201);
  const otherId = otherProd.data.product.id;

  // Verify initial movement recorded atomically
  const initMovs = await apiCall('GET', `/api/shops/${shopAId}/inventory-movements?productId=${diaId}`, undefined, ownerAToken);
  assert.equal(initMovs.status, 200);
  assert.ok(initMovs.data.movements.some((m: any) => m.movementType === 'initial' && m.previousStock === 0 && m.newStock === 3));

  // Verify case-insensitive SKU uniqueness within same shop -> 409
  const dupSku = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: diamondSku.toLowerCase(),
      name: 'Duplicate SKU Attempt',
      category: 'gold',
      purity: '22K',
      grossWeight: 5,
      stockCount: 1,
    },
    ownerAToken
  );
  assert.equal(dupSku.status, 409);

  // Same SKU IS allowed in Shop B (strict multi-tenant isolation)
  const sameSkuShopB = await apiCall(
    'POST',
    `/api/shops/${shopBId}/products`,
    {
      sku: diamondSku,
      name: 'Shop B Allowed Same SKU',
      category: 'gold',
      purity: '22K',
      grossWeight: 5,
      stockCount: 1,
    },
    suite11OwnerBToken
  );
  assert.equal(sameSkuShopB.status, 201);

  // Cross-tenant supplierId reference rejected with 400
  const crossRefAttempt = await apiCall(
    'POST',
    `/api/shops/${shopBId}/products`,
    {
      sku: `XREF-${runTag}`,
      name: 'Cross Tenant Ref Attempt',
      category: 'gold',
      purity: '22K',
      grossWeight: 5,
      supplierId: supplierAId,
    },
    suite11OwnerBToken
  );
  assert.equal(crossRefAttempt.status, 400);

  // 3. Atomic stock_in, stock_out, adjustment, transfer + reject negative stock (400)
  const stockIn = await apiCall(
    'POST',
    `/api/shops/${shopAId}/inventory/adjust`,
    { productId: diaId, movementType: 'stock_in', quantity: 2, reason: 'Received supplier lot' },
    ownerAToken
  );
  assert.equal(stockIn.status, 200);
  assert.equal(stockIn.data.product.stockCount, 5);
  assert.equal(stockIn.data.movement.previousStock, 3);
  assert.equal(stockIn.data.movement.newStock, 5);
  assert.equal(stockIn.data.movement.quantity, 2);

  const stockOut = await apiCall(
    'POST',
    `/api/shops/${shopAId}/inventory/adjust`,
    { productId: diaId, movementType: 'stock_out', quantity: 1, reason: 'Exhibition dispatch' },
    ownerAToken
  );
  assert.equal(stockOut.status, 200);
  assert.equal(stockOut.data.product.stockCount, 4);

  const negStock = await apiCall(
    'POST',
    `/api/shops/${shopAId}/inventory/adjust`,
    { productId: diaId, movementType: 'stock_out', quantity: 99, reason: 'Too many out' },
    ownerAToken
  );
  assert.equal(negStock.status, 400);

  const adjRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/inventory/adjust`,
    { productId: diaId, movementType: 'adjustment', newStockCount: 3, reason: 'Cycle count correction' },
    ownerAToken
  );
  assert.equal(adjRes.status, 200);
  assert.equal(adjRes.data.product.stockCount, 3);
  assert.equal(adjRes.data.movement.quantity, -1);

  const transferRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/inventory/adjust`,
    { productId: diaId, movementType: 'transfer', toLocation: 'Vault A', reason: 'Night vault lockup' },
    ownerAToken
  );
  assert.equal(transferRes.status, 200);
  assert.equal(transferRes.data.product.location, 'Vault A');

  // Verify permanent movement history captured all 5 entries with actor name
  const allMovs = await apiCall('GET', `/api/shops/${shopAId}/inventory-movements?productId=${diaId}`, undefined, ownerAToken);
  assert.equal(allMovs.status, 200);
  assert.ok(allMovs.data.movements.length >= 5);
  assert.ok(allMovs.data.movements.every((m: any) => Boolean(m.performedBy)));

  // 4. Category in-use delete protection (409)
  const catWithProd = await apiCall(
    'POST',
    `/api/shops/${shopAId}/categories`,
    {
      name: 'Other Protected',
      slug: 'other',
      displayOrder: 9,
      isActive: true,
      subcategories: [],
    },
    ownerAToken
  );
  assert.equal(catWithProd.status, 201);
  const delProtected = await apiCall(
    'DELETE',
    `/api/shops/${shopAId}/categories/${catWithProd.data.category.id}`,
    undefined,
    ownerAToken
  );
  assert.equal(delProtected.status, 409);

  // 5. Barcode & SKU exact lookup
  const bcRes = await apiCall('GET', `/api/shops/${shopAId}/products/barcode/${diamondBarcode}`, undefined, ownerAToken);
  assert.equal(bcRes.status, 200);
  assert.equal(bcRes.data.product.id, diaId);

  const skuLookup = await apiCall('GET', `/api/shops/${shopAId}/products/barcode/${diamondSku.toLowerCase()}`, undefined, ownerAToken);
  assert.equal(skuLookup.status, 200);
  assert.equal(skuLookup.data.product.id, diaId);

  // 6. Duplicate product, Safe Delete vs Archive & Restore
  const dupRes = await apiCall('POST', `/api/shops/${shopAId}/products/${diaId}/duplicate`, { stockCount: 0 }, ownerAToken);
  assert.equal(dupRes.status, 201);
  const dupProdId = dupRes.data.product.id;
  assert.notEqual(dupRes.data.product.sku, diamondSku);
  assert.notEqual(dupRes.data.product.barcode, diamondBarcode);
  assert.equal(dupRes.data.product.showOnline, false);
  assert.equal(dupRes.data.product.huid, '');

  // Unreferenced duplicate can be deleted safely
  const delDup = await apiCall('DELETE', `/api/shops/${shopAId}/products/${dupProdId}`, undefined, ownerAToken);
  assert.equal(delDup.status, 200);

  // Create a booking on diamond item -> DELETE must return 409 with canArchive: true
  const diaBook = await apiCall('POST', `/api/public/store/${shopASlug}/book`, {
    productId: diaId,
    customerName: 'Archive Guard Patron',
    customerPhone: '+91 9812345678',
    visitDate: '2026-12-25',
  });
  assert.equal(diaBook.status, 201);

  const blockedDel = await apiCall('DELETE', `/api/shops/${shopAId}/products/${diaId}`, undefined, ownerAToken);
  assert.equal(blockedDel.status, 409);
  assert.equal(blockedDel.data.canArchive, true);

  // Archive -> stock adjustment blocked (409) -> Restore
  const archRes = await apiCall('POST', `/api/shops/${shopAId}/products/${otherId}/archive`, { reason: 'Seasonal pause' }, ownerAToken);
  assert.equal(archRes.status, 200);
  assert.equal(archRes.data.product.isArchived, true);

  const adjArch = await apiCall(
    'POST',
    `/api/shops/${shopAId}/inventory/adjust`,
    { productId: otherId, movementType: 'stock_in', quantity: 1, reason: 'Should fail' },
    ownerAToken
  );
  assert.equal(adjArch.status, 409);

  const restRes = await apiCall('POST', `/api/shops/${shopAId}/products/${otherId}/restore`, {}, ownerAToken);
  assert.equal(restRes.status, 200);
  assert.equal(restRes.data.product.isArchived, false);

  // 7. Public storefront projection: archived & showOnline:false excluded; galleryImages & stoneDetails exposed; ZERO private fields leaked
  await apiCall('POST', `/api/shops/${shopAId}/products/${otherId}/archive`, { reason: 'Hide archived test' }, ownerAToken);
  const pubRes = await apiCall('GET', `/api/public/store/${shopASlug}`);
  assert.equal(pubRes.status, 200);
  const pubDia = pubRes.data.products.find((p: any) => p.id === diaId);
  assert.ok(pubDia);
  assert.equal(pubDia.stoneDetails, '0.80ct VVS1 EF round natural solitaire');
  assert.equal(pubDia.galleryImages.length, 1);
  assert.equal(pubDia.purchaseCost, undefined);
  assert.equal(pubDia.supplierId, undefined);
  assert.equal(pubDia.karigarId, undefined);
  assert.equal(pubDia.internalNotes, undefined);
  assert.equal(pubDia.lowStockThreshold, undefined);
  assert.equal(pubRes.data.products.some((p: any) => p.id === otherId), false);
  const pubJson = JSON.stringify(pubRes.data);
  assert.equal(pubJson.includes('CONFIDENTIAL_MARGIN_NOTE'), false);

  // 8. Inventory summary valuation & RBAC redaction
  const ownerSummary = await apiCall('GET', `/api/shops/${shopAId}/inventory/summary`, undefined, ownerAToken);
  assert.equal(ownerSummary.status, 200);
  assert.ok(ownerSummary.data.totalActiveProducts >= 2);
  assert.ok(ownerSummary.data.actualPurchaseCost > 0);
  assert.ok(ownerSummary.data.estimatedInventoryValue > 0);
  assert.ok(Array.isArray(ownerSummary.data.recentlyAddedProducts));
  assert.ok(Array.isArray(ownerSummary.data.recentMovements));

  // Salesperson RBAC: redacted summary & products; blocked from mutations & CSV export
  const salesSummary = await apiCall('GET', `/api/shops/${shopAId}/inventory/summary`, undefined, suite11SalesAToken);
  assert.equal(salesSummary.status, 200);
  assert.equal(salesSummary.data.actualPurchaseCost, null);
  assert.equal(salesSummary.data.estimatedInventoryValue, null);

  const salesDiaLookup = await apiCall('GET', `/api/shops/${shopAId}/products/barcode/${diamondBarcode}`, undefined, suite11SalesAToken);
  assert.equal(salesDiaLookup.status, 200);
  assert.equal(salesDiaLookup.data.product.purchaseCost, undefined);
  assert.equal(salesDiaLookup.data.product.supplierId, undefined);
  assert.equal(salesDiaLookup.data.product.karigarId, undefined);
  assert.equal(salesDiaLookup.data.product.internalNotes, undefined);

  assert.equal(
    (await apiCall('POST', `/api/shops/${shopAId}/inventory/adjust`, { productId: diaId, movementType: 'stock_in', quantity: 1, reason: 'Nope' }, suite11SalesAToken)).status,
    403
  );
  assert.equal(
    (await apiCall('DELETE', `/api/shops/${shopAId}/products/${diaId}`, undefined, suite11SalesAToken)).status,
    403
  );

  // CA RBAC: can read summary & CSV export, blocked from mutating
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/inventory/summary`, undefined, caAToken)).status, 200);
  assert.equal(
    (await apiCall('POST', `/api/shops/${shopAId}/inventory/adjust`, { productId: diaId, movementType: 'stock_in', quantity: 1, reason: 'CA nope' }, caAToken)).status,
    403
  );

  // CSV export formula-injection neutralization (owner & ca allowed; salesperson & Shop B blocked 403)
  const salesCsv = await fetch(`${baseUrl}/api/shops/${shopAId}/inventory/export`, {
    headers: { Authorization: `Bearer ${suite11SalesAToken}`, 'X-Requested-With': 'SONAR-SPA' },
  });
  assert.equal(salesCsv.status, 403);

  const ownerCsv = await fetch(`${baseUrl}/api/shops/${shopAId}/inventory/export`, {
    headers: { Authorization: `Bearer ${ownerAToken}`, 'X-Requested-With': 'SONAR-SPA' },
  });
  assert.equal(ownerCsv.status, 200);
  const csvBody = await ownerCsv.text();
  assert.ok(csvBody.includes(`"'=SUM(1,2) Solitaire Pendant"`), 'Formula injection must be neutralized with leading apostrophe');

  // 9. Strict cross-tenant isolation on new inventory endpoints
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/inventory/summary`, undefined, suite11OwnerBToken)).status, 403);
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/products/barcode/${diamondBarcode}`, undefined, suite11OwnerBToken)).status, 403);
  assert.equal(
    (await apiCall('POST', `/api/shops/${shopAId}/inventory/adjust`, { productId: diaId, movementType: 'stock_in', quantity: 1, reason: 'Cross tenant' }, suite11OwnerBToken)).status,
    403
  );
  const crossCsv = await fetch(`${baseUrl}/api/shops/${shopAId}/inventory/export`, {
    headers: { Authorization: `Bearer ${suite11OwnerBToken}`, 'X-Requested-With': 'SONAR-SPA' },
  });
  assert.equal(crossCsv.status, 403);

  assert.ok(createdCatId);
});

test('Suite 12: POS Billing — GST/IGST, formulas, drafts, split payments, store credit, partial returns, approval workflow, RBAC, tenant isolation & real PDF binary', async () => {
  // Reuse refreshed Owner B & Sales A tokens from Suite 11 (avoid redundant logins hitting rate limiter)
  const s12OwnerBToken = refreshedOwnerBToken;
  const s12SalesAToken = refreshedSalesAToken;
  assert.ok(s12OwnerBToken && s12SalesAToken, 'Expected refreshed tokens from Suite 11');

  // 1. Configure invoicePrefix, invoiceTerms & category billingFormulas
  const settingsSave = await apiCall(
    'POST',
    `/api/shops/${shopAId}/settings`,
    {
      taxSettings: {
        isGstRegistered: true,
        defaultGstPercent: 3,
        pricingType: 'tax_exclusive',
        allowNonGstSales: true,
        invoicePrefix: 'NTJ',
        invoiceTerms: 'BIS hallmark warranty as per invoice.',
        billingFormulas: {
          gold: { makingChargeType: 'per_gram', makingChargeValue: 400, wastagePercent: 2, hsnCode: '7113' },
        },
      },
    },
    ownerAToken
  );
  assert.equal(settingsSave.status, 200);

  // CA cannot update tax settings (403)
  const caTaxFail = await apiCall('POST', `/api/shops/${shopAId}/settings`, { taxSettings: { invoicePrefix: 'BAD' } }, caAToken);
  assert.equal(caTaxFail.status, 403);

  // 2. Create two products: one relying on billingFormulas fallback (0 making/wastage), one archived
  const prodGold = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: `POS-G-${runTag}`,
      name: '22K Lakshmi Chain',
      category: 'gold',
      metalType: 'Gold',
      purity: '22K',
      grossWeight: 10,
      stoneWeight: 0,
      stoneCharges: 1500,
      makingChargeType: 'per_gram',
      makingChargeValue: 0, // triggers billingFormulas fallback (400/g)
      wastagePercent: 0, // triggers billingFormulas fallback (2%)
      stockCount: 5,
      huid: 'POSHUID1',
    },
    ownerAToken
  );
  assert.equal(prodGold.status, 201);
  const goldId = prodGold.data.product.id;

  const prodArch = await apiCall(
    'POST',
    `/api/shops/${shopAId}/products`,
    {
      sku: `POS-ARC-${runTag}`,
      name: 'Archived Ring',
      category: 'gold',
      purity: '22K',
      grossWeight: 4,
      stockCount: 2,
    },
    ownerAToken
  );
  assert.equal(prodArch.status, 201);
  const archId = prodArch.data.product.id;
  await apiCall('POST', `/api/shops/${shopAId}/products/${archId}/archive`, { reason: 'Do not sell' }, ownerAToken);

  // Create customer with GSTIN & initial store credit = 0
  const custRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/customers`,
    {
      name: 'Ananya Kulkarni',
      phone: `9820${runTag.slice(-6)}`,
      panNumber: 'ABCDE1234F',
      gstin: '27ABCDE1234F1Z5',
      city: 'Pune',
    },
    ownerAToken
  );
  assert.equal(custRes.status, 201);
  const custId = custRes.data.customer.id;
  assert.equal(custRes.data.customer.gstin, '27ABCDE1234F1Z5');

  // 3. Draft bill lifecycle — MUST NOT deduct stock!
  const draftCreate = await apiCall(
    'POST',
    `/api/shops/${shopAId}/draft-bills`,
    {
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerGstin: '27ABCDE1234F1Z5',
      billingMode: 'gst_invoice',
      isInterState: true,
      placeOfSupply: 'Gujarat',
      items: [{ productId: goldId, quantity: 2 }],
      discountAmount: 500,
      otherCharges: 250,
      otherChargesLabel: 'BIS Assay Cert',
      notes: 'Customer returning tomorrow',
    },
    s12SalesAToken
  );
  assert.equal(draftCreate.status, 201);
  const draftId = draftCreate.data.draft.id;
  assert.ok(draftCreate.data.draft.draftNumber.startsWith('DRF-'));

  // Stock MUST still be 5 after creating draft
  const afterDraftProd = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, ownerAToken);
  assert.equal(afterDraftProd.data.products.find((p: any) => p.id === goldId).stockCount, 5);

  // Cross-tenant & CA access to drafts blocked (403)
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/draft-bills`, undefined, s12OwnerBToken)).status, 403);
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/draft-bills`, undefined, caAToken)).status, 403);

  // 4. Attempting to sell archived item returns 409; overselling returns 409 & rolls back
  const custPhoneS12 = `9820${runTag.slice(-6)}`;
  const sellArch = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: `arch_fail_${runTag}`,
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerPhone: custPhoneS12,
      items: [{ productId: archId, quantity: 1 }],
      payments: [{ method: 'cash', amount: 1000 }],
    },
    ownerAToken
  );
  assert.equal(sellArch.status, 409);

  const oversell = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: `oversell_${runTag}`,
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerPhone: custPhoneS12,
      items: [{ productId: goldId, quantity: 99 }],
      payments: [{ method: 'cash', amount: 1000 }],
    },
    ownerAToken
  );
  assert.equal(oversell.status, 409);

  // 5. Finalize Inter-State (IGST) sale from draft with split payment + custom prefix + otherCharges + formula fallback
  const idemKey = `s12_igst_${runTag}`;
  const saleRes = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: idemKey,
      draftId,
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerPhone: `9820${runTag.slice(-6)}`,
      customerPan: 'ABCDE1234F',
      customerGstin: '27ABCDE1234F1Z5',
      placeOfSupply: 'Gujarat',
      isInterState: true,
      isTaxApplicable: true,
      items: [{ productId: goldId, quantity: 2 }],
      discountAmount: 500,
      otherCharges: 250,
      otherChargesLabel: 'BIS Assay Cert',
      payments: [
        { method: 'upi', amount: 25000, referenceNumber: 'UTR-UPI-001' },
        { method: 'card', amount: 15000, referenceNumber: 'AUTH-9988' },
      ],
    },
    s12SalesAToken
  );
  assert.equal(saleRes.status, 201);
  const sale = saleRes.data.sale;
  assert.ok(sale.invoiceNumber.startsWith('NTJ-'), `Expected NTJ- prefix, got ${sale.invoiceNumber}`);
  assert.equal(sale.isInterState, true);
  assert.equal(sale.cgstTotal, 0);
  assert.equal(sale.sgstTotal, 0);
  assert.ok(sale.igstTotal > 0, 'IGST must be populated for inter-state GST invoice');
  assert.equal(sale.gstTotal, sale.igstTotal);
  assert.ok(sale.wastageTotal > 0, 'Category billingFormulas wastage % fallback should apply');
  assert.ok(sale.makingChargesTotal > 0, 'Category billingFormulas making charge fallback should apply');
  assert.equal(sale.stoneChargesTotal, 3000, 'Stone charges 1500 x 2');
  assert.equal(sale.otherCharges, 250);
  assert.equal(sale.amountPaid, 40000);
  assert.equal(sale.paymentStatus, 'partial');
  assert.equal(sale.customerGstin, '27ABCDE1234F1Z5');

  // Idempotency replay returns same invoice without deducting stock again
  const replay = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: idemKey,
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerPhone: custPhoneS12,
      items: [{ productId: goldId, quantity: 2 }],
    },
    s12SalesAToken
  );
  assert.equal(replay.status, 200);
  assert.equal(replay.data.idempotentReplay, true);
  assert.equal(replay.data.sale.invoiceNumber, sale.invoiceNumber);

  // Stock deducted ONCE (5 - 2 = 3) & inventory_movements.referenceId === invoiceNumber
  const afterSaleProd = await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, ownerAToken);
  assert.equal(afterSaleProd.data.products.find((p: any) => p.id === goldId).stockCount, 3);
  const saleMovs = await apiCall('GET', `/api/shops/${shopAId}/inventory-movements?productId=${goldId}`, undefined, ownerAToken);
  assert.ok(saleMovs.data.movements.some((m: any) => m.movementType === 'sale' && m.referenceId === sale.invoiceNumber && m.quantity === -2));

  // Linked draft must now be finalized (excluded from active drafts list or marked finalized)
  const draftsAfter = await apiCall('GET', `/api/shops/${shopAId}/draft-bills`, undefined, ownerAToken);
  const linkedDraft = draftsAfter.data.drafts.find((d: any) => d.id === draftId);
  assert.ok(!linkedDraft || linkedDraft.status === 'finalized');

  // Overpayment (> balanceDue / grandTotal) rejected with 400
  const overpay = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: `overpay_${runTag}`,
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerPhone: custPhoneS12,
      items: [{ productId: goldId, quantity: 1 }],
      payments: [{ method: 'cash', amount: 9999999 }],
    },
    ownerAToken
  );
  assert.equal(overpay.status, 400);

  // 6. Salesperson submits partial return REQUEST (qty 1, refundMethod = store_credit) -> pending, NO restock/refund yet!
  const retReq = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales/${sale.id}/return-request`,
    {
      returnType: 'return',
      reason: 'Customer exchanging 1 chain for store credit',
      refundMethod: 'store_credit',
      restockApproved: true,
      returnedItems: [{ productId: goldId, quantity: 1 }],
    },
    s12SalesAToken
  );
  assert.equal(retReq.status, 201);
  const pendingRet = retReq.data.saleReturn;
  assert.equal(pendingRet.status, 'pending');
  assert.equal(pendingRet.creditNoteNumber, '');

  // Stock still 3 before approval!
  assert.equal(
    (await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, ownerAToken)).data.products.find((p: any) => p.id === goldId).stockCount,
    3
  );

  // Salesperson & CA cannot approve returns (403)
  assert.equal((await apiCall('POST', `/api/shops/${shopAId}/returns/${pendingRet.id}/approve`, {}, s12SalesAToken)).status, 403);
  assert.equal((await apiCall('POST', `/api/shops/${shopAId}/returns/${pendingRet.id}/approve`, {}, caAToken)).status, 403);

  // Owner approves return -> restocks 1 (3 -> 4), issues credit note, credits customer storeCreditBalance, sets sale partially_returned
  const approved = await apiCall(
    'POST',
    `/api/shops/${shopAId}/returns/${pendingRet.id}/approve`,
    { restockApproved: true, refundMethod: 'store_credit' },
    ownerAToken
  );
  assert.equal(approved.status, 200);
  assert.equal(approved.data.saleReturn.status, 'approved');
  assert.ok(approved.data.saleReturn.creditNoteNumber.startsWith('CN-'));
  assert.equal(approved.data.sale.saleStatus, 'partially_returned');
  assert.ok(approved.data.saleReturn.igstReversed > 0, 'IGST must be reversed for inter-state return');

  // Stock restocked 3 -> 4
  assert.equal(
    (await apiCall('GET', `/api/shops/${shopAId}/products`, undefined, ownerAToken)).data.products.find((p: any) => p.id === goldId).stockCount,
    4
  );

  // Customer store credit balance credited accurately
  const custAfterRet = (await apiCall('GET', `/api/shops/${shopAId}/customers`, undefined, ownerAToken)).data.customers.find(
    (c: any) => c.id === custId
  );
  const creditedAmt = Number(custAfterRet.storeCreditBalance || 0);
  assert.ok(creditedAmt > 0 && creditedAmt === approved.data.saleReturn.refundAmount);

  // 7. Redeem store credit on a new Intra-State (CGST+SGST) sale — insufficient credit rejected (400), valid credit deducted!
  const badCredit = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: `badcred_${runTag}`,
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerPhone: custPhoneS12,
      items: [{ productId: goldId, quantity: 1 }],
      payments: [{ method: 'credit', amount: creditedAmt + 5000 }],
    },
    ownerAToken
  );
  assert.equal(badCredit.status, 400);

  const redeemAmount = Math.min(5000, creditedAmt);
  const intraSale = await apiCall(
    'POST',
    `/api/shops/${shopAId}/sales`,
    {
      idempotencyKey: `s12_intra_${runTag}`,
      customerId: custId,
      customerName: 'Ananya Kulkarni',
      customerPhone: custPhoneS12,
      isInterState: false,
      isTaxApplicable: true,
      items: [{ productId: goldId, quantity: 1 }],
      payments: [{ method: 'credit', amount: redeemAmount }],
    },
    ownerAToken
  );
  assert.equal(intraSale.status, 201);
  assert.equal(intraSale.data.sale.igstTotal, 0);
  assert.ok(intraSale.data.sale.cgstTotal > 0 && intraSale.data.sale.sgstTotal > 0);

  const custAfterRedeem = (await apiCall('GET', `/api/shops/${shopAId}/customers`, undefined, ownerAToken)).data.customers.find(
    (c: any) => c.id === custId
  );
  assert.equal(Number(custAfterRedeem.storeCreditBalance), creditedAmt - redeemAmount);

  // 8. CA read-only access to invoices, sale detail, returns & reports; blocked on mutations
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/sales`, undefined, caAToken)).status, 200);
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/sales/${sale.id}`, undefined, caAToken)).status, 200);
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/returns`, undefined, caAToken)).status, 200);
  const repRes = await apiCall('GET', `/api/shops/${shopAId}/reports/summary`, undefined, caAToken);
  assert.equal(repRes.status, 200);
  assert.ok(Array.isArray(repRes.data.dailySales));
  assert.ok(Array.isArray(repRes.data.monthlySales));
  assert.ok(Array.isArray(repRes.data.categorySales));
  assert.ok(Array.isArray(repRes.data.paymentMethodSales));
  assert.ok(Array.isArray(repRes.data.outstandingBalances));
  assert.ok(repRes.data.returnsSummary.approvedCount >= 1);
  assert.ok(repRes.data.totalGstReversed > 0);
  assert.ok(repRes.data.igstCollected >= 0);

  // Cross-tenant isolation on sale detail, returns, reports
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/sales/${sale.id}`, undefined, s12OwnerBToken)).status, 403);
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/returns`, undefined, s12OwnerBToken)).status, 403);
  assert.equal((await apiCall('GET', `/api/shops/${shopAId}/reports/summary`, undefined, s12OwnerBToken)).status, 403);

  // 9. Verify real binary PDF generation (%PDF- magic bytes) for A4, 80mm thermal, and Credit Note
  const shopInfo = { name: 'Test Jewellers', gstin: '27AAAAA0000A1Z5', state: 'Maharashtra', phone: '9999999999' };
  const a4Bytes = buildInvoicePdfBuffer(sale, shopInfo, { mode: 'a4', invoiceTerms: 'Test terms' });
  const thermalBytes = buildInvoicePdfBuffer(intraSale.data.sale, shopInfo, { mode: 'thermal' });
  const cnBytes = buildCreditNotePdfBuffer(approved.data.saleReturn, sale, shopInfo);

  assert.ok(a4Bytes.byteLength > 1000);
  assert.equal(new TextDecoder().decode(a4Bytes.slice(0, 5)), '%PDF-');
  assert.ok(thermalBytes.byteLength > 1000);
  assert.equal(new TextDecoder().decode(thermalBytes.slice(0, 5)), '%PDF-');
  assert.ok(cnBytes.byteLength > 1000);
  assert.equal(new TextDecoder().decode(cnBytes.slice(0, 5)), '%PDF-');
});



