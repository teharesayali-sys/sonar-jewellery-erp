import crypto from 'crypto';
import { db } from '../db/index.ts';
import { auditLogs } from '../db/schema.ts';

export interface AuditInput {
  shopId: string;
  userId?: string;
  userName?: string;
  userRole?: string;
  action: string;
  entityType: string;
  entityId?: string;
  previousValue?: unknown;
  newValue?: unknown;
  ipAddress?: string;
  details: string;
}

function serializeAuditValue(val: unknown): string | null {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string') return val.slice(0, 2000);
  try {
    return JSON.stringify(val).slice(0, 2000);
  } catch {
    return null;
  }
}

export async function recordAuditLog(input: AuditInput, executor: typeof db = db): Promise<void> {
  try {
    await executor.insert(auditLogs).values({
      id: `log_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      shopId: input.shopId || 'platform',
      userId: input.userId || '',
      userName: input.userName || 'System',
      userRole: input.userRole || 'system',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId || '',
      previousValue: serializeAuditValue(input.previousValue),
      newValue: serializeAuditValue(input.newValue),
      ipAddress: input.ipAddress || '',
      details: input.details,
      timestamp: new Date(),
    });
  } catch (err) {
    console.error('Failed to record audit log:', err);
  }
}
