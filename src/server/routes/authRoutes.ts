import express, { type Response } from 'express';
const { Router } = express;
import crypto from 'crypto';
import { z } from 'zod';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  branches,
  categories,
  metalRateHistory,
  metalRates,
  passwordResets,
  sessions,
  shops,
  storeSettings,
  taxSettings,
  users,
} from '../../db/schema.ts';
import { adminAuth } from '../../lib/firebase-admin.ts';
import {
  ALLOWED_STAFF_ROLES,
  buildTotpUri,
  decryptSecret,
  encryptSecret,
  generateResetToken,
  generateSessionToken,
  generateTotpSecret,
  hashPassword,
  sha256Hex,
  validatePasswordStrength,
  verifyPassword,
  verifyTotpCode,
} from '../security.ts';
import {
  authenticate,
  type AuthenticatedRequest,
  authLimiter,
  SESSION_COOKIE_NAME,
} from '../middleware.ts';
import { recordAuditLog } from '../auditService.ts';

const router = Router();
const LOCKOUT_MAX_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;

function setSessionCookie(res: Response, rawToken: string) {
  res.cookie(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: SESSION_DURATION_MS,
    path: '/',
  });
}

function sanitizeUser(u: any) {
  return {
    id: u.id,
    uid: u.uid || null,
    shopId: u.shopId,
    branchId: u.branchId || '',
    name: u.name,
    email: u.email,
    phone: u.phone || '',
    role: u.role,
    status: u.status,
    mfaEnabled: Boolean(u.mfaEnabled),
    mustChangePassword: Boolean(u.mustChangePassword),
  };
}

async function createDbSession(params: {
  userId: string;
  shopId: string;
  tokenVersion: number;
  mfaVerified: boolean;
  ipAddress: string;
  userAgent: string;
}) {
  const { rawToken, tokenHash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await db.insert(sessions).values({
    id: `sess_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
    userId: params.userId,
    shopId: params.shopId,
    tokenHash,
    tokenVersion: params.tokenVersion,
    mfaVerified: params.mfaVerified,
    ipAddress: params.ipAddress,
    userAgent: params.userAgent.slice(0, 255),
    expiresAt,
  });
  return { rawToken, expiresAt };
}

// Check if initial migrated accounts require one-time password claim in preview
router.get('/setup-status', async (_req, res) => {
  try {
    const [unclaimed, adminRows, allShops] = await Promise.all([
      db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          role: users.role,
          shopId: users.shopId,
        })
        .from(users)
        .where(and(eq(users.hashAlgorithm, 'unclaimed'), eq(users.status, 'active'))),
      db
        .select({ id: users.id, hashAlgorithm: users.hashAlgorithm })
        .from(users)
        .where(eq(users.role, 'platform_admin')),
      db.select({ id: shops.id, name: shops.name }).from(shops),
    ]);

    const shopNameMap = new Map(allShops.map((s) => [s.id, s.name]));
    const platformAdminExists = adminRows.length > 0;
    const platformAdminClaimed = adminRows.some((a) => a.hashAlgorithm !== 'unclaimed');

    res.json({
      needsInitialClaim: unclaimed.length > 0,
      platformAdminExists,
      platformAdminClaimed,
      bootstrapKeyRequired: Boolean(process.env.SONAR_ADMIN_BOOTSTRAP_KEY && process.env.SONAR_ADMIN_BOOTSTRAP_KEY.trim()),
      unclaimedAccounts: unclaimed.map((u) => ({
        ...u,
        shopName: u.shopId === 'platform' ? 'SONAR Platform' : shopNameMap.get(u.shopId) || u.shopId,
      })),
    });
  } catch (err) {
    console.error('Setup status error:', err);
    res.status(500).json({ error: 'Unable to check account setup status.' });
  }
});

// One-time initial access claim for migrated/unclaimed accounts (locks immediately once claimed)
const claimSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).max(128),
  bootstrapKey: z.string().optional(),
});

router.post('/claim-initial-access', authLimiter, async (req, res) => {
  try {
    const parsed = claimSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email and password (minimum 8 characters) are required.' });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const strengthErr = validatePasswordStrength(parsed.data.password);
    if (strengthErr) {
      return res.status(400).json({ error: strengthErr });
    }

    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = found[0];
    if (!user || user.hashAlgorithm !== 'unclaimed') {
      return res.status(400).json({ error: 'Account is already configured or not eligible for initial claim.' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'User account has been deactivated.' });
    }

    // If platform admin bootstrap key is configured in server environment, enforce it
    const envBootstrapKey = process.env.SONAR_ADMIN_BOOTSTRAP_KEY;
    if (user.role === 'platform_admin' && envBootstrapKey && envBootstrapKey.trim()) {
      const provided = parsed.data.bootstrapKey || '';
      const a = Buffer.from(provided);
      const b = Buffer.from(envBootstrapKey.trim());
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(403).json({ error: 'Valid bootstrap secret key is required to claim Platform Admin.' });
      }
    }

    const creds = hashPassword(parsed.data.password);
    const now = new Date();
    const [updated] = await db
      .update(users)
      .set({
        passwordHash: creds.hash,
        salt: creds.salt,
        hashAlgorithm: 'pbkdf2_sha512_210k',
        mustChangePassword: false,
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(and(eq(users.id, user.id), eq(users.hashAlgorithm, 'unclaimed')))
      .returning();

    if (!updated) {
      return res.status(409).json({ error: 'Account was already claimed concurrently.' });
    }

    let shop: any = undefined;
    let branch: any = undefined;
    if (updated.shopId !== 'platform') {
      shop = (await db.select().from(shops).where(eq(shops.id, updated.shopId)).limit(1))[0];
      branch = (await db.select().from(branches).where(eq(branches.shopId, updated.shopId)).limit(1))[0];
    }

    const { rawToken } = await createDbSession({
      userId: updated.id,
      shopId: updated.shopId,
      tokenVersion: updated.tokenVersion,
      mfaVerified: true,
      ipAddress: req.ip || '',
      userAgent: req.headers['user-agent'] || '',
    });

    setSessionCookie(res, rawToken);

    await recordAuditLog({
      shopId: updated.shopId,
      userId: updated.id,
      userName: updated.name,
      userRole: updated.role,
      action: 'INITIAL_ACCESS_CLAIMED',
      entityType: 'User',
      entityId: updated.id,
      ipAddress: req.ip || '',
      details: `Secured initial credentials for ${updated.email} (${updated.role}).`,
    });

    res.json({
      token: rawToken,
      user: sanitizeUser(updated),
      shop,
      branch,
    });
  } catch (err) {
    console.error('Claim access error:', err);
    res.status(500).json({ error: 'Failed to configure initial account access.' });
  }
});

// Email + Password login
const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

router.post('/login', authLimiter, async (req, res) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid email and password are required.' });
    }

    const email = parsed.data.email.toLowerCase().trim();
    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = found[0];

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.hashAlgorithm === 'unclaimed') {
      return res.status(403).json({
        error: 'This account has not set its initial password yet. Please use Initial Setup or Sign in with Google.',
        needsClaim: true,
      });
    }

    if (user.lockedUntil && new Date(user.lockedUntil) > new Date()) {
      return res.status(429).json({
        error: 'Account temporarily locked due to repeated failed sign-in attempts. Please try again later or reset your password.',
      });
    }

    const valid = verifyPassword(parsed.data.password, user.passwordHash, user.salt, user.hashAlgorithm);
    if (!valid) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const shouldLock = nextAttempts >= LOCKOUT_MAX_ATTEMPTS;
      await db
        .update(users)
        .set({
          failedLoginAttempts: nextAttempts,
          lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000) : null,
          updatedAt: new Date(),
        })
        .where(eq(users.id, user.id));

      await recordAuditLog({
        shopId: user.shopId,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: shouldLock ? 'ACCOUNT_LOCKED' : 'LOGIN_FAILED',
        entityType: 'Session',
        entityId: user.id,
        ipAddress: req.ip || '',
        details: shouldLock
          ? `Account locked for ${LOCKOUT_MINUTES} minutes after ${nextAttempts} failed login attempts.`
          : `Invalid password attempt (${nextAttempts}/${LOCKOUT_MAX_ATTEMPTS}).`,
      });

      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    if (user.status !== 'active') {
      return res.status(403).json({ error: 'User account has been deactivated.' });
    }

    let shop: any = undefined;
    let branch: any = undefined;
    if (user.shopId !== 'platform') {
      shop = (await db.select().from(shops).where(eq(shops.id, user.shopId)).limit(1))[0];
      if (!shop) {
        return res.status(404).json({ error: 'Associated jewellery shop not found.' });
      }
      if (shop.status === 'pending') {
        return res.status(403).json({ error: 'Shop registration is pending Platform Admin activation.' });
      }
      if (shop.status === 'suspended') {
        return res.status(403).json({ error: 'Shop account is currently suspended. Please contact platform support.' });
      }
      const shopBranches = await db.select().from(branches).where(eq(branches.shopId, user.shopId));
      branch = shopBranches.find((b) => b.isMain) || shopBranches[0];
    }

    await db
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id));

    const { rawToken } = await createDbSession({
      userId: user.id,
      shopId: user.shopId,
      tokenVersion: user.tokenVersion,
      mfaVerified: !user.mfaEnabled,
      ipAddress: req.ip || '',
      userAgent: req.headers['user-agent'] || '',
    });

    setSessionCookie(res, rawToken);

    await recordAuditLog({
      shopId: user.shopId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: user.mfaEnabled ? 'USER_LOGIN_MFA_PENDING' : 'USER_LOGIN',
      entityType: 'Session',
      entityId: user.id,
      ipAddress: req.ip || '',
      details: `Signed in from ${req.ip || 'client'}`,
    });

    res.json({
      token: rawToken,
      mfaRequired: Boolean(user.mfaEnabled),
      user: sanitizeUser(user),
      shop,
      branch,
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error during authentication.' });
  }
});

// Firebase Google Sign-In verification & DB user linking
router.post('/firebase', authLimiter, async (req, res) => {
  try {
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      return res.status(400).json({ error: 'Firebase ID token is required.' });
    }

    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = (decoded.email || '').toLowerCase().trim();
    if (!email || !decoded.email_verified) {
      return res.status(401).json({ error: 'Verified Google email is required to sign in.' });
    }

    let matched = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);
    if (matched.length === 0) {
      matched = await db.select().from(users).where(eq(users.email, email)).limit(1);
    }

    if (matched.length === 0) {
      return res.status(200).json({
        needsOnboarding: true,
        profile: {
          uid: decoded.uid,
          email,
          name: decoded.name || email.split('@')[0],
        },
      });
    }

    const existing = matched[0];
    if (existing.status !== 'active') {
      return res.status(403).json({ error: 'User account has been deactivated.' });
    }

    const [user] = await db
      .update(users)
      .set({
        uid: existing.uid || decoded.uid,
        lastLoginAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(users.id, existing.id))
      .returning();

    let shop: any = undefined;
    let branch: any = undefined;
    if (user.shopId !== 'platform') {
      shop = (await db.select().from(shops).where(eq(shops.id, user.shopId)).limit(1))[0];
      if (!shop) {
        return res.status(403).json({ error: 'Associated jewellery shop not found.' });
      }
      if (shop.status === 'pending') {
        return res.status(403).json({ error: 'Shop registration is pending Platform Admin activation.' });
      }
      if (shop.status === 'suspended') {
        return res.status(403).json({ error: 'Shop account is currently suspended.' });
      }
      const shopBranches = await db.select().from(branches).where(eq(branches.shopId, user.shopId));
      branch = shopBranches.find((b) => b.isMain) || shopBranches[0];
    }

    const { rawToken } = await createDbSession({
      userId: user.id,
      shopId: user.shopId,
      tokenVersion: user.tokenVersion,
      mfaVerified: !user.mfaEnabled,
      ipAddress: req.ip || '',
      userAgent: req.headers['user-agent'] || '',
    });

    setSessionCookie(res, rawToken);

    await recordAuditLog({
      shopId: user.shopId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'USER_LOGIN_GOOGLE',
      entityType: 'Session',
      entityId: user.id,
      ipAddress: req.ip || '',
      details: `Signed in via Google Sign-In (${email}).`,
    });

    res.json({
      token: rawToken,
      mfaRequired: Boolean(user.mfaEnabled),
      user: sanitizeUser(user),
      shop,
      branch,
    });
  } catch (err) {
    console.error('Firebase auth error:', err);
    res.status(401).json({ error: 'Invalid or expired Google sign-in token.' });
  }
});

// TOTP MFA Setup, Enable, Disable, Verify
router.post('/mfa/setup', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    const secret = generateTotpSecret();
    const uri = buildTotpUri(secret, user.email);
    res.json({ secret, otpauthUri: uri });
  } catch (err) {
    console.error('MFA setup error:', err);
    res.status(500).json({ error: 'Failed to generate MFA setup key.' });
  }
});

router.post('/mfa/enable', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({ secret: z.string().min(16), code: z.string().regex(/^\d{6}$/) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid secret and 6-digit authenticator code are required.' });
    }

    if (!verifyTotpCode(parsed.data.secret, parsed.data.code)) {
      return res.status(400).json({ error: 'Invalid 6-digit authenticator code. Check your device time and retry.' });
    }

    const encrypted = encryptSecret(parsed.data.secret);
    await db
      .update(users)
      .set({ mfaEnabled: true, mfaSecretEnc: encrypted, updatedAt: new Date() })
      .where(eq(users.id, req.user!.id));

    if (req.authSession) {
      await db.update(sessions).set({ mfaVerified: true }).where(eq(sessions.id, req.authSession.id));
    }

    await recordAuditLog({
      shopId: req.user!.shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'MFA_ENABLED',
      entityType: 'User',
      entityId: req.user!.id,
      ipAddress: req.ip || '',
      details: 'Two-factor authentication (TOTP) enabled.',
    });

    res.json({ message: 'Two-factor authentication enabled successfully.' });
  } catch (err) {
    console.error('MFA enable error:', err);
    res.status(500).json({ error: 'Failed to enable MFA.' });
  }
});

router.post('/mfa/verify', authenticate, authLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const rows = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    const dbUser = rows[0];
    if (!dbUser || !dbUser.mfaEnabled || !dbUser.mfaSecretEnc) {
      return res.status(400).json({ error: 'MFA is not enabled on this account.' });
    }

    const secret = decryptSecret(dbUser.mfaSecretEnc);
    if (!verifyTotpCode(secret, code)) {
      return res.status(401).json({ error: 'Invalid 6-digit verification code.' });
    }

    if (req.authSession) {
      await db.update(sessions).set({ mfaVerified: true }).where(eq(sessions.id, req.authSession.id));
    }

    await recordAuditLog({
      shopId: dbUser.shopId,
      userId: dbUser.id,
      userName: dbUser.name,
      userRole: dbUser.role,
      action: 'MFA_VERIFIED',
      entityType: 'Session',
      entityId: dbUser.id,
      ipAddress: req.ip || '',
      details: 'Two-factor authentication challenge verified.',
    });

    res.json({ verified: true, user: sanitizeUser(dbUser) });
  } catch (err) {
    console.error('MFA verify error:', err);
    res.status(500).json({ error: 'Failed to verify MFA code.' });
  }
});

router.post('/mfa/disable', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const rows = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    const dbUser = rows[0];
    if (!dbUser || !dbUser.mfaEnabled || !dbUser.mfaSecretEnc) {
      return res.status(400).json({ error: 'MFA is not enabled.' });
    }

    const secret = decryptSecret(dbUser.mfaSecretEnc);
    if (!verifyTotpCode(secret, code)) {
      return res.status(401).json({ error: 'Valid 6-digit MFA code required to disable two-factor authentication.' });
    }

    await db
      .update(users)
      .set({ mfaEnabled: false, mfaSecretEnc: null, updatedAt: new Date() })
      .where(eq(users.id, dbUser.id));

    await recordAuditLog({
      shopId: dbUser.shopId,
      userId: dbUser.id,
      userName: dbUser.name,
      userRole: dbUser.role,
      action: 'MFA_DISABLED',
      entityType: 'User',
      entityId: dbUser.id,
      ipAddress: req.ip || '',
      details: 'Two-factor authentication disabled by user.',
    });

    res.json({ message: 'Two-factor authentication disabled.' });
  } catch (err) {
    console.error('MFA disable error:', err);
    res.status(500).json({ error: 'Failed to disable MFA.' });
  }
});

// Logout revokes active session in DB and clears cookie
router.post('/logout', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    if (req.authSession) {
      await db
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(eq(sessions.id, req.authSession.id));
    }

    res.clearCookie(SESSION_COOKIE_NAME, {
      httpOnly: true,
      secure: true,
      sameSite: 'none',
      partitioned: true,
      path: '/',
    });

    await recordAuditLog({
      shopId: req.user!.shopId,
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'USER_LOGOUT',
      entityType: 'Session',
      entityId: req.user!.id,
      ipAddress: req.ip || '',
      details: 'User signed out and session revoked.',
    });

    res.json({ message: 'Signed out successfully.' });
  } catch (err) {
    console.error('Logout error:', err);
    res.status(500).json({ error: 'Failed to sign out cleanly.' });
  }
});

// Change password (revokes all other active sessions via tokenVersion bump)
router.post('/change-password', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const schema = z.object({
      currentPassword: z.string().min(1),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Current password and valid new password are required.' });
    }

    const strengthErr = validatePasswordStrength(parsed.data.newPassword);
    if (strengthErr) {
      return res.status(400).json({ error: strengthErr });
    }

    const found = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    const dbUser = found[0];
    if (!dbUser) return res.status(404).json({ error: 'User not found.' });

    const valid = verifyPassword(parsed.data.currentPassword, dbUser.passwordHash, dbUser.salt, dbUser.hashAlgorithm);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect.' });
    }

    const creds = hashPassword(parsed.data.newPassword);
    const nextVersion = (dbUser.tokenVersion || 1) + 1;

    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({
          passwordHash: creds.hash,
          salt: creds.salt,
          hashAlgorithm: 'pbkdf2_sha512_210k',
          tokenVersion: nextVersion,
          mustChangePassword: false,
          updatedAt: new Date(),
        })
        .where(eq(users.id, dbUser.id));

      // Revoke all active sessions for this user, then issue fresh session
      await tx
        .update(sessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(sessions.userId, dbUser.id), isNull(sessions.revokedAt)));
    });

    const { rawToken } = await createDbSession({
      userId: dbUser.id,
      shopId: dbUser.shopId,
      tokenVersion: nextVersion,
      mfaVerified: true,
      ipAddress: req.ip || '',
      userAgent: req.headers['user-agent'] || '',
    });

    setSessionCookie(res, rawToken);

    await recordAuditLog({
      shopId: dbUser.shopId,
      userId: dbUser.id,
      userName: dbUser.name,
      userRole: dbUser.role,
      action: 'PASSWORD_CHANGED',
      entityType: 'User',
      entityId: dbUser.id,
      ipAddress: req.ip || '',
      details: 'Password updated and all prior sessions invalidated.',
    });

    res.json({ message: 'Password updated successfully.', token: rawToken });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Failed to change password.' });
  }
});

// Forgot password (rate-limited, non-enumerating, never leaks token in unauthenticated HTTP response)
router.post('/forgot-password', authLimiter, async (req, res) => {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim() : '';
    if (!email) {
      return res.status(400).json({ error: 'Email address is required.' });
    }

    const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = found[0];

    if (user && user.status === 'active') {
      const { tokenHash } = generateResetToken();
      await db.insert(passwordResets).values({
        id: `rst_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
        requestedIp: req.ip || '',
      });

      await recordAuditLog({
        shopId: user.shopId,
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: req.ip || '',
        details: `Password recovery requested for ${user.email}.`,
      });
    }

    // Uniform response prevents user enumeration and never exposes tokens
    res.json({
      message: 'If an account matches this email, recovery instructions have been registered. Shop staff can obtain a recovery code from their Shop Owner or sign in with Google.',
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Unable to process password recovery request.' });
  }
});

// Reset password using valid cryptographic single-use token
router.post('/reset-password', authLimiter, async (req, res) => {
  try {
    const schema = z.object({
      token: z.string().min(16),
      newPassword: z.string().min(8).max(128),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: 'Valid recovery token and new password are required.' });
    }

    const strengthErr = validatePasswordStrength(parsed.data.newPassword);
    if (strengthErr) {
      return res.status(400).json({ error: strengthErr });
    }

    const tokenHash = sha256Hex(parsed.data.token.trim());
    const now = new Date();
    const resets = await db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.tokenHash, tokenHash),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, now)
        )
      )
      .limit(1);

    const resetRow = resets[0];
    if (!resetRow) {
      return res.status(400).json({ error: 'Password reset token is invalid or expired.' });
    }

    const userRows = await db.select().from(users).where(eq(users.id, resetRow.userId)).limit(1);
    const user = userRows[0];
    if (!user) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    const creds = hashPassword(parsed.data.newPassword);
    const nextVersion = (user.tokenVersion || 1) + 1;

    await db.transaction(async (tx) => {
      await tx
        .update(passwordResets)
        .set({ usedAt: now })
        .where(eq(passwordResets.id, resetRow.id));

      await tx
        .update(users)
        .set({
          passwordHash: creds.hash,
          salt: creds.salt,
          hashAlgorithm: 'pbkdf2_sha512_210k',
          failedLoginAttempts: 0,
          lockedUntil: null,
          tokenVersion: nextVersion,
          mustChangePassword: false,
          updatedAt: now,
        })
        .where(eq(users.id, user.id));

      await tx
        .update(sessions)
        .set({ revokedAt: now })
        .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));
    });

    await recordAuditLog({
      shopId: user.shopId,
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      entityType: 'User',
      entityId: user.id,
      ipAddress: req.ip || '',
      details: 'Password reset completed via single-use recovery token and prior sessions invalidated.',
    });

    res.json({ message: 'Password has been reset successfully. You may now sign in with your new password.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});

// Get current session profile
router.get('/me', authenticate, async (req: AuthenticatedRequest, res) => {
  try {
    const user = req.user!;
    let shop: any = undefined;
    let branch: any = undefined;
    let shopBranches: any[] = [];

    if (user.shopId !== 'platform') {
      shop = (await db.select().from(shops).where(eq(shops.id, user.shopId)).limit(1))[0];
      shopBranches = await db.select().from(branches).where(eq(branches.shopId, user.shopId));
      branch = shopBranches.find((b) => b.isMain) || shopBranches[0];
    }

    res.json({
      user,
      shop,
      branch,
      branches: shopBranches,
      mfaPending: Boolean(user.mfaEnabled && req.authSession && !req.authSession.mfaVerified),
    });
  } catch (err) {
    console.error('Get me error:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// 6-Step Multi-Tenant Shop Onboarding
const onboardSchema = z.object({
  shopName: z.string().min(2).max(120),
  shopSlug: z.string().min(2).max(80),
  ownerName: z.string().min(2).max(100),
  ownerEmail: z.string().email(),
  ownerPhone: z.string().max(30).optional().default(''),
  password: z.string().min(8).max(128),
  address: z.string().max(250).optional().default('Main Market Road'),
  city: z.string().max(80).optional().default('Mumbai'),
  state: z.string().max(80).optional().default('Maharashtra'),
  pincode: z.string().max(12).optional().default('400001'),
  gstin: z.string().max(20).optional().default(''),
  pan: z.string().max(15).optional().default(''),
  plan: z.enum(['starter', 'growth', 'pro', 'enterprise']).optional().default('pro'),
  defaultGstPercent: z.number().min(0).max(28).optional().default(3),
  pricingType: z.enum(['tax_inclusive', 'tax_exclusive']).optional().default('tax_inclusive'),
  gold24k: z.number().positive().optional().default(7480),
  gold22k: z.number().positive().optional().default(6857),
  silver925: z.number().positive().optional().default(87),
  staffInvites: z
    .array(
      z.object({
        name: z.string().min(2),
        email: z.string().email(),
        phone: z.string().optional().default(''),
        role: z.enum(ALLOWED_STAFF_ROLES),
        password: z.string().min(8),
      })
    )
    .optional(),
});

router.post('/register-shop', authLimiter, async (req, res) => {
  try {
    const parsed = onboardSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Please provide valid registration details.',
      });
    }

    const input = parsed.data;
    const strengthErr = validatePasswordStrength(input.password);
    if (strengthErr) {
      return res.status(400).json({ error: strengthErr });
    }

    const cleanSlug = input.shopSlug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');

    if (!cleanSlug || cleanSlug.length < 2) {
      return res.status(400).json({ error: 'Invalid shop website address slug.' });
    }

    const ownerEmail = input.ownerEmail.toLowerCase().trim();

    const slugMatch = await db.select().from(shops).where(eq(shops.slug, cleanSlug)).limit(1);
    if (slugMatch.length > 0) {
      return res.status(400).json({ error: `Store website address "${cleanSlug}" is already taken.` });
    }

    const emailMatch = await db.select().from(users).where(eq(users.email, ownerEmail)).limit(1);
    if (emailMatch.length > 0) {
      return res.status(400).json({ error: `An account with email "${ownerEmail}" already exists.` });
    }

    const now = new Date();
    const rand = crypto.randomBytes(3).toString('hex');
    const newShopId = `shop_${Date.now()}_${rand}`;
    const newUserId = `user_${Date.now()}_${rand}`;
    const newBranchId = `branch_${Date.now()}_${rand}`;
    const creds = hashPassword(input.password);

    const gold18k = Math.round(input.gold24k * 0.75);
    const gold14k = Math.round(input.gold24k * 0.585);
    const silver999 = Math.round(input.silver925 / 0.925);

    const result = await db.transaction(async (tx) => {
      const [newShop] = await tx
        .insert(shops)
        .values({
          id: newShopId,
          name: input.shopName.trim(),
          slug: cleanSlug,
          gstin: input.gstin.toUpperCase().trim(),
          pan: input.pan.toUpperCase().trim(),
          phone: input.ownerPhone || '+91 98000 00000',
          email: ownerEmail,
          address: input.address.trim(),
          city: input.city.trim(),
          state: input.state.trim(),
          pincode: input.pincode.trim(),
          status: 'active',
          plan: input.plan,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      const [newOwner] = await tx
        .insert(users)
        .values({
          id: newUserId,
          shopId: newShopId,
          branchId: newBranchId,
          name: input.ownerName.trim(),
          email: ownerEmail,
          phone: input.ownerPhone,
          passwordHash: creds.hash,
          salt: creds.salt,
          hashAlgorithm: 'pbkdf2_sha512_210k',
          role: 'owner',
          status: 'active',
          mfaEnabled: false,
          createdAt: now,
          updatedAt: now,
        })
        .returning();

      const [newBranch] = await tx
        .insert(branches)
        .values({
          id: newBranchId,
          shopId: newShopId,
          name: `${input.shopName.trim()} Main Showroom`,
          code: 'HQ-01',
          address: newShop.address,
          city: newShop.city,
          state: newShop.state,
          pincode: newShop.pincode,
          phone: newShop.phone,
          isMain: true,
        })
        .returning();

      await tx.insert(metalRates).values({
        shopId: newShopId,
        gold24k: input.gold24k,
        gold22k: input.gold22k,
        gold18k,
        gold14k,
        silver999,
        silver925: input.silver925,
        platinum950: 3150,
        updatedBy: newOwner.name,
        updatedAt: now,
      });

      await tx.insert(metalRateHistory).values({
        id: `rh_${Date.now()}_${rand}`,
        shopId: newShopId,
        gold24k: input.gold24k,
        gold22k: input.gold22k,
        gold18k,
        gold14k,
        silver999,
        silver925: input.silver925,
        platinum950: 3150,
        updatedBy: newOwner.name,
        recordedAt: now,
      });

      await tx.insert(taxSettings).values({
        shopId: newShopId,
        isGstRegistered: Boolean(newShop.gstin),
        gstin: newShop.gstin,
        pan: newShop.pan,
        defaultGstPercent: input.defaultGstPercent,
        categoryGstRules: {
          gold: input.defaultGstPercent,
          silver: input.defaultGstPercent,
          platinum: input.defaultGstPercent,
          diamond: input.defaultGstPercent,
          gemstone: input.defaultGstPercent,
          bridal: input.defaultGstPercent,
          coins: input.defaultGstPercent,
          one_gram: 3,
          imitation: 5,
        },
        pricingType: input.pricingType,
        allowNonGstSales: true,
        taxNotes: 'Configured during SONAR shop onboarding.',
      });

      await tx.insert(storeSettings).values({
        shopId: newShopId,
        storeName: newShop.name,
        tagline: 'Fine Hallmarked Jewellery & Timeless Craftsmanship',
        phone: newShop.phone,
        address: `${newShop.address}, ${newShop.city}`,
        openingHours: 'Mon – Sat: 10:30 AM – 8:30 PM',
        isEnabled: true,
        allowOnlineBookings: true,
        reservationDurationHours: 48,
        bookingNotice: 'Reserve online, inspect in showroom, and pay at counter.',
      });

      const defaultCats = [
        { slug: 'gold', name: 'Gold Jewellery', order: 1, hsn: '7113' },
        { slug: 'diamond', name: 'Diamond Jewellery', order: 2, hsn: '7113' },
        { slug: 'silver', name: 'Silver Jewellery', order: 3, hsn: '7114' },
        { slug: 'platinum', name: 'Platinum', order: 4, hsn: '7113' },
        { slug: 'bridal', name: 'Bridal Sets', order: 5, hsn: '7113' },
      ];
      for (const c of defaultCats) {
        await tx.insert(categories).values({
          id: `cat_${newShopId}_${c.slug}`,
          shopId: newShopId,
          name: c.name,
          slug: c.slug,
          displayOrder: c.order,
          showOnline: true,
          isActive: true,
          gstPercent: input.defaultGstPercent,
          hsnCode: c.hsn,
          subcategories: [],
        });
      }

      if (Array.isArray(input.staffInvites)) {
        for (const invite of input.staffInvites) {
          const staffEmail = invite.email.toLowerCase().trim();
          const stErr = validatePasswordStrength(invite.password);
          if (stErr) continue;
          const sCreds = hashPassword(invite.password);
          await tx
            .insert(users)
            .values({
              id: `user_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
              shopId: newShopId,
              branchId: newBranchId,
              name: invite.name.trim(),
              email: staffEmail,
              phone: invite.phone || '',
              passwordHash: sCreds.hash,
              salt: sCreds.salt,
              hashAlgorithm: 'pbkdf2_sha512_210k',
              role: invite.role,
              status: 'active',
            })
            .onConflictDoNothing();
        }
      }

      return { newShop, newOwner, newBranch };
    });

    const { rawToken } = await createDbSession({
      userId: result.newOwner.id,
      shopId: newShopId,
      tokenVersion: result.newOwner.tokenVersion,
      mfaVerified: true,
      ipAddress: req.ip || '',
      userAgent: req.headers['user-agent'] || '',
    });

    setSessionCookie(res, rawToken);

    await recordAuditLog({
      shopId: newShopId,
      userId: result.newOwner.id,
      userName: result.newOwner.name,
      userRole: 'owner',
      action: 'SHOP_ONBOARDED',
      entityType: 'Shop',
      entityId: newShopId,
      ipAddress: req.ip || '',
      details: `Onboarded "${result.newShop.name}" (/store/${cleanSlug}).`,
    });

    res.status(201).json({
      message: 'Shop successfully registered on SONAR platform!',
      token: rawToken,
      shop: result.newShop,
      branch: result.newBranch,
      user: sanitizeUser(result.newOwner),
    });
  } catch (err: any) {
    if (err?.code === '23505') {
      return res.status(409).json({
        error: 'A shop with this website slug or owner email is already registered on SONAR.',
      });
    }
    console.error('Shop onboarding error:', err);
    res.status(500).json({ error: 'Failed to complete shop registration.' });
  }
});

export default router;
