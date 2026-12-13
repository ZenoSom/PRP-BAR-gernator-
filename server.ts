import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MAX_FAILED_ATTEMPTS = 15;

// Salted scrypt digest used when ADMIN_PASSWORD env var is not configured
const DEFAULT_ADMIN_USERNAME = 'PRP';
const DEFAULT_SCRYPT_SALT = '65ec9aa6da94c85cc1fcf1e970cc1f4e';
const DEFAULT_SCRYPT_DIGEST =
  'c31c8a2781b9e78926a1a8535eb22b3bec86a0bb1cfaa39e6ddc3fb9bad070c5e300120fc11c4830edbf9e279774278f92462201452b8db466eaf8a722370085';

interface SessionRecord {
  username: string;
  role: 'admin';
  expiresAt: number;
}

interface RateLimitRecord {
  failures: number;
  resetAt: number;
}

const activeSessions = new Map<string, SessionRecord>();
const failedLoginTracker = new Map<string, RateLimitRecord>();

// Compute server-side password verifier (env var overrides default)
const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();
const activePasswordSalt = envAdminPassword
  ? crypto.randomBytes(16).toString('hex')
  : DEFAULT_SCRYPT_SALT;
const activePasswordHash = envAdminPassword
  ? crypto.scryptSync(envAdminPassword, activePasswordSalt, 64)
  : Buffer.from(DEFAULT_SCRYPT_DIGEST, 'hex');

function getConfiguredUsername(): string {
  const envUser = process.env.ADMIN_USERNAME?.trim();
  return envUser && envUser.length > 0 ? envUser : DEFAULT_ADMIN_USERNAME;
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

function getClientKey(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? 'unknown';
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

function clearFailedLogins(clientKey: string): void {
  failedLoginTracker.delete(clientKey);
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 0 ? token : null;
}

function getValidSession(token: string | null): SessionRecord | null {
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session) return null;
  if (Date.now() >= session.expiresAt) {
    activeSessions.delete(token);
    return null;
  }
  return session;
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '16kb' }));

  // POST /api/auth/login — Server-side case-insensitive admin username + scrypt password verification
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const clientKey = getClientKey(req);
    const rateCheck = isRateLimited(clientKey);
    if (rateCheck.limited) {
      res.status(429).json({
        authenticated: false,
        error: `Too many failed sign-in attempts. Try again in ${rateCheck.retryAfterSec}s.`,
      });
      return;
    }

    const body = req.body as { username?: unknown; password?: unknown } | undefined;
    const rawUsername = typeof body?.username === 'string' ? body.username.trim() : '';
    const rawPassword = typeof body?.password === 'string' ? body.password : '';

    if (
      rawUsername.length === 0 ||
      rawUsername.length > 64 ||
      rawPassword.length === 0 ||
      rawPassword.length > 128
    ) {
      res.status(400).json({
        authenticated: false,
        error: 'Enter both admin username and password.',
      });
      return;
    }

    const expectedUsername = getConfiguredUsername();
    const usernameMatches =
      rawUsername.toLowerCase() === expectedUsername.toLowerCase();
    const passwordMatches = verifyPasswordConstantTime(rawPassword);

    if (!usernameMatches || !passwordMatches) {
      recordFailedLogin(clientKey);
      res.status(401).json({
        authenticated: false,
        error: 'Invalid admin username or password.',
      });
      return;
    }

    clearFailedLogins(clientKey);

    // Prune expired sessions occasionally
    const now = Date.now();
    for (const [key, val] of activeSessions.entries()) {
      if (now >= val.expiresAt) {
        activeSessions.delete(key);
      }
    }

    const token = crypto.randomBytes(32).toString('base64url');
    const canonicalUser = expectedUsername.toUpperCase();
    activeSessions.set(token, {
      username: canonicalUser,
      role: 'admin',
      expiresAt: now + SESSION_TTL_MS,
    });

    res.status(200).json({
      authenticated: true,
      token,
      user: {
        username: canonicalUser,
        role: 'admin',
      },
    });
  });

  // GET /api/auth/me — Verify active Bearer token
  app.get('/api/auth/me', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    const session = getValidSession(token);
    if (!session) {
      res.status(401).json({ authenticated: false });
      return;
    }
    res.status(200).json({
      authenticated: true,
      user: {
        username: session.username,
        role: session.role,
      },
    });
  });

  // POST /api/auth/logout — Invalidate active Bearer token
  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      activeSessions.delete(token);
    }
    res.status(200).json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Barcode Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
