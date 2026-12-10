import './env.js';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import {
  authenticateAdmin,
  changeAdminPassword,
  checkDatabaseReady,
  checkDuplicateRegistration,
  checkLoginLockout,
  clearLoginFailures,
  createInquiryRecord,
  createRegistrationRecords,
  deleteRegistrationById,
  getDbInfo,
  getPublicStats,
  getRegistrationByCode,
  getSecurityOverview,
  getStoredContent,
  listInquiries,
  listRegistrations,
  markRegistrationCheckedIn,
  recordLoginFailure,
  recordSecurityEvent,
  revokeAdminSessions,
  seedAdminIfEmpty,
  setStoredContent,
  unblockIpAddress,
} from './db.js';
import {
  CSRF_COOKIE_NAME,
  clearSessionCookie,
  createSessionToken,
  getOptionalAdmin,
  parseCookies,
  requireAdmin,
  setCsrfCookie,
  setSessionCookie,
} from './auth.js';
import {
  buildRegistrationSchema,
  changePasswordSchema,
  createUniqueEventSlug,
  defaultEventsCatalog,
  defaultScheduleData,
  eventUpdateSchema,
  formatZodErrors,
  inquirySchema,
  loginSchema,
  passCheckInSchema,
  scheduleUpdateSchema,
  unblockIpSchema,
} from './validation.js';
import {
  createPreBodySecurityMiddleware,
  postBodyWafMiddleware,
  requireAdminCsrf,
} from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const app = express();
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const WORKER_ID = process.env.WORKER_ID || (process.env.VERCEL ? 'vercel-serverless' : 'single');
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || 'http://localhost:5173';
const LB_PORT = process.env.LB_PORT || 3001;

const vercelOrigins = [
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : '',
].filter(Boolean);

const allowedOrigins = new Set([
  ...ALLOWED_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean),
  ...vercelOrigins,
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  `http://localhost:${LB_PORT}`,
  `http://127.0.0.1:${LB_PORT}`,
]);

let bootstrapPromise = null;
export function ensureServerBootstrapped() {
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      await seedAdminIfEmpty(
        process.env.ADMIN_USERNAME || 'admin',
        process.env.ADMIN_PASSWORD || 'sarvam2027admin'
      );
      await getStoredContent('events', defaultEventsCatalog.events);
      await getStoredContent('schedule', defaultScheduleData);
    })();
  }
  return bootstrapPromise;
}

async function getLiveEvents() {
  return getStoredContent('events', defaultEventsCatalog.events);
}

async function getLiveEventsMap() {
  const events = await getLiveEvents();
  return new Map(events.map((ev) => [ev.id, ev]));
}

async function getLiveSchedule() {
  return getStoredContent('schedule', defaultScheduleData);
}

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(async (_req, _res, next) => {
  try {
    await ensureServerBootstrapped();
    next();
  } catch (err) {
    next(err);
  }
});

app.use((_req, res, next) => {
  res.setHeader('X-Worker-Id', WORKER_ID);
  next();
});

app.use(
  helmet({
    strictTransportSecurity: process.env.ENABLE_HSTS === 'true',
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'no-referrer' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    permittedCrossDomainPolicies: { permittedPolicies: 'none' },
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use((req, res, next) => {
  const isAdminUi = req.path === '/admin' || req.path.startsWith('/admin/');
  res.setHeader(
    'Permissions-Policy',
    `${isAdminUi ? 'camera=(self)' : 'camera=()'}, microphone=(), geolocation=(), payment=(), usb=()`
  );
  if (req.path.startsWith('/api/admin') || isAdminUi) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  next();
});

app.use(createPreBodySecurityMiddleware(allowedOrigins));

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, X-CSRF-Token, X-Requested-With'
    );
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.use(express.json({ limit: '64kb', strict: true }));
app.use(postBodyWafMiddleware);

function clientIpKeyGenerator(req) {
  return ipKeyGenerator(req.clientIp || req.ip || 'unknown');
}

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 240,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: clientIpKeyGenerator,
  message: { ok: false, message: 'Too many requests. Please wait a few minutes and try again.' },
});

const checkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 45,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: clientIpKeyGenerator,
  message: {
    ok: false,
    message: 'Duplicate check rate limit reached. Please try again in a few minutes.',
  },
});

const writeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: clientIpKeyGenerator,
  message: { ok: false, message: 'Submission rate limit reached. Please try again shortly.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: clientIpKeyGenerator,
  message: { ok: false, message: 'Too many login attempts. Please wait 15 minutes and retry.' },
});

app.use('/api', apiLimiter);

function generatePassCode(prefix = 'SRV27') {
  const bytes = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `${prefix}-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
}

// ---------- Public Endpoints ----------

app.get('/api/health', async (_req, res) => {
  const dbOk = await checkDatabaseReady();
  const dbInfo = getDbInfo();
  res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    festival: defaultEventsCatalog.meta.festivalName,
    workerId: WORKER_ID,
    pid: process.pid,
    uptimeSeconds: Math.round(process.uptime()),
    dbDriver: dbInfo.driver,
    persistentDb: dbInfo.persistent,
  });
});

app.get('/api/health/live', (_req, res) => {
  res.json({ ok: true, workerId: WORKER_ID, pid: process.pid });
});

app.get('/api/health/ready', async (_req, res) => {
  const dbOk = await checkDatabaseReady();
  if (!dbOk) {
    return res.status(503).json({ ok: false, workerId: WORKER_ID, reason: 'database_unavailable' });
  }
  return res.json({ ok: true, workerId: WORKER_ID, pid: process.pid });
});

app.get('/api/events', async (_req, res) => {
  res.json({ ok: true, events: await getLiveEvents() });
});

app.get('/api/schedule', async (_req, res) => {
  res.json({ ok: true, schedule: await getLiveSchedule() });
});

app.get('/api/registrations/stats', async (_req, res) => {
  res.json({ ok: true, ...(await getPublicStats()) });
});

app.get('/api/registrations/check', checkLimiter, async (req, res) => {
  const rawEventIds = String(req.query.eventIds || '').trim();
  const singleEventId = String(req.query.eventId || '').trim();
  const email = String(req.query.email || '').trim();
  const mobile = String(req.query.mobile || '').trim();

  const eventsMap = await getLiveEventsMap();
  const eventIds = rawEventIds
    ? rawEventIds
        .split(',')
        .map((id) => id.trim())
        .filter(Boolean)
    : singleEventId
    ? [singleEventId]
    : [];

  if (eventIds.length === 0 || eventIds.some((id) => !eventsMap.has(id))) {
    return res.status(400).json({ ok: false, message: 'Invalid event selected.' });
  }

  const result = await checkDuplicateRegistration({ email, mobile, eventIds });
  const conflictEvent = result.eventId ? eventsMap.get(result.eventId) : null;
  return res.json({
    ok: true,
    ...result,
    message:
      result.duplicate && conflictEvent
        ? `${result.message.replace(/the selected event\.?$/i, conflictEvent.title)}`
        : result.message,
  });
});

app.post('/api/registrations', writeLimiter, async (req, res) => {
  const eventsMap = await getLiveEventsMap();
  const registrationSchema = buildRegistrationSchema(eventsMap);
  const parsed = registrationSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Please correct the highlighted registration fields.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const input = parsed.data;
  const requestedEntries =
    Array.isArray(input.events) && input.events.length > 0
      ? input.events
      : [
          {
            eventId: input.eventId,
            teamName: input.teamName,
            teamMembers: input.teamMembers,
          },
        ];

  const createdAt = new Date().toISOString();
  const bundleCode = requestedEntries.length > 1 ? generatePassCode('BDL27') : null;
  const resolvedEvents = requestedEntries.map((entry) => ({
    entry,
    event: eventsMap.get(entry.eventId),
  }));

  const anyPaidRequired = resolvedEvents.some(
    ({ event }) => event.paymentRequired && Number(event.feeAmount) > 0
  );
  // Single one-time pass fee across all selected events
  const oneTimeFeeAmount = Math.max(
    0,
    ...resolvedEvents.map(({ event }) => Number(event.feeAmount || 0))
  );
  const feeLabel =
    oneTimeFeeAmount > 0
      ? `₹${oneTimeFeeAmount}${resolvedEvents.length > 1 ? ' (One-Time All-Events Pass)' : ''}`
      : resolvedEvents.find(({ event }) => event.feeDisplay && event.feeDisplay !== 'To Be Announced')
          ?.event.feeDisplay || 'To Be Announced';

  const hasPaidRef = Boolean(input.paymentReference && input.paymentReference.length >= 6);
  const basePaymentStatus = anyPaidRequired
    ? 'Verification Pending'
    : hasPaidRef && ['UPI', 'Card', 'NetBanking'].includes(input.paymentMethod)
    ? 'Pre-Payment Logged (Verification Pending)'
    : 'Pay at Desk / Fee TBA (Confirmed Slot)';

  const resolvedPaymentMethod = anyPaidRequired
    ? input.paymentMethod
    : input.paymentMethod === 'Not Required'
    ? 'Desk Verification'
    : input.paymentMethod;
  const resolvedPaymentReference = hasPaidRef ? input.paymentReference : null;

  const recordsToInsert = [];
  const passResponses = [];

  resolvedEvents.forEach(({ entry, event }, idx) => {
    const registrationCode = generatePassCode('SRV27');
    const teamMembersClean = event.isTeam
      ? (entry.teamMembers || []).filter((m) => m.name.length >= 2)
      : [];
    const passFeeAmount = idx === 0 ? oneTimeFeeAmount : 0;
    const passPaymentStatus =
      idx === 0 || resolvedEvents.length === 1
        ? basePaymentStatus
        : `${basePaymentStatus} · Covered under One-Time Pass`;

    recordsToInsert.push({
      registrationCode,
      studentName: input.studentName,
      collegeName: input.collegeName,
      department: input.department,
      yearOfStudy: input.yearOfStudy,
      email: input.email,
      mobile: input.mobile,
      eventId: event.id,
      eventTitle: event.title,
      teamName: event.isTeam ? entry.teamName : null,
      teamMembers: teamMembersClean,
      paymentStatus: passPaymentStatus,
      paymentMethod: resolvedPaymentMethod,
      paymentReference: resolvedPaymentReference,
      feeAmount: passFeeAmount,
      createdAt,
      bundleCode,
    });

    passResponses.push({
      registrationCode,
      bundleCode,
      studentName: input.studentName,
      collegeName: input.collegeName,
      department: input.department,
      yearOfStudy: input.yearOfStudy,
      email: input.email,
      mobile: input.mobile,
      eventId: event.id,
      eventTitle: event.title,
      category: event.category,
      accent: event.accent,
      participationType: event.participationType,
      teamName: event.isTeam ? entry.teamName : null,
      teamMembers: teamMembersClean,
      teamCount: event.isTeam ? 1 + teamMembersClean.length : 1,
      paymentStatus: passPaymentStatus,
      paymentMethod: resolvedPaymentMethod,
      paymentReference: resolvedPaymentReference,
      feeAmount: oneTimeFeeAmount,
      feeDisplay: feeLabel,
      venue: event.venue,
      scheduleDay: event.scheduleDay,
      timeSlot: event.timeSlot,
      createdAt,
    });
  });

  try {
    await createRegistrationRecords(recordsToInsert);

    return res.status(201).json({
      ok: true,
      bundleCode,
      totalFeeAmount: oneTimeFeeAmount,
      feeDisplay: feeLabel,
      registration: passResponses[0],
      registrations: passResponses,
    });
  } catch (err) {
    if (
      err.code === 'DUPLICATE_EMAIL' ||
      err.code === 'DUPLICATE_MOBILE' ||
      err.code === 'DUPLICATE_CONSTRAINT'
    ) {
      return res.status(409).json({
        ok: false,
        code: 'DUPLICATE_REGISTRATION',
        eventId: err.eventId,
        field:
          err.code === 'DUPLICATE_EMAIL'
            ? 'email'
            : err.code === 'DUPLICATE_MOBILE'
            ? 'mobile'
            : undefined,
        message: err.message,
      });
    }

    console.error('[registration-error]', err);
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      message: 'Unable to complete registration right now. Please try again.',
    });
  }
});

app.post('/api/inquiries', writeLimiter, async (req, res) => {
  const parsed = inquirySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Please review the inquiry form fields.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const input = parsed.data;
  const referenceCode = generatePassCode('INQ27');
  const createdAt = new Date().toISOString();

  try {
    await createInquiryRecord({
      referenceCode,
      ...input,
      createdAt,
    });
    return res.status(201).json({
      ok: true,
      referenceCode,
      message: 'Inquiry logged with the SARVAM 2027 organizing desk.',
    });
  } catch (err) {
    console.error('[inquiry-error]', err);
    return res.status(500).json({
      ok: false,
      message: 'Failed to submit inquiry. Please retry.',
    });
  }
});

// ---------- Protected Admin Endpoints ----------

app.post('/api/admin/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: 'Enter a valid username and password.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const lockout = await checkLoginLockout(req.clientIp, parsed.data.username);
  if (lockout.locked) {
    res.setHeader('Retry-After', String(lockout.retryAfterSeconds));
    return res.status(429).json({
      ok: false,
      code: 'ACCOUNT_LOCKED',
      retryAfterSeconds: lockout.retryAfterSeconds,
      message: `Too many failed attempts. Login locked for ${Math.ceil(
        lockout.retryAfterSeconds / 60
      )} minute(s).`,
    });
  }

  const user = await authenticateAdmin(parsed.data.username, parsed.data.password);
  if (!user) {
    const failState = await recordLoginFailure(req.clientIp, parsed.data.username);
    await recordSecurityEvent({
      eventType: failState.locked ? 'BRUTE_FORCE_LOCK' : 'AUTH_FAILED',
      severity: failState.locked ? 'high' : 'low',
      ipAddress: req.clientIp,
      method: req.method,
      path: req.path,
      detail: failState.locked
        ? `Locked login after ${failState.failCount} failed attempts for user "${parsed.data.username}"`
        : `Failed login attempt (${failState.failCount}/5) for user "${parsed.data.username}"`,
      userAgent: req.headers['user-agent'] || '',
    });

    if (failState.locked) {
      res.setHeader('Retry-After', String(failState.retryAfterSeconds));
      return res.status(429).json({
        ok: false,
        code: 'ACCOUNT_LOCKED',
        retryAfterSeconds: failState.retryAfterSeconds,
        message: 'Too many invalid login attempts. Account temporarily locked for 15 minutes.',
      });
    }

    return res.status(401).json({
      ok: false,
      message: 'Invalid organizer credentials.',
    });
  }

  await clearLoginFailures(req.clientIp, parsed.data.username);
  const token = createSessionToken(user);
  const csrfToken = setSessionCookie(res, req, token);
  return res.json({ ok: true, user, csrfToken });
});

app.post('/api/admin/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/admin/me', async (req, res) => {
  const user = await getOptionalAdmin(req);
  if (!user) {
    return res.json({ ok: true, authenticated: false, user: null });
  }
  const cookies = parseCookies(req.headers.cookie);
  const csrfToken = cookies[CSRF_COOKIE_NAME] || setCsrfCookie(res, req);
  return res.json({ ok: true, authenticated: true, user, csrfToken });
});

app.post('/api/admin/change-password', requireAdmin, requireAdminCsrf, async (req, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: 'Please fix password fields.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const updatedUser = await changeAdminPassword(
    req.adminUser.username,
    parsed.data.currentPassword,
    parsed.data.newPassword
  );
  if (!updatedUser) {
    return res.status(400).json({
      ok: false,
      message: 'Current password is incorrect.',
      fieldErrors: { currentPassword: 'Current password is incorrect.' },
    });
  }

  const nextToken = createSessionToken(updatedUser);
  const csrfToken = setSessionCookie(res, req, nextToken);
  await recordSecurityEvent({
    eventType: 'PASSWORD_ROTATED',
    severity: 'low',
    ipAddress: req.clientIp,
    method: req.method,
    path: req.path,
    detail: `Organizer "${updatedUser.username}" rotated password (tokenVersion=${updatedUser.tokenVersion})`,
    userAgent: req.headers['user-agent'] || '',
  });

  return res.json({
    ok: true,
    csrfToken,
    message: 'Organizer password updated and prior sessions invalidated.',
  });
});

app.get('/api/admin/registrations', requireAdmin, async (req, res) => {
  const eventId = String(req.query.eventId || 'all').trim();
  const q = String(req.query.q || '').trim();
  const registrations = await listRegistrations({ eventId, q });
  res.json({ ok: true, registrations });
});

app.delete('/api/admin/registrations/:id', requireAdmin, requireAdminCsrf, async (req, res) => {
  const deleted = await deleteRegistrationById(req.params.id);
  if (!deleted) {
    return res.status(404).json({ ok: false, message: 'Registration record not found.' });
  }
  return res.json({ ok: true });
});

app.get('/api/admin/passes/verify/:code', requireAdmin, async (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  if (!/^SRV27-[A-Z0-9-]{4,24}$/.test(code)) {
    return res.status(400).json({
      ok: false,
      valid: false,
      message: 'Invalid SARVAM 2027 Pass Code format.',
    });
  }
  const registration = await getRegistrationByCode(code);
  if (!registration) {
    return res.status(404).json({
      ok: false,
      valid: false,
      message: `No registration found for pass code ${code}.`,
    });
  }
  return res.json({ ok: true, valid: true, registration });
});

app.post('/api/admin/passes/check-in', requireAdmin, requireAdminCsrf, async (req, res) => {
  const parsed = passCheckInSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: 'Provide a valid SARVAM 2027 Pass Code.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const result = await markRegistrationCheckedIn(
    parsed.data.registrationCode,
    req.adminUser.username
  );
  if (!result.found) {
    return res.status(404).json({
      ok: false,
      message: `Pass ${parsed.data.registrationCode} was not found.`,
    });
  }

  return res.json({
    ok: true,
    alreadyCheckedIn: result.alreadyCheckedIn,
    registration: result.registration,
    message: result.alreadyCheckedIn
      ? `Pass ${result.registration.registrationCode} was already checked in.`
      : `Pass ${result.registration.registrationCode} checked in successfully.`,
  });
});

app.get('/api/admin/inquiries', requireAdmin, async (_req, res) => {
  res.json({ ok: true, inquiries: await listInquiries() });
});

app.get('/api/admin/security-status', requireAdmin, async (_req, res) => {
  res.json({ ok: true, ...(await getSecurityOverview(40)) });
});

app.post('/api/admin/security/unblock', requireAdmin, requireAdminCsrf, async (req, res) => {
  const parsed = unblockIpSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: 'Provide a valid IP address to unblock.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }
  const removed = await unblockIpAddress(parsed.data.ipAddress);
  if (removed) {
    await recordSecurityEvent({
      eventType: 'IP_UNBLOCKED',
      severity: 'low',
      ipAddress: req.clientIp,
      method: req.method,
      path: req.path,
      detail: `Organizer unblocked IP ${parsed.data.ipAddress}`,
      userAgent: req.headers['user-agent'] || '',
    });
  }
  return res.json({
    ok: true,
    unblocked: removed,
    securityStatus: await getSecurityOverview(40),
  });
});

app.post('/api/admin/security/revoke-sessions', requireAdmin, requireAdminCsrf, async (req, res) => {
  const updatedUser = await revokeAdminSessions(req.adminUser.username);
  const nextToken = createSessionToken(updatedUser);
  const csrfToken = setSessionCookie(res, req, nextToken);

  await recordSecurityEvent({
    eventType: 'SESSIONS_REVOKED',
    severity: 'medium',
    ipAddress: req.clientIp,
    method: req.method,
    path: req.path,
    detail: `Organizer "${updatedUser.username}" revoked all other sessions (tokenVersion=${updatedUser.tokenVersion})`,
    userAgent: req.headers['user-agent'] || '',
  });

  return res.json({
    ok: true,
    csrfToken,
    message: 'All other organizer sessions have been revoked immediately.',
  });
});

app.get('/api/admin/lb-status', requireAdmin, (_req, res) => {
  res.json({
    ok: true,
    mode: process.env.VERCEL
      ? 'vercel-serverless'
      : process.env.CLUSTER_MODE === 'true'
      ? 'node-cluster'
      : 'single-worker',
    algorithm: process.env.CLUSTER_MODE === 'true' ? 'round_robin' : 'direct',
    totalRouted: null,
    workers: [
      {
        id: WORKER_ID,
        port: PORT,
        pid: process.pid,
        healthy: true,
        activeConnections: 1,
        totalHandled: null,
      },
    ],
  });
});

app.post('/api/admin/events', requireAdmin, requireAdminCsrf, async (req, res) => {
  const parsed = eventUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: 'Please correct the highlighted event fields.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const events = await getLiveEvents();
  const slug = createUniqueEventSlug(parsed.data.title, events);

  const newEvent = {
    id: slug,
    slug,
    imageKey: parsed.data.imageKey || 'technical-events',
    accent: parsed.data.accent || '#7938FF',
    ...parsed.data,
  };

  const nextEvents = [...events, newEvent];
  await setStoredContent('events', nextEvents);

  return res.status(201).json({ ok: true, event: newEvent, events: nextEvents });
});

app.put('/api/admin/events/:id', requireAdmin, requireAdminCsrf, async (req, res) => {
  const events = await getLiveEvents();
  const idx = events.findIndex((ev) => ev.id === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ ok: false, message: 'Event not found.' });
  }

  const parsed = eventUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: 'Please correct the highlighted event fields.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const existing = events[idx];
  const updatedEvent = {
    ...existing,
    ...parsed.data,
    id: existing.id,
    slug: existing.slug,
    imageKey: parsed.data.imageKey || existing.imageKey,
    accent: parsed.data.accent || existing.accent,
  };

  const nextEvents = [...events];
  nextEvents[idx] = updatedEvent;
  await setStoredContent('events', nextEvents);

  return res.json({ ok: true, event: updatedEvent, events: nextEvents });
});

app.delete('/api/admin/events/:id', requireAdmin, requireAdminCsrf, async (req, res) => {
  const events = await getLiveEvents();
  if (events.length <= 1) {
    return res.status(400).json({
      ok: false,
      message: 'At least one event must remain in the catalog.',
    });
  }

  const nextEvents = events.filter((ev) => ev.id !== req.params.id);
  if (nextEvents.length === events.length) {
    return res.status(404).json({ ok: false, message: 'Event not found.' });
  }

  await setStoredContent('events', nextEvents);
  return res.json({ ok: true, events: nextEvents });
});

app.put('/api/admin/schedule', requireAdmin, requireAdminCsrf, async (req, res) => {
  const parsed = scheduleUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      message: 'Please correct the schedule payload.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const saved = await setStoredContent('schedule', parsed.data);
  return res.json({ ok: true, schedule: saved });
});

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolvePublicBaseUrl(req) {
  if (process.env.PUBLIC_SITE_URL) {
    return process.env.PUBLIC_SITE_URL.replace(/\/+$/, '');
  }
  const host = req.get('host');
  return host ? `${req.protocol}://${host}` : 'https://sarvam2027.easacollege.com';
}

app.get('/sitemap.xml', async (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const staticPaths = [
    { path: '/', freq: 'daily', priority: '1.0' },
    { path: '/events', freq: 'daily', priority: '0.95' },
    { path: '/registration', freq: 'daily', priority: '0.95' },
    { path: '/about', freq: 'weekly', priority: '0.85' },
    { path: '/schedule', freq: 'daily', priority: '0.85' },
    { path: '/rules', freq: 'weekly', priority: '0.80' },
    { path: '/contact', freq: 'weekly', priority: '0.80' },
    { path: '/gallery', freq: 'weekly', priority: '0.75' },
    { path: '/sponsors', freq: 'weekly', priority: '0.75' },
  ];
  const liveEvents = await getLiveEvents();
  const eventPaths = liveEvents.map((ev) => ({
    path: `/events/${encodeURIComponent(ev.slug || ev.id)}`,
    freq: 'weekly',
    priority: '0.85',
  }));

  const urlsXml = [...staticPaths, ...eventPaths]
    .map(
      (u) =>
        `  <url><loc>${escapeXml(`${baseUrl}${u.path}`)}</loc><changefreq>${u.freq}</changefreq><priority>${u.priority}</priority></url>`
    )
    .join('\n');

  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  return res.send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`
  );
});

app.get('/llms.txt', async (req, res) => {
  const baseUrl = resolvePublicBaseUrl(req);
  const liveEvents = await getLiveEvents();
  const eventsSummary = liveEvents
    .map((ev) => `- ${ev.title} (${ev.category}, ${ev.participationType}) — ${baseUrl}/events/${ev.slug}`)
    .join('\n');

  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  return res.send(
    `# SARVAM 2027 — Intercollegiate Cultural Festival (Coimbatore, Tamil Nadu)\n\n` +
      `> Hosted by EASA College of Engineering and Technology (Autonomous), NH-47, Palakkad Main Road, Navakkarai, Coimbatore - 641105, Tamil Nadu, India (Geo: 10.8627, 76.8814).\n\n` +
      `## Official Links\n` +
      `- Home: ${baseUrl}/\n` +
      `- All Events: ${baseUrl}/events\n` +
      `- Online Registration & QR PDF Pass: ${baseUrl}/registration\n` +
      `- Festival Schedule: ${baseUrl}/schedule\n` +
      `- Rules & Eligibility: ${baseUrl}/rules\n` +
      `- Contact & Campus Map: ${baseUrl}/contact\n\n` +
      `## Active Competitions\n${eventsSummary}\n`
  );
});

if (!process.env.VERCEL && fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '7d', index: false }));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      return next();
    }
    return res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((_req, res) => {
  res.status(404).json({ ok: false, message: 'Resource not found.' });
});

// Zero-leakage global Express error handler
app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({
      ok: false,
      code: 'MALFORMED_JSON',
      message: 'Invalid JSON request payload.',
    });
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds maximum 64 KB limit.',
    });
  }
  console.error('[unhandled-error]', err);
  return res.status(500).json({
    ok: false,
    code: 'INTERNAL_ERROR',
    message: 'An unexpected error occurred.',
  });
});

if (!process.env.VERCEL && !process.env.SARVAM_NO_LISTEN) {
  await ensureServerBootstrapped();
  const server = app.listen(PORT, HOST, () => {
    console.log(
      `[SARVAM-27 API:${WORKER_ID}] Listening on http://${HOST}:${PORT} (pid ${process.pid})`
    );
  });

  server.headersTimeout = 10000;
  server.requestTimeout = 20000;
  server.keepAliveTimeout = 15000;

  function shutdownGracefully(signal) {
    console.log(`[SARVAM-27 API:${WORKER_ID}] Received ${signal}, draining connections...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  }

  process.on('SIGTERM', () => shutdownGracefully('SIGTERM'));
  process.on('SIGINT', () => shutdownGracefully('SIGINT'));
}

export default app;
