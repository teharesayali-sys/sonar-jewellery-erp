import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const firebaseConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../../firebase-applet-config.json'), 'utf-8')
) as { appId?: string; projectId?: string };

const PBKDF2_ITERATIONS = 210_000;
const PBKDF2_KEYLEN = 64;
const PBKDF2_DIGEST = 'sha512';

export const ALLOWED_STAFF_ROLES = ['manager', 'salesperson', 'ca'] as const;
export const ALL_USER_ROLES = ['platform_admin', 'owner', 'manager', 'salesperson', 'ca'] as const;

export function hashPassword(password: string, existingSalt?: string): { hash: string; salt: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, PBKDF2_KEYLEN, PBKDF2_DIGEST).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string, algorithm = 'pbkdf2_sha512_210k'): boolean {
  if (!storedHash || !salt || algorithm === 'unclaimed' || algorithm === 'firebase_only') {
    return false;
  }
  const iterations = algorithm === 'pbkdf2_sha512_210k' ? PBKDF2_ITERATIONS : 1000;
  const derived = crypto.pbkdf2Sync(password, salt, iterations, PBKDF2_KEYLEN, PBKDF2_DIGEST);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function validatePasswordStrength(password: string): string | null {
  if (typeof password !== 'string' || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include uppercase, lowercase, and at least one number.';
  }
  return null;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = `snr_${crypto.randomBytes(32).toString('hex')}`;
  return {
    rawToken,
    tokenHash: sha256Hex(rawToken),
  };
}

export function generateResetToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(24).toString('hex');
  return {
    rawToken,
    tokenHash: sha256Hex(rawToken),
  };
}

export function generateBookingCredentials(): { bookingNumber: string; verificationPin: string; verificationHash: string } {
  const yr = new Date().getFullYear();
  const suffix = crypto.randomBytes(3).toString('hex').toUpperCase();
  const bookingNumber = `BK-${yr}-${suffix}`;
  const pinNum = crypto.randomInt(100000, 999999);
  const verificationPin = String(pinNum);
  const verificationHash = sha256Hex(`${bookingNumber}:${verificationPin}`);
  return { bookingNumber, verificationPin, verificationHash };
}

export function verifyBookingPin(bookingNumber: string, pin: string, storedHash: string): boolean {
  if (!storedHash || !pin) return false;
  const expected = Buffer.from(sha256Hex(`${bookingNumber.trim().toUpperCase()}:${pin.trim()}`), 'hex');
  const actual = Buffer.from(storedHash, 'hex');
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

// AES-256-GCM encryption for TOTP MFA secrets at rest
function getMfaEncryptionKey(): Buffer {
  const configured = process.env.MFA_ENCRYPTION_SECRET;
  const source = configured && configured.length >= 16
    ? configured
    : `${process.env.SQL_PASSWORD || 'sonar-local-preview-key'}:${firebaseConfig.appId}`;
  return crypto.scryptSync(source, `sonar-mfa:${firebaseConfig.projectId}`, 32);
}

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const key = getMfaEncryptionKey();
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, encHex] = payload.split(':');
  if (!ivHex || !tagHex || !encHex) throw new Error('Invalid encrypted secret format');
  const key = getMfaEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(encHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

// RFC 6238 TOTP MFA (Base32 secret + 30s time window +/- 1 step)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = crypto.randomBytes(20);
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(secret: string): Buffer {
  const cleaned = secret.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpCode(secret: string, timeMs = Date.now(), stepOffset = 0): string {
  const key = base32Decode(secret);
  const counter = Math.floor(timeMs / 1000 / 30) + stepOffset;
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function verifyTotpCode(secret: string, code: string): boolean {
  const cleaned = (code || '').trim();
  if (!/^\d{6}$/.test(cleaned)) return false;
  for (const offset of [-1, 0, 1]) {
    const expected = generateTotpCode(secret, Date.now(), offset);
    if (crypto.timingSafeEqual(Buffer.from(cleaned), Buffer.from(expected))) {
      return true;
    }
  }
  return false;
}

export function buildTotpUri(secret: string, email: string, issuer = 'SONAR Jewellery OS'): string {
  const label = encodeURIComponent(`${issuer}:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function sanitizeImageUrl(url: string | undefined | null): string {
  const trimmed = (url || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) return trimmed;
  // Allow data:image/* only for inline uploaded jewellery product thumbnails (never SVG/script)
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[a-zA-Z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return '';
  }
  return '';
}
