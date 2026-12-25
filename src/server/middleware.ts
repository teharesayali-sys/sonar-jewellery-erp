import type { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { sessions, shops, shopSupportGrants, users } from '../db/schema.ts';
import { migrateJsonToPostgresIfNeeded } from './migrateFromJson.ts';
import { sha256Hex } from './security.ts';
import { recordAuditLog } from './auditService.ts';

export interface AuthUser {
  id: string;
  uid: string | null;
  shopId: string;
  branchId: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  status: string;
  mfaEnabled: boolean;
  tokenVersion: number;
  mustChangePassword: boolean;
}

export interface AuthSession {
  id: string;
  userId: string;
  shopId: string;
  mfaVerified: boolean;
  expiresAt: Date;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  authSession?: AuthSession;
  rawToken?: string;
}

export const SESSION_COOKIE_NAME = 'sonar_session';

export function extractBearerOrCookieToken(req: Request): { token: string | null; fromCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return { token: authHeader.substring(7).trim(), fromCookie: false };
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), fromCookie: true };
  }
  return { token: null, fromCookie: false };
}

export async function ensureDatabaseReady(req: Request, res: Response, next: NextFunction) {
  try {
    await migrateJsonToPostgresIfNeeded();
    next();
  } catch (err) {
    console.error('Database initialization error:', err);
    res.status(503).json({ error: 'Database service temporarily unavailable. Please try again.' });
  }
}

export async function authenticate(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const { token, fromCookie } = extractBearerOrCookieToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Authentication required. Please sign in.' });
    }

    // CSRF origin verification when authenticated via cookie on state-changing requests
    if (fromCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase())) {
      const origin = req.headers.origin;
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      const hasCustomHeader = req.headers['x-requested-with'] === 'SONAR-SPA';
      if (origin && host) {
        try {
          const originHost = new URL(String(origin)).host;
          if (originHost !== String(host) && !hasCustomHeader) {
            return res.status(403).json({ error: 'Cross-site request rejected.' });
          }
        } catch {
          return res.status(403).json({ error: 'Invalid request origin.' });
        }
      } else if (!hasCustomHeader) {
        return res.status(403).json({ error: 'Missing request verification header.' });
      }
    }

    const tokenHash = sha256Hex(token);
    const now = new Date();

    const rows = await db
      .select({
        session: sessions,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now)
        )
      )
      .limit(1);

    if (rows.length === 0) {
      return res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    }

    const { session, user } = rows[0];

    if (user.status !== 'active') {
      return res.status(403).json({ error: 'User account has been deactivated.' });
    }

    if (session.tokenVersion !== user.tokenVersion) {
      return res.status(401).json({ error: 'Session invalidated due to security update. Please sign in again.' });
    }

    req.user = {
      id: user.id,
      uid: user.uid,
      shopId: user.shopId,
      branchId: user.branchId,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      status: user.status,
      mfaEnabled: user.mfaEnabled,
      tokenVersion: user.tokenVersion,
      mustChangePassword: user.mustChangePassword,
    };
    req.authSession = {
      id: session.id,
      userId: session.userId,
      shopId: session.shopId,
      mfaVerified: session.mfaVerified,
      expiresAt: session.expiresAt,
    };
    req.rawToken = token;

    // Enforce MFA completion before allowing general API routes
    const mfaBypassPaths = ['/api/auth/mfa/verify', '/api/auth/logout', '/api/auth/me'];
    if (user.mfaEnabled && !session.mfaVerified && !mfaBypassPaths.some((p) => req.path.endsWith(p.replace('/api/auth', '')) || req.originalUrl.startsWith(p))) {
      return res.status(403).json({
        error: 'Multi-factor authentication verification required.',
        mfaRequired: true,
      });
    }

    next();
  } catch (err) {
    console.error('Authentication error:', err);
    return res.status(500).json({ error: 'Authentication verification failed.' });
  }
}

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (allowedRoles.includes(req.user.role)) {
      return next();
    }
    return res.status(403).json({
      error: `Access denied: Role "${req.user.role}" does not have permission for this action.`,
    });
  };
}

export async function requireShopAccess(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const requestedShopId = req.params.shopId;
    if (!requestedShopId) {
      return res.status(400).json({ error: 'Shop scope parameter is required.' });
    }

    const shopRows = await db.select().from(shops).where(eq(shops.id, requestedShopId)).limit(1);
    const shop = shopRows[0];
    if (!shop) {
      return res.status(404).json({ error: 'Jewellery shop not found.' });
    }

    if (req.user.role === 'platform_admin') {
      // Platform admin cannot access shop operational records without an active owner-authorized support grant
      const now = new Date();
      const grants = await db
        .select()
        .from(shopSupportGrants)
        .where(
          and(
            eq(shopSupportGrants.shopId, requestedShopId),
            isNull(shopSupportGrants.revokedAt),
            gt(shopSupportGrants.expiresAt, now)
          )
        )
        .limit(1);

      if (grants.length === 0) {
        return res.status(403).json({
          error: 'Access denied: Platform Admin requires an active shop-owner support authorization to view or modify shop operational records.',
        });
      }

      await recordAuditLog({
        shopId: requestedShopId,
        userId: req.user.id,
        userName: req.user.name,
        userRole: req.user.role,
        action: 'PLATFORM_ADMIN_SUPPORT_ACCESS',
        entityType: 'SupportGrant',
        entityId: grants[0].id,
        ipAddress: req.ip || '',
        details: `Authorized support access (${req.method} ${req.originalUrl}) under grant ${grants[0].id}`,
      });

      return next();
    }

    // Strict backend-derived tenant isolation: user's authenticated shopId MUST match route shopId
    if (req.user.shopId !== requestedShopId) {
      return res.status(403).json({
        error: 'Access denied: Cross-tenant access to another jewellery shop is strictly prohibited.',
      });
    }

    if (shop.status === 'pending') {
      return res.status(403).json({
        error: 'This shop registration is pending Platform Admin activation.',
      });
    }

    if (shop.status === 'suspended') {
      return res.status(403).json({
        error: 'This shop subscription is currently suspended. Please contact platform support.',
      });
    }

    next();
  } catch (err) {
    console.error('Shop access guard error:', err);
    return res.status(500).json({ error: 'Failed to validate shop access.' });
  }
}

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes and try again.' },
});

export const publicLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many storefront requests. Please try again in a few minutes.' },
});

export const aiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI query rate limit exceeded. Please wait briefly before retrying.' },
});
