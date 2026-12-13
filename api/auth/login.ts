import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 15;
const MAX_BODY_BYTES = 16 * 1024;

const DEFAULT_ADMIN_USERNAME = 'PRP';
const DEFAULT_SCRYPT_SALT = '65ec9aa6da94c85cc1fcf1e970cc1f4e';
const DEFAULT_SCRYPT_DIGEST =
  'c31c8a2781b9e78926a1a8535eb22b3bec86a0bb1cfaa39e6ddc3fb9bad070c5e300120fc11c4830edbf9e279774278f92462201452b8db466eaf8a722370085';

interface RateLimitRecord {
  failures: number;
  resetAt: number;
}

const failedLoginTracker = new Map<string, RateLimitRecord>();

const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();
const activePasswordSalt = envAdminPassword
  ? crypto.createHash('sha256').update(`barcode-studio-salt:${envAdminPassword}`).digest('hex').slice(0, 32)
  : DEFAULT_SCRYPT_SALT;
const activePasswordHash = envAdminPassword
  ? crypto.scryptSync(envAdminPassword, activePasswordSalt, 64)
  : Buffer.from(DEFAULT_SCRYPT_DIGEST, 'hex');

function getConfiguredUsername(): string {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  return envUser && envUser.length > 0 ? envUser : DEFAULT_ADMIN_USERNAME;
}

function getSigningKey(): Buffer {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret && secret.length >= 16) {
    return crypto.createHash('sha256').update(secret).digest();
  }
  return crypto
    .createHash('sha256')
    .update('barcode-studio-session:')
    .update(activePasswordHash)
    .digest();
}

function createSignedToken(username: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: username,
      role: 'admin',
      exp: Date.now() + SESSION_TTL_MS,
      nonce: crypto.randomBytes(12).toString('base64url'),
    })
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

function verifyPasswordConstantTime(candidate: string): boolean {
  try {
    const derived = crypto.scryptSync(candidate, activePasswordSalt, 64);
    if (derived.length !== activePasswordHash.length) return false;
    return crypto.timingSafeEqual(derived, activePasswordHash);
  } catch {
    return false;
  }
}

function getClientKey(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

function isRateLimited(clientKey: string): { limited: boolean; retryAfterSec: number } {
  const now = Date.now();
  const record = failedLoginTracker.get(clientKey);
  if (!record) return { limited: false, retryAfterSec: 0 };
  if (now >= record.resetAt) {
    failedLoginTracker.delete(clientKey);
    return { limited: false, retryAfterSec: 0 };
  }
  if (record.failures >= MAX_FAILED_ATTEMPTS) {
    return {
      limited: true,
      retryAfterSec: Math.max(1, Math.ceil((record.resetAt - now) / 1000)),
    };
  }
  return { limited: false, retryAfterSec: 0 };
}

function recordFailedLogin(clientKey: string): void {
  const now = Date.now();
  const existing = failedLoginTracker.get(clientKey);
  if (!existing || now >= existing.resetAt) {
    failedLoginTracker.set(clientKey, {
      failures: 1,
      resetAt: now + RATE_LIMIT_WINDOW_MS,
    });
  } else {
    existing.failures += 1;
  }
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

async function readJsonBody(
  req: IncomingMessage & { body?: unknown }
): Promise<Record<string, unknown> | null> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;

    req.on('data', (chunk: Buffer | string) => {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      total += buf.length;
      if (total > MAX_BODY_BYTES) {
        resolve(null);
        req.destroy();
        return;
      }
      chunks.push(buf);
    });

    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? (JSON.parse(text) as Record<string, unknown>) : {});
      } catch {
        resolve(null);
      }
    });

    req.on('error', () => resolve(null));
  });
}

export default async function handler(
  req: IncomingMessage & { body?: unknown },
  res: ServerResponse
): Promise<void> {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    sendJson(res, 405, { authenticated: false, error: 'Method not allowed.' });
    return;
  }

  const clientKey = getClientKey(req);
  const rateCheck = isRateLimited(clientKey);
  if (rateCheck.limited) {
    sendJson(res, 429, {
      authenticated: false,
      error: `Too many failed sign-in attempts. Try again in ${rateCheck.retryAfterSec}s.`,
    });
    return;
  }

  const body = await readJsonBody(req);
  if (!body) {
    sendJson(res, 400, { authenticated: false, error: 'Invalid request payload.' });
    return;
  }

  const rawUsername = typeof body.username === 'string' ? body.username.trim() : '';
  const rawPassword = typeof body.password === 'string' ? body.password : '';

  if (
    rawUsername.length === 0 ||
    rawUsername.length > 64 ||
    rawPassword.length === 0 ||
    rawPassword.length > 128
  ) {
    sendJson(res, 400, {
      authenticated: false,
      error: 'Enter both admin username and password.',
    });
    return;
  }

  const expectedUsername = getConfiguredUsername();
  const usernameMatches = rawUsername.toLowerCase() === expectedUsername.toLowerCase();
  const passwordMatches = verifyPasswordConstantTime(rawPassword);

  if (!usernameMatches || !passwordMatches) {
    recordFailedLogin(clientKey);
    sendJson(res, 401, {
      authenticated: false,
      error: 'Invalid admin username or password.',
    });
    return;
  }

  failedLoginTracker.delete(clientKey);

  const canonicalUser = expectedUsername.toUpperCase();
  const token = createSignedToken(canonicalUser);

  sendJson(res, 200, {
    authenticated: true,
    token,
    user: {
      username: canonicalUser,
      role: 'admin',
    },
  });
}
