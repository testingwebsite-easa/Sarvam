import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { dataDir, getAdminUser } from './db.js';

export const SESSION_COOKIE_NAME = 'sarvam_admin_session';
export const CSRF_COOKIE_NAME = 'sarvam_csrf';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

function getSessionSecret() {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (process.env.VERCEL) {
    const seed = `${process.env.ADMIN_PASSWORD || 'sarvam2027admin'}:${
      process.env.VERCEL_PROJECT_ID || process.env.VERCEL_URL || 'sarvam27-vercel'
    }`;
    return crypto.createHash('sha256').update(seed).digest('hex');
  }
  const secretPath = path.join(dataDir, '.session-key');
  if (fs.existsSync(secretPath)) {
    return fs.readFileSync(secretPath, 'utf8').trim();
  }
  const generated = crypto.randomBytes(32).toString('hex');
  try {
    fs.writeFileSync(secretPath, generated, { flag: 'wx', mode: 0o600 });
    return generated;
  } catch (err) {
    if (err.code === 'EEXIST') {
      return fs.readFileSync(secretPath, 'utf8').trim();
    }
    throw err;
  }
}

const SESSION_SECRET = getSessionSecret();

function signPayload(payloadB64) {
  return crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken(user) {
  const payload = {
    u: user.username,
    r: user.role,
    v: Number(user.tokenVersion || 1),
    jti: crypto.randomBytes(8).toString('hex'),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function generateCsrfToken() {
  return crypto.randomBytes(24).toString('hex');
}

export function verifySessionToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, providedSig] = parts;
  if (!payloadB64 || !providedSig) return null;

  const expectedSig = signPayload(payloadB64);
  const a = Buffer.from(providedSig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed?.u || !parsed?.exp || Date.now() > Number(parsed.exp)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function setSessionCookie(res, req, token) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const csrfToken = generateCsrfToken();
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secureFlag = isHttps ? '; Secure' : '';

  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureFlag}`,
    `${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureFlag}`,
  ]);

  return csrfToken;
}

export function setCsrfCookie(res, req, existingToken = '') {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const csrfToken = existingToken || generateCsrfToken();
  const maxAge = Math.floor(SESSION_TTL_MS / 1000);
  const secureFlag = isHttps ? '; Secure' : '';

  res.append
    ? res.append(
        'Set-Cookie',
        `${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureFlag}`
      )
    : res.setHeader(
        'Set-Cookie',
        `${CSRF_COOKIE_NAME}=${encodeURIComponent(csrfToken)}; SameSite=Strict; Path=/; Max-Age=${maxAge}${secureFlag}`
      );

  return csrfToken;
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', [
    `${SESSION_COOKIE_NAME}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`,
    `${CSRF_COOKIE_NAME}=; SameSite=Strict; Path=/; Max-Age=0`,
  ]);
}

export function verifyCsrfRequest(req) {
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[CSRF_COOKIE_NAME];
  const headerToken = String(req.headers['x-csrf-token'] || '').trim();
  if (!cookieToken || !headerToken) return false;
  const a = Buffer.from(cookieToken);
  const b = Buffer.from(headerToken);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function verifyActiveSession(cookieHeader) {
  const cookies = parseCookies(cookieHeader);
  const token = cookies[SESSION_COOKIE_NAME];
  const session = verifySessionToken(token);
  if (!session) return null;

  const adminUser = await getAdminUser(session.u);
  if (!adminUser) return null;
  if (Number(session.v || 1) !== Number(adminUser.tokenVersion || 1)) {
    return null;
  }
  return adminUser;
}

export async function getOptionalAdmin(req) {
  return verifyActiveSession(req.headers.cookie);
}

export async function requireAdmin(req, res, next) {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const token = cookies[SESSION_COOKIE_NAME];
    const session = verifySessionToken(token);
    if (!session) {
      return res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Authentication required. Please sign in to the organizer console.',
      });
    }

    const adminUser = await getAdminUser(session.u);
    if (!adminUser || Number(session.v || 1) !== Number(adminUser.tokenVersion || 1)) {
      clearSessionCookie(res);
      return res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Session revoked or expired. Please sign in again.',
      });
    }

    req.adminUser = adminUser;
    return next();
  } catch (err) {
    return next(err);
  }
}
