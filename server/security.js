import { isIpQuarantined, recordSecurityEvent } from './db.js';
import { verifyCsrfRequest } from './auth.js';

const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']);
const MUTATING_METHODS = new Set(['POST', 'PUT', 'DELETE']);
const PASSWORD_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'confirmPassword',
]);

const IP_FORMAT_REGEX = /^[0-9a-fA-F:.]{3,45}$/;

const PATH_PROBE_PATTERNS = [
  /\.\.[\\/]/,
  /%2e%2e/i,
  /\0/,
  /\/\.env\b/i,
  /\/\.git(?:\/|$)/i,
  /\/\.svn(?:\/|$)/i,
  /\/\.hg(?:\/|$)/i,
  /\/\.htaccess\b/i,
  /\/\.htpasswd\b/i,
  /\/\.session-key\b/i,
  /\.sqlite(?:-wal|-shm)?$/i,
  /\/wp-admin(?:\/|$)/i,
  /\/wp-login\.php\b/i,
  /\/xmlrpc\.php\b/i,
  /\/phpmyadmin\b/i,
  /\/phpinfo\b/i,
  /\/etc\/passwd\b/i,
  /\/proc\/self\b/i,
  /^\/server(?:\/|$)/i,
  /^\/package(?:-lock)?\.json$/i,
];

const XSS_PATTERNS = [
  /<\s*\/?\s*(?:script|iframe|object|embed|applet|base|meta)\b/i,
  /\bon(?:error|load|click|dblclick|mouseover|mouseout|mouseenter|mousedown|mouseup|focus|blur|input|change|submit|reset|keydown|keyup|keypress|animationstart|toggle)\s*=/i,
  /<\s*(?:svg|img|body|video|audio)[^>]*\bon[a-z]+\s*=/i,
  /(?:javascript|vbscript|data\s*:\s*text\/html)\s*:/i,
  /\b(?:document\s*\.\s*cookie|window\s*\.\s*location\s*=)\b/i,
];

const SQLI_PATTERNS = [
  /\bunion\s+(?:all\s+)?select\b/i,
  /;\s*(?:drop|delete|truncate|alter|create|replace|exec|execute|attach|detach)\s+/i,
  /['"`]\s*(?:or|and)\s+['"`0-9a-z_]+\s*=\s*['"`0-9a-z_]+/i,
  /(?:^|[\s'"])\b(?:or|and)\s+\d+\s*=\s*\d+\s*(?:--|#|\/\*|$)/i,
  /\b(?:sleep|benchmark|pg_sleep|sqlite_master)\s*\(/i,
  /\bwaitfor\s+delay\b/i,
  /\/\*![0-9]*[\s\S]*\*\//i,
  /\bxp_cmdshell\b/i,
];

function stripIpv6Prefix(ip) {
  const clean = String(ip || '').trim();
  if (clean.startsWith('::ffff:')) return clean.slice(7);
  return clean;
}

function isLoopbackAddress(ip) {
  return ip === '127.0.0.1' || ip === '::1';
}

export function extractClientIp(req) {
  const peerIp = stripIpv6Prefix(req.socket?.remoteAddress || '');
  const trustProxy = isLoopbackAddress(peerIp) || process.env.TRUST_PROXY === 'true';

  if (trustProxy) {
    const xRealIp = stripIpv6Prefix(req.headers['x-real-ip'] || '');
    if (xRealIp && IP_FORMAT_REGEX.test(xRealIp)) {
      return xRealIp;
    }
    const xff = String(req.headers['x-forwarded-for'] || '')
      .split(',')[0]
      .trim();
    const firstXff = stripIpv6Prefix(xff);
    if (firstXff && IP_FORMAT_REGEX.test(firstXff)) {
      return firstXff;
    }
  }

  return peerIp || 'unknown';
}

export function detectStringThreat(value, { skipSqli = false } = {}) {
  if (typeof value !== 'string') return null;
  if (value.includes('\0')) {
    return { eventType: 'NULL_BYTE_INJECTION', severity: 'high', detail: 'Null byte detected in payload' };
  }
  for (const rx of XSS_PATTERNS) {
    if (rx.test(value)) {
      return { eventType: 'XSS_ATTEMPT', severity: 'high', detail: `Blocked script/XSS pattern (${rx.source.slice(0, 32)})` };
    }
  }
  if (!skipSqli) {
    for (const rx of SQLI_PATTERNS) {
      if (rx.test(value)) {
        return { eventType: 'SQLI_ATTEMPT', severity: 'critical', detail: `Blocked SQL injection signature (${rx.source.slice(0, 32)})` };
      }
    }
  }
  return null;
}

export function inspectStructuredPayload(value, depth = 0, currentKey = '') {
  if (depth > 8) {
    return {
      eventType: 'PAYLOAD_DEPTH_ABUSE',
      severity: 'high',
      detail: 'JSON nesting depth exceeded maximum allowed limit (8)',
    };
  }

  if (typeof value === 'string') {
    return detectStringThreat(value, { skipSqli: PASSWORD_KEYS.has(currentKey) });
  }

  if (Array.isArray(value)) {
    if (value.length > 80) {
      return {
        eventType: 'PAYLOAD_ARRAY_ABUSE',
        severity: 'high',
        detail: `Array size (${value.length}) exceeded maximum limit (80)`,
      };
    }
    for (const item of value) {
      const hit = inspectStructuredPayload(item, depth + 1, currentKey);
      if (hit) return hit;
    }
    return null;
  }

  if (value && typeof value === 'object') {
    const ownNames = Object.getOwnPropertyNames(value);
    if (ownNames.length > 60) {
      return {
        eventType: 'PAYLOAD_KEYS_ABUSE',
        severity: 'high',
        detail: `Object property count (${ownNames.length}) exceeded limit (60)`,
      };
    }
    for (const key of ownNames) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
        return {
          eventType: 'PROTOTYPE_POLLUTION',
          severity: 'critical',
          detail: `Forbidden prototype pollution key "${key}" rejected`,
        };
      }
      const keyHit = detectStringThreat(key);
      if (keyHit) return keyHit;
      const valHit = inspectStructuredPayload(value[key], depth + 1, key);
      if (valHit) return valHit;
    }
  }

  return null;
}

async function logAndBlock(res, req, status, code, message, threat) {
  await recordSecurityEvent({
    eventType: threat.eventType,
    severity: threat.severity,
    ipAddress: req.clientIp,
    method: req.method,
    path: req.path || req.originalUrl,
    detail: threat.detail,
    userAgent: req.headers['user-agent'] || '',
  });

  return res.status(status).json({
    ok: false,
    code,
    message,
  });
}

function isTrustedOrigin(originValue, req, allowedOrigins) {
  if (!originValue) return false;
  if (allowedOrigins.has(originValue)) return true;
  const host = String(req.headers.host || '').trim();
  if (!host) return false;
  return originValue === `http://${host}` || originValue === `https://${host}`;
}

export function createPreBodySecurityMiddleware(allowedOrigins) {
  return async function preBodySecurityMiddleware(req, res, next) {
    try {
      const clientIp = extractClientIp(req);
      req.clientIp = clientIp;

      // 1. Check active auto-quarantine IP block
      const quarantine = await isIpQuarantined(clientIp);
      if (quarantine.blocked) {
        res.setHeader('Retry-After', String(quarantine.retryAfterSeconds));
        return res.status(403).json({
          ok: false,
          code: 'IP_BLOCKED',
          retryAfterSeconds: quarantine.retryAfterSeconds,
          message: 'Access temporarily suspended due to repeated security violations.',
        });
      }

      // 2. Method whitelist
      if (!ALLOWED_METHODS.has(req.method)) {
        return await logAndBlock(
          res,
          req,
          405,
          'METHOD_NOT_ALLOWED',
          'HTTP method not permitted.',
          {
            eventType: 'UNSUPPORTED_METHOD',
            severity: 'medium',
            detail: `Disallowed method ${req.method}`,
          }
        );
      }

      // 3. Enforce max URL length & safe decoding
      const rawUrl = String(req.originalUrl || req.url || '/');
      if (rawUrl.length > 2048) {
        return await logAndBlock(
          res,
          req,
          414,
          'URI_TOO_LONG',
          'Request URI exceeds maximum permitted length.',
          {
            eventType: 'URI_LENGTH_ABUSE',
            severity: 'high',
            detail: `URI length ${rawUrl.length} exceeded 2048`,
          }
        );
      }

      let decodedUrl = rawUrl;
      try {
        decodedUrl = decodeURIComponent(rawUrl);
      } catch {
        return await logAndBlock(
          res,
          req,
          400,
          'MALFORMED_URI',
          'Malformed URI encoding.',
          {
            eventType: 'MALFORMED_URI',
            severity: 'medium',
            detail: 'Invalid percent encoding in request URI',
          }
        );
      }

      // 4. Block path traversal, hidden config files & exploit scanner endpoints
      const cleanPath = decodedUrl.split('?')[0];
      for (const rx of PATH_PROBE_PATTERNS) {
        if (rx.test(decodedUrl) || rx.test(cleanPath)) {
          return await logAndBlock(
            res,
            req,
            403,
            'SECURITY_POLICY_VIOLATION',
            'Access denied by security policy.',
            {
              eventType: 'PATH_PROBE',
              severity: 'high',
              detail: `Blocked suspicious path probe: ${cleanPath.slice(0, 120)}`,
            }
          );
        }
      }

      // 5. Inspect query string for Parameter Pollution, SQLi, or XSS
      if (req.path.startsWith('/api')) {
        for (const [paramKey, paramVal] of Object.entries(req.query || {})) {
          if (Array.isArray(paramVal)) {
            return await logAndBlock(
              res,
              req,
              400,
              'PARAMETER_POLLUTION',
              'Duplicate query parameters are not permitted.',
              {
                eventType: 'PARAMETER_POLLUTION',
                severity: 'high',
                detail: `Duplicate query parameter "${paramKey}" rejected`,
              }
            );
          }
          const threat =
            detectStringThreat(paramKey) || detectStringThreat(String(paramVal || ''));
          if (threat) {
            return await logAndBlock(
              res,
              req,
              403,
              'SECURITY_POLICY_VIOLATION',
              'Request blocked by security policy.',
              threat
            );
          }
        }
      }

      // 6. Strict Origin / Fetch-Metadata / Content-Type CSRF defenses on API mutations
      if (req.path.startsWith('/api') && MUTATING_METHODS.has(req.method)) {
        const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
        if (fetchSite === 'cross-site') {
          return await logAndBlock(
            res,
            req,
            403,
            'CSRF_CROSS_SITE',
            'Cross-site state-changing requests are blocked.',
            {
              eventType: 'CSRF_CROSS_SITE',
              severity: 'high',
              detail: 'Blocked request with Sec-Fetch-Site: cross-site',
            }
          );
        }

        const origin = req.headers.origin;
        if (origin && !isTrustedOrigin(origin, req, allowedOrigins)) {
          return await logAndBlock(
            res,
            req,
            403,
            'CSRF_ORIGIN_MISMATCH',
            'Untrusted request origin blocked.',
            {
              eventType: 'CSRF_ORIGIN_MISMATCH',
              severity: 'high',
              detail: `Rejected untrusted Origin header: ${String(origin).slice(0, 120)}`,
            }
          );
        }

        if (!origin && req.headers.referer) {
          let refOrigin = '';
          try {
            refOrigin = new URL(req.headers.referer).origin;
          } catch {
            refOrigin = '';
          }
          if (!refOrigin || !isTrustedOrigin(refOrigin, req, allowedOrigins)) {
            return await logAndBlock(
              res,
              req,
              403,
              'CSRF_REFERER_MISMATCH',
              'Untrusted referer origin blocked.',
              {
                eventType: 'CSRF_REFERER_MISMATCH',
                severity: 'high',
                detail: `Rejected untrusted Referer header: ${String(req.headers.referer).slice(0, 120)}`,
              }
            );
          }
        }

        if (
          (req.method === 'POST' || req.method === 'PUT') &&
          req.path !== '/api/admin/logout' &&
          req.path !== '/api/admin/security/revoke-sessions' &&
          !req.is('application/json')
        ) {
          return await logAndBlock(
            res,
            req,
            415,
            'UNSUPPORTED_MEDIA_TYPE',
            'API write endpoints require Content-Type: application/json.',
            {
              eventType: 'INVALID_CONTENT_TYPE',
              severity: 'medium',
              detail: `Rejected ${req.method} with Content-Type: ${String(
                req.headers['content-type'] || 'none'
              ).slice(0, 80)}`,
            }
          );
        }
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export async function postBodyWafMiddleware(req, res, next) {
  try {
    // Cashfree server-to-server webhooks are authenticated via raw-body HMAC signature verification
    if (!req.path.startsWith('/api') || req.body === undefined || req.path === '/api/payments/webhook') {
      return next();
    }

    const threat = inspectStructuredPayload(req.body);
    if (threat) {
      return await logAndBlock(
        res,
        req,
        403,
        'SECURITY_POLICY_VIOLATION',
        'Request payload rejected by security inspection.',
        threat
      );
    }

    return next();
  } catch (err) {
    return next(err);
  }
}

export async function requireAdminCsrf(req, res, next) {
  try {
    if (!MUTATING_METHODS.has(req.method)) {
      return next();
    }
    if (!verifyCsrfRequest(req)) {
      return await logAndBlock(
        res,
        req,
        403,
        'CSRF_INVALID',
        'Invalid or missing CSRF security token. Refresh the page and retry.',
        {
          eventType: 'CSRF_TOKEN_INVALID',
          severity: 'high',
          detail: `Missing or mismatched X-CSRF-Token on ${req.method} ${req.path}`,
        }
      );
    }
    return next();
  } catch (err) {
    return next(err);
  }
}
