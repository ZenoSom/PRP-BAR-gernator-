import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const DEFAULT_SCRYPT_DIGEST =
  'c31c8a2781b9e78926a1a8535eb22b3bec86a0bb1cfaa39e6ddc3fb9bad070c5e300120fc11c4830edbf9e279774278f92462201452b8db466eaf8a722370085';

const envAdminPassword = process.env.ADMIN_PASSWORD?.trim();
const activePasswordSalt = envAdminPassword
  ? crypto.createHash('sha256').update(`barcode-studio-salt:${envAdminPassword}`).digest('hex').slice(0, 32)
  : '';
const activePasswordHash = envAdminPassword
  ? crypto.scryptSync(envAdminPassword, activePasswordSalt, 64)
  : Buffer.from(DEFAULT_SCRYPT_DIGEST, 'hex');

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

function verifySignedToken(token: string): { username: string; role: 'admin' } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payloadB64)
    .digest('base64url');

  const sigBuf = Buffer.from(sigB64);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      sub?: string;
      role?: string;
      exp?: number;
    };
    if (!parsed.sub || parsed.role !== 'admin' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() >= parsed.exp) {
      return null;
    }
    return { username: parsed.sub, role: 'admin' };
  } catch {
    return null;
  }
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    sendJson(res, 405, { authenticated: false });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    sendJson(res, 401, { authenticated: false });
    return;
  }

  const token = authHeader.slice(7).trim();
  const user = verifySignedToken(token);
  if (!user) {
    sendJson(res, 401, { authenticated: false });
    return;
  }

  sendJson(res, 200, { authenticated: true, user });
}
