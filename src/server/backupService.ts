import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { desc, eq, lt, notInArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  shops,
  branches,
  users,
  sessions,
  shopSupportGrants,
  categories,
  metalRates,
  metalRateHistory,
  taxSettings,
  storeSettings,
  products,
  inventoryMovements,
  customers,
  suppliers,
  purchases,
  bookings,
  draftBills,
  sales,
  saleReturns,
  oldGoldExchanges,
  karigarProfiles,
  karigarJobs,
  repairs,
  expenses,
  appointments,
  digitalPassports,
  auditLogs,
  databaseBackups,
  aiAlertStates,
} from '../db/schema.ts';
import { recordAuditLog } from './auditService.ts';

const BACKUPS_DIR = path.resolve(process.cwd(), 'data', 'backups');
const RETENTION_DAYS = 30;
const MAX_BACKUPS_TO_RETAIN = 30;
const MIN_BACKUPS_TO_KEEP = 3;

function ensureBackupsDir() {
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
}

function resolveBackupFilePath(fileName: string): string {
  const sanitized = path.basename(fileName);
  const fullPath = path.resolve(BACKUPS_DIR, sanitized);
  if (!fullPath.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Invalid backup path.');
  }
  return fullPath;
}

export interface BackupSnapshotPayload {
  schemaVersion: string;
  createdAt: string;
  triggerType: string;
  data: {
    shops: any[];
    branches: any[];
    users: any[];
    shopSupportGrants?: any[];
    categories: any[];
    metalRates: any[];
    metalRateHistory: any[];
    taxSettings: any[];
    storeSettings: any[];
    products: any[];
    inventoryMovements: any[];
    customers: any[];
    suppliers: any[];
    purchases: any[];
    bookings: any[];
    draftBills?: any[];
    sales: any[];
    saleReturns: any[];
    oldGoldExchanges: any[];
    karigarProfiles: any[];
    karigarJobs: any[];
    repairs: any[];
    expenses: any[];
    appointments: any[];
    digitalPassports: any[];
    auditLogs: any[];
    aiAlertStates?: any[];
  };
}

export async function createDatabaseBackup(params: {
  triggerType?: 'manual' | 'scheduled' | 'pre_restore';
  createdByUserId?: string;
}) {
  ensureBackupsDir();
  const triggerType = params.triggerType || 'manual';
  const createdByUserId = params.createdByUserId || 'system';
  const now = new Date();
  const id = `bkp_${now.toISOString().replace(/[:.]/g, '-')}_${crypto.randomBytes(3).toString('hex')}`;
  const fileName = `${id}.json`;
  const filePath = resolveBackupFilePath(fileName);

  const snapshotData = await db.transaction(async (tx) => {
    return {
      shops: await tx.select().from(shops),
      branches: await tx.select().from(branches),
      users: await tx.select().from(users),
      shopSupportGrants: await tx.select().from(shopSupportGrants),
      categories: await tx.select().from(categories),
      metalRates: await tx.select().from(metalRates),
      metalRateHistory: await tx.select().from(metalRateHistory),
      taxSettings: await tx.select().from(taxSettings),
      storeSettings: await tx.select().from(storeSettings),
      products: await tx.select().from(products),
      inventoryMovements: await tx.select().from(inventoryMovements),
      customers: await tx.select().from(customers),
      suppliers: await tx.select().from(suppliers),
      purchases: await tx.select().from(purchases),
      bookings: await tx.select().from(bookings),
      draftBills: await tx.select().from(draftBills),
      sales: await tx.select().from(sales),
      saleReturns: await tx.select().from(saleReturns),
      oldGoldExchanges: await tx.select().from(oldGoldExchanges),
      karigarProfiles: await tx.select().from(karigarProfiles),
      karigarJobs: await tx.select().from(karigarJobs),
      repairs: await tx.select().from(repairs),
      expenses: await tx.select().from(expenses),
      appointments: await tx.select().from(appointments),
      digitalPassports: await tx.select().from(digitalPassports),
      auditLogs: await tx.select().from(auditLogs),
      aiAlertStates: await tx.select().from(aiAlertStates),
    };
  });

  const payload: BackupSnapshotPayload = {
    schemaVersion: '1.0.0',
    createdAt: now.toISOString(),
    triggerType,
    data: snapshotData,
  };

  const jsonBuffer = Buffer.from(JSON.stringify(payload), 'utf-8');
  const sha256Checksum = crypto.createHash('sha256').update(jsonBuffer).digest('hex');

  fs.writeFileSync(filePath, jsonBuffer);

  const recordCounts = {
    shops: snapshotData.shops.length,
    users: snapshotData.users.length,
    products: snapshotData.products.length,
    customers: snapshotData.customers.length,
    sales: snapshotData.sales.length,
    bookings: snapshotData.bookings.length,
    auditLogs: snapshotData.auditLogs.length,
  };

  const expiresAt = new Date(now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);

  const [inserted] = await db
    .insert(databaseBackups)
    .values({
      id,
      triggerType,
      createdByUserId,
      schemaVersion: '1.0.0',
      sha256Checksum,
      fileName,
      byteSize: jsonBuffer.length,
      recordCounts,
      verifiedAt: now,
      verificationStatus: 'verified',
      expiresAt,
      createdAt: now,
    })
    .returning();

  await pruneOldBackups();

  await recordAuditLog({
    shopId: 'platform',
    userId: createdByUserId,
    userName: createdByUserId === 'system' ? 'Scheduled Backup Daemon' : 'Platform Admin',
    userRole: createdByUserId === 'system' ? 'system' : 'platform_admin',
    action: 'DATABASE_BACKUP_CREATED',
    entityType: 'DatabaseBackup',
    entityId: id,
    details: `Created ${triggerType} PostgreSQL snapshot (${jsonBuffer.length} bytes, SHA-256: ${sha256Checksum.slice(0, 12)}...)`,
  });

  return inserted;
}

export async function verifyBackupIntegrity(backupId: string): Promise<{
  valid: boolean;
  reason?: string;
  backup: any;
  computedChecksum?: string;
}> {
  const rows = await db.select().from(databaseBackups);
  const backup = rows.find((b) => b.id === backupId);
  if (!backup) {
    throw new Error('Backup record not found.');
  }

  const filePath = resolveBackupFilePath(backup.fileName);
  if (!fs.existsSync(filePath)) {
    await db
      .update(databaseBackups)
      .set({ verificationStatus: 'missing', verifiedAt: new Date() })
      .where(eq(databaseBackups.id, backupId));
    return { valid: false, reason: 'Snapshot file missing on disk.', backup };
  }

  const fileBuffer = fs.readFileSync(filePath);
  const computed = crypto.createHash('sha256').update(fileBuffer).digest('hex');

  const expectedBuf = Buffer.from(backup.sha256Checksum, 'hex');
  const computedBuf = Buffer.from(computed, 'hex');
  const matches = expectedBuf.length === computedBuf.length && crypto.timingSafeEqual(expectedBuf, computedBuf);

  if (!matches) {
    await db
      .update(databaseBackups)
      .set({ verificationStatus: 'corrupted', verifiedAt: new Date() })
      .where(eq(databaseBackups.id, backupId));
    return { valid: false, reason: 'SHA-256 checksum mismatch detected.', backup, computedChecksum: computed };
  }

  const parsed = JSON.parse(fileBuffer.toString('utf-8')) as BackupSnapshotPayload;
  if (!parsed?.data || !Array.isArray(parsed.data.shops)) {
    return { valid: false, reason: 'Snapshot JSON structure invalid.', backup, computedChecksum: computed };
  }

  const [updated] = await db
    .update(databaseBackups)
    .set({ verificationStatus: 'verified', verifiedAt: new Date() })
    .where(eq(databaseBackups.id, backupId))
    .returning();

  return { valid: true, backup: updated || backup, computedChecksum: computed };
}

function reviveDates(rows: any[], dateKeys: string[]) {
  return rows.map((row) => {
    const copy = { ...row };
    for (const k of dateKeys) {
      if (copy[k] && typeof copy[k] === 'string') {
        copy[k] = new Date(copy[k]);
      }
    }
    return copy;
  });
}

export async function restoreDatabaseFromBackup(backupId: string, actorUserId: string) {
  const verification = await verifyBackupIntegrity(backupId);
  if (!verification.valid) {
    throw new Error(`Backup verification failed: ${verification.reason || 'Corrupted backup'}`);
  }

  // Create pre-restore safety snapshot before mutating DB
  const preRestore = await createDatabaseBackup({
    triggerType: 'pre_restore',
    createdByUserId: actorUserId,
  });

  const filePath = resolveBackupFilePath(verification.backup.fileName);
  const snapshot = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as BackupSnapshotPayload;
  const d = snapshot.data;

  await db.transaction(async (tx) => {
    // Preserve active non-revoked sessions whose user & tokenVersion match the restored snapshot
    const now = new Date();
    const currentSessions = await tx.select().from(sessions);
    const restoredUsersById = new Map(d.users.map((u: any) => [u.id, u]));
    const survivingSessions = currentSessions.filter((s) => {
      if (s.revokedAt || new Date(s.expiresAt) <= now) return false;
      const restoredUser = restoredUsersById.get(s.userId);
      return Boolean(
        restoredUser &&
          restoredUser.tokenVersion === s.tokenVersion &&
          restoredUser.status === 'active'
      );
    });

    // Clear dependent tables in child-to-parent order
    await tx.delete(saleReturns);
    await tx.delete(draftBills);
    await tx.delete(inventoryMovements);
    await tx.delete(bookings);
    await tx.delete(sales);
    await tx.delete(purchases);
    await tx.delete(oldGoldExchanges);
    await tx.delete(karigarJobs);
    await tx.delete(karigarProfiles);
    await tx.delete(repairs);
    await tx.delete(expenses);
    await tx.delete(appointments);
    await tx.delete(digitalPassports);
    await tx.delete(products);
    await tx.delete(customers);
    await tx.delete(suppliers);
    await tx.delete(categories);
    await tx.delete(metalRateHistory);
    await tx.delete(metalRates);
    await tx.delete(taxSettings);
    await tx.delete(storeSettings);
    await tx.delete(shopSupportGrants);
    await tx.delete(aiAlertStates);
    await tx.delete(branches);
    await tx.delete(auditLogs);
    await tx.delete(users);
    await tx.delete(shops);

    // Restore parent-to-child
    if (d.shops.length) await tx.insert(shops).values(reviveDates(d.shops, ['createdAt', 'updatedAt']));
    if (d.users.length) await tx.insert(users).values(reviveDates(d.users, ['lockedUntil', 'lastLoginAt', 'createdAt', 'updatedAt']));
    if (survivingSessions.length) await tx.insert(sessions).values(survivingSessions);
    if (d.branches.length) await tx.insert(branches).values(reviveDates(d.branches, ['createdAt']));
    if (d.shopSupportGrants?.length) {
      await tx.insert(shopSupportGrants).values(reviveDates(d.shopSupportGrants, ['expiresAt', 'revokedAt', 'createdAt']));
    }
    if (d.categories.length) await tx.insert(categories).values(reviveDates(d.categories, ['createdAt']));
    if (d.metalRates.length) await tx.insert(metalRates).values(reviveDates(d.metalRates, ['updatedAt']));
    if (d.metalRateHistory.length) await tx.insert(metalRateHistory).values(reviveDates(d.metalRateHistory, ['recordedAt']));
    if (d.taxSettings.length) await tx.insert(taxSettings).values(reviveDates(d.taxSettings, ['updatedAt']));
    if (d.storeSettings.length) await tx.insert(storeSettings).values(reviveDates(d.storeSettings, ['updatedAt']));
    if (d.suppliers.length) await tx.insert(suppliers).values(reviveDates(d.suppliers, ['createdAt']));
    if (d.customers.length) await tx.insert(customers).values(reviveDates(d.customers, ['lastPurchaseDate', 'createdAt']));
    if (d.products.length) await tx.insert(products).values(reviveDates(d.products, ['createdAt', 'updatedAt', 'lastMovedAt']));
    if (d.bookings.length) await tx.insert(bookings).values(reviveDates(d.bookings, ['expiresAt', 'createdAt']));
    if (d.sales.length) await tx.insert(sales).values(reviveDates(d.sales, ['date', 'cancelledAt', 'createdAt']));
    if (d.draftBills?.length) await tx.insert(draftBills).values(reviveDates(d.draftBills, ['createdAt', 'updatedAt']));
    if (d.saleReturns.length) await tx.insert(saleReturns).values(reviveDates(d.saleReturns, ['approvedAt', 'createdAt']));
    if (d.purchases.length) await tx.insert(purchases).values(reviveDates(d.purchases, ['date', 'createdAt']));
    if (d.oldGoldExchanges.length) await tx.insert(oldGoldExchanges).values(reviveDates(d.oldGoldExchanges, ['date']));
    if (d.karigarProfiles.length) await tx.insert(karigarProfiles).values(reviveDates(d.karigarProfiles, ['createdAt']));
    if (d.karigarJobs.length) await tx.insert(karigarJobs).values(reviveDates(d.karigarJobs, ['startedAt', 'completedAt']));
    if (d.repairs.length) await tx.insert(repairs).values(reviveDates(d.repairs, ['createdAt']));
    if (d.expenses.length) await tx.insert(expenses).values(reviveDates(d.expenses, ['createdAt']));
    if (d.appointments.length) await tx.insert(appointments).values(reviveDates(d.appointments, ['createdAt']));
    if (d.digitalPassports.length) await tx.insert(digitalPassports).values(reviveDates(d.digitalPassports, ['createdAt']));
    if (d.inventoryMovements.length) await tx.insert(inventoryMovements).values(reviveDates(d.inventoryMovements, ['timestamp']));
    if (d.auditLogs.length) await tx.insert(auditLogs).values(reviveDates(d.auditLogs, ['timestamp']));
    if (d.aiAlertStates?.length) await tx.insert(aiAlertStates).values(reviveDates(d.aiAlertStates, ['createdAt', 'updatedAt']));
  });

  await recordAuditLog({
    shopId: 'platform',
    userId: actorUserId,
    userName: 'Platform Admin',
    userRole: 'platform_admin',
    action: 'DATABASE_RESTORED',
    entityType: 'DatabaseBackup',
    entityId: backupId,
    details: `Restored PostgreSQL state from verified backup ${backupId}. Pre-restore snapshot: ${preRestore.id}.`,
  });

  return {
    restoredBackupId: backupId,
    preRestoreBackupId: preRestore.id,
    restoredAt: new Date().toISOString(),
  };
}

export async function pruneOldBackups(): Promise<number> {
  const all = await db.select().from(databaseBackups).orderBy(desc(databaseBackups.createdAt));
  if (all.length <= MIN_BACKUPS_TO_KEEP) return 0;

  const protectedIds = all.slice(0, MIN_BACKUPS_TO_KEEP).map((b) => b.id);
  const now = new Date();
  const toDelete = all.filter((b, idx) => {
    if (protectedIds.includes(b.id)) return false;
    return idx >= MAX_BACKUPS_TO_RETAIN || new Date(b.expiresAt) < now;
  });

  for (const row of toDelete) {
    try {
      const fp = resolveBackupFilePath(row.fileName);
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    } catch (e) {
      console.error('Failed to delete expired backup file:', e);
    }
  }

  if (toDelete.length > 0) {
    const keepIds = all.filter((b) => !toDelete.some((d) => d.id === b.id)).map((b) => b.id);
    if (keepIds.length > 0) {
      await db.delete(databaseBackups).where(notInArray(databaseBackups.id, keepIds));
    } else {
      await db.delete(databaseBackups).where(lt(databaseBackups.expiresAt, now));
    }
  }

  return toDelete.length;
}

let scheduledTimer: NodeJS.Timeout | null = null;
export function startAutomatedBackupScheduler() {
  if (scheduledTimer) return;
  // Run scheduled backup every 12 hours (only starts when server is running; never blocks startup)
  scheduledTimer = setInterval(() => {
    createDatabaseBackup({ triggerType: 'scheduled', createdByUserId: 'system' }).catch((err) => {
      console.error('Scheduled backup failed:', err);
    });
  }, 12 * 60 * 60 * 1000);
  scheduledTimer.unref();
}
