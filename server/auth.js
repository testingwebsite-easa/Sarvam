import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fromSupabaseUrl } from '@supabase/server';
import { verifyCredentials } from '@supabase/server/core';
import { dataDir, getAdminUser, verifySupabaseAccessToken } from './db.js';

const ORGANIZER_ROLES = new Set(['organizer', 'admin', 'super_admin']);

function getConfiguredOrganizerEmails() {
  const raw = [process.env.ADMIN_ORGANIZER_EMAILS, process.env.ADMIN_EMAIL]
    .filter(Boolean)
    .join(',');
  return new Set(
    raw
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function extractBearerToken(req) {
  const header = String(req.headers.authorization || '').trim();
  if (!header.toLowerCase().startsWith('bearer ')) return '';
  return header.slice(7).trim();
}

export function isAuthorizedSupabaseOrganizer(user) {
  if (!user) return false;
  // Authorization must only read server-managed app_metadata (never user_metadata)
  const appRole = String(user.app_metadata?.role || '')
    .trim()
    .toLowerCase();
  if (ORGANIZER_ROLES.has(appRole)) return true;

  const email = String(user.email || '')
    .trim()
    .toLowerCase();
  if (email && user.email_confirmed_at && getConfiguredOrganizerEmails().has(email)) {
    return true;
  }
  return false;
}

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

export async function verifySupabaseBearerToken(bearerToken, envOverrides) {
  const token = String(bearerToken || '').trim();
  if (!token) return { user: null, error: null };

  const targetUrl = String(envOverrides?.url || process.env.SUPABASE_URL || '').trim();
  if (targetUrl) {
    const { data, error } = await verifyCredentials(
      { token, apikey: null },
      {
        auth: 'user',
        issuer: fromSupabaseUrl(targetUrl),
        audience: 'authenticated',
        ...(envOverrides ? { env: envOverrides } : {}),
      }
    );

    if (!error && data?.userClaims) {
      let emailConfirmedAt = null;
      // Only query Auth Admin API for email_confirmed_at when allowlist fallback is needed
      if (!data.userClaims.appMetadata?.role && getConfiguredOrganizerEmails().size > 0) {
        const fullUser = await verifySupabaseAccessToken(token);
        if (fullUser) {
          return { user: fullUser, error: null };
        }
      }
      return {
        user: {
          id: data.userClaims.id,
          email: data.userClaims.email || '',
          role: data.userClaims.role,
          app_metadata: data.userClaims.appMetadata || {},
          user_metadata: data.userClaims.userMetadata || {},
          email_confirmed_at: emailConfirmedAt,
        },
        error: null,
      };
    }

    if (error && error.code !== 'JWKS_NOT_CONFIGURED' && error.code !== 'MISSING_SUPABASE_URL') {
      return { user: null, error };
    }
  }

  const fallbackUser = await verifySupabaseAccessToken(token);
  return { user: fallbackUser, error: fallbackUser ? null : { code: 'INVALID_JWT' } };
}

export async function resolveRequestAuth(req) {
  const bearerToken = extractBearerToken(req);
  if (bearerToken) {
    const { user: sbUser, error } = await verifySupabaseBearerToken(bearerToken);
    if (!sbUser) {
      return {
        authenticated: false,
        authorized: false,
        authProvider: 'supabase',
        user: null,
        errorCode: error?.code || 'INVALID_TOKEN',
      };
    }

    const authorized = isAuthorizedSupabaseOrganizer(sbUser);
    const appRole = String(sbUser.app_metadata?.role || '').trim();
    return {
      authenticated: true,
      authorized,
      authProvider: 'supabase',
      accessToken: bearerToken,
      user: {
        id: sbUser.id,
        email: sbUser.email || '',
        username: sbUser.app_metadata?.username || sbUser.email || 'organizer',
        role: authorized ? appRole || 'Organizer' : 'Participant',
        authProvider: 'supabase',
        tokenVersion: 1,
      },
    };
  }

  const adminUser = await verifyActiveSession(req.headers.cookie);
  if (!adminUser) {
    return {
      authenticated: false,
      authorized: false,
      authProvider: 'session',
      user: null,
    };
  }

  return {
    authenticated: true,
    authorized: true,
    authProvider: 'session',
    user: {
      ...adminUser,
      authProvider: 'session',
    },
  };
}

export async function getOptionalAdmin(req) {
  const auth = await resolveRequestAuth(req);
  return auth.authorized ? auth.user : null;
}

export async function requireAdmin(req, res, next) {
  try {
    const auth = await resolveRequestAuth(req);
    if (!auth.authenticated) {
      if (auth.authProvider === 'session') {
        const cookies = parseCookies(req.headers.cookie);
        if (cookies[SESSION_COOKIE_NAME]) {
          clearSessionCookie(res);
        }
      }
      return res.status(401).json({
        ok: false,
        code: 'UNAUTHORIZED',
        message: 'Authentication required. Please sign in to the organizer console.',
      });
    }

    if (!auth.authorized) {
      return res.status(403).json({
        ok: false,
        code: 'FORBIDDEN',
        message:
          'Signed-in account does not have organizer permissions (app_metadata.role = "organizer" required).',
      });
    }

    req.adminUser = auth.user;
    req.authProvider = auth.authProvider;
    req.supabaseAccessToken = auth.accessToken || '';
    return next();
  } catch (err) {
    return next(err);
  }
}
