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
  claimOrderRetryAttempt,
  clearLoginFailures,
  createInquiryRecord,
  createPendingOrderBundle,
  deleteRegistrationById,
  ensureOrderBundleChildren,
  findOrderBundleByIdempotencyKey,
  finalizeVerifiedOrderPayment,
  getDbInfo,
  getOrderBundleByOrderId,
  getPublicStats,
  getRegistrationByCode,
  getSecurityOverview,
  getStoredContent,
  isDatabaseConfigError,
  isDatabaseConnectionError,
  isMissingTableError,
  isPermissionDeniedError,
  isUniqueConstraintError,
  listAdminPaymentsOverview,
  listInquiries,
  listPublicEventsWithAvailability,
  listRegistrations,
  markRegistrationCheckedIn,
  normalizeEmail,
  normalizeMobile,
  recordLoginFailure,
  recordSecurityEvent,
  revokeAdminSessions,
  revokeSupabaseOtherSessions,
  seedAdminIfEmpty,
  setStoredContent,
  syncEventsCatalogToDb,
  unblockIpAddress,
  updatePendingOrderCashfreeSession,
} from './db.js';
import {
  createCashfreeOrder,
  fetchCashfreeOrder,
  fetchCashfreeOrderPayments,
  getCashfreeConfig,
  summarizeCashfreePaymentMethod,
  verifyCashfreeWebhookSignature,
} from './cashfree.js';
import {
  CSRF_COOKIE_NAME,
  clearSessionCookie,
  createSessionToken,
  parseCookies,
  requireAdmin,
  resolveRequestAuth,
  setCsrfCookie,
  setSessionCookie,
} from './auth.js';
import {
  buildCheckoutOrderSchema,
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
  verifyOrderSchema,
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

const seedEventsById = new Map(defaultEventsCatalog.events.map((e) => [e.id, e]));

function mergeSeedPricingDefaults(storedEvents) {
  const list = Array.isArray(storedEvents) ? storedEvents : [];
  if (list.length === 0) return defaultEventsCatalog.events;
  const allUnpriced = list.every((ev) => ev.feeAmount === null || ev.feeAmount === undefined);
  return list.map((ev) => {
    const seedEv = seedEventsById.get(ev.id);
    return {
      ...ev,
      feeAmount:
        allUnpriced && seedEv
          ? seedEv.feeAmount
          : ev.feeAmount !== undefined
          ? ev.feeAmount
          : seedEv?.feeAmount ?? 0,
      feeDisplay:
        allUnpriced && seedEv
          ? seedEv.feeDisplay
          : ev.feeDisplay || (ev.feeAmount ? `₹${ev.feeAmount}` : '₹0'),
      paymentRequired:
        allUnpriced && seedEv ? Boolean(seedEv.paymentRequired) : Number(ev.feeAmount || 0) > 0,
      capacity: ev.capacity ?? seedEv?.capacity ?? 100,
      isActive: ev.isActive !== undefined ? Boolean(ev.isActive) : true,
    };
  });
}

let bootstrapPromise = null;
let bootstrapCompleted = false;
let lastSchemaWarnTime = 0;

export function ensureServerBootstrapped() {
  if (bootstrapCompleted) return Promise.resolve(true);
  if (!bootstrapPromise) {
    bootstrapPromise = (async () => {
      try {
        await seedAdminIfEmpty(
          process.env.ADMIN_USERNAME || 'admin',
          process.env.ADMIN_PASSWORD || 'sarvam2027admin'
        );
        const rawEvents = await getStoredContent('events', defaultEventsCatalog.events);
        const mergedEvents = mergeSeedPricingDefaults(rawEvents);
        if (JSON.stringify(rawEvents) !== JSON.stringify(mergedEvents)) {
          await setStoredContent('events', mergedEvents);
        }
        await syncEventsCatalogToDb(mergedEvents);
        await getStoredContent('schedule', defaultScheduleData);
        bootstrapCompleted = true;
        return true;
      } catch (err) {
        bootstrapPromise = null;
        if (isMissingTableError(err)) {
          const now = Date.now();
          if (now - lastSchemaWarnTime > 30000) {
            lastSchemaWarnTime = now;
            if (isPermissionDeniedError(err)) {
              console.warn(
                '\n[SARVAM-DB] Supabase permission denied (42501) for service_role. Run the GRANT statements in supabase/schema.sql in Supabase Dashboard -> SQL Editor.\n'
              );
            } else {
              console.warn(
                '\n[SARVAM-DB] Supabase tables not found (PGRST205). Run supabase/schema.sql in Supabase Dashboard -> SQL Editor (then reload schema cache).\n'
              );
            }
          }
          return false;
        }
        throw err;
      }
    })();
  }
  return bootstrapPromise;
}

async function getLiveEvents() {
  try {
    const stored = await getStoredContent('events', defaultEventsCatalog.events);
    const merged = mergeSeedPricingDefaults(stored);
    return await listPublicEventsWithAvailability(merged);
  } catch (err) {
    if (isMissingTableError(err)) {
      return defaultEventsCatalog.events.map((ev) => ({
        ...ev,
        confirmedCount: 0,
        slotsRemaining: Number(ev.capacity || 100),
      }));
    }
    throw err;
  }
}

async function getLiveEventsMap() {
  const events = await getLiveEvents();
  return new Map(events.map((ev) => [ev.id, ev]));
}

async function getLiveSchedule() {
  try {
    return await getStoredContent('schedule', defaultScheduleData);
  } catch (err) {
    if (isMissingTableError(err)) {
      return defaultScheduleData;
    }
    throw err;
  }
}

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(async (req, _res, next) => {
  if (
    req.path === '/api/health' ||
    req.path === '/api/health/live' ||
    req.path === '/api/health/ready'
  ) {
    return next();
  }
  try {
    await ensureServerBootstrapped();
    return next();
  } catch (err) {
    return next(err);
  }
});

app.use((_req, res, next) => {
  res.setHeader('X-Worker-Id', WORKER_ID);
  next();
});

function getSupabaseConnectSources() {
  const candidates = [process.env.SUPABASE_URL, process.env.VITE_SUPABASE_URL]
    .map((val) => String(val || '').trim())
    .filter(Boolean);
  const sources = new Set(["'self'"]);
  for (const rawUrl of candidates) {
    try {
      const parsed = new URL(rawUrl);
      sources.add(parsed.origin);
      if (parsed.protocol === 'https:') {
        sources.add(`wss://${parsed.host}`);
      } else if (parsed.protocol === 'http:') {
        sources.add(`ws://${parsed.host}`);
      }
    } catch {
      // Ignore malformed optional URL
    }
  }
  return Array.from(sources);
}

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
        scriptSrc: ["'self'", 'https://sdk.cashfree.com'],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: [
          "'self'",
          'data:',
          'blob:',
          'https://sdk.cashfree.com',
          'https://sandbox.cashfree.com',
          'https://payments.cashfree.com',
        ],
        connectSrc: [
          ...getSupabaseConnectSources(),
          'https://sdk.cashfree.com',
          'https://sandbox.cashfree.com',
          'https://api.cashfree.com',
          'https://payments.cashfree.com',
        ],
        frameSrc: [
          "'self'",
          'https://sdk.cashfree.com',
          'https://sandbox.cashfree.com',
          'https://api.cashfree.com',
          'https://payments.cashfree.com',
        ],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: [
          "'self'",
          'https://sandbox.cashfree.com',
          'https://api.cashfree.com',
          'https://payments.cashfree.com',
        ],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);

app.use((req, res, next) => {
  const isAdminUi =
    req.path === '/admin' || req.path.startsWith('/admin/') || req.path === '/login';
  res.setHeader(
    'Permissions-Policy',
    `${
      isAdminUi ? 'camera=(self)' : 'camera=()'
    }, microphone=(), geolocation=(), payment=(self "https://sdk.cashfree.com" "https://sandbox.cashfree.com" "https://api.cashfree.com" "https://payments.cashfree.com"), usb=()`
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
      'Content-Type, Authorization, X-CSRF-Token, X-Requested-With'
    );
  }

  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.use(
  express.json({
    limit: '64kb',
    strict: true,
    verify: (req, _res, buf) => {
      if (req.originalUrl?.split('?')[0] === '/api/payments/webhook') {
        req.rawBody = buf.toString('utf8');
      }
    },
  })
);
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

function buildPassResponseFromRecord(pass, eventsMap, totalAmount) {
  const ev = eventsMap.get(pass.eventId) || {};
  const teamCount = pass.teamName ? 1 + (pass.teamMembers?.length || 0) : 1;
  return {
    ...pass,
    category: ev.category || 'Competition',
    accent: ev.accent || '#7938FF',
    participationType: ev.participationType || 'Individual',
    teamCount,
    totalPaidAmount: totalAmount,
    feeDisplay: Number(pass.feeAmount) > 0 ? `₹${pass.feeAmount}` : ev.feeDisplay || '₹0',
    venue: ev.venue || 'EASA Campus Arena',
    scheduleDay: ev.scheduleDay || 'SARVAM 2027',
    timeSlot: ev.timeSlot || '',
  };
}

function buildVerifiedReceiptData(bundle) {
  if (!bundle?.order || bundle.order.paymentStatus !== 'PAID') return null;
  return {
    registrationId: bundle.order.registrationId,
    cashfreeOrderId: bundle.payment?.cashfreeOrderId || '',
    cashfreePaymentId: bundle.payment?.cashfreePaymentId || '',
    bankReference: bundle.payment?.bankReference || '',
    participantName: bundle.order.participantName,
    college: bundle.order.college,
    department: bundle.order.department,
    yearOfStudy: bundle.order.yearOfStudy,
    email: bundle.order.email,
    phone: bundle.order.phone,
    totalAmount: Number(bundle.order.totalAmount || bundle.payment?.amount || 0),
    currency: bundle.payment?.currency || 'INR',
    paymentMethod: bundle.payment?.paymentMethod || 'Cashfree Online',
    paymentStatus: 'PAID',
    registrationStatus: 'CONFIRMED',
    paidAt: bundle.payment?.paidAt || bundle.order.updatedAt,
    events: (bundle.events || []).map((e) => ({
      eventId: e.eventId,
      eventName: e.eventName,
      passCode: e.passCode,
      eventPrice: Number(e.eventPrice || 0),
    })),
  };
}

async function sendRegistrationConfirmationEmail(receipt) {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  const fromEmail = String(process.env.CONFIRMATION_FROM_EMAIL || '').trim();
  if (!apiKey || !fromEmail || !receipt?.email) return false;

  try {
    const eventLines = receipt.events
      .map((e) => `- ${e.eventName} (${e.passCode}): INR ${e.eventPrice}`)
      .join('\n');
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [receipt.email],
        subject: `SARVAM 2027 Confirmed Passes — ${receipt.registrationId}`,
        text:
          `Hi ${receipt.participantName},\n\n` +
          `Your registration (${receipt.registrationId}) for SARVAM 2027 at EASA College of Engineering and Technology is CONFIRMED.\n` +
          `Amount Paid: INR ${receipt.totalAmount} (Cashfree Order: ${receipt.cashfreeOrderId}, Ref: ${receipt.cashfreePaymentId})\n\n` +
          `Selected Events & Check-in Pass Codes:\n${eventLines}\n\nSee you at SARVAM 2027!`,
      }),
    });
    return true;
  } catch (err) {
    console.warn('[mail-notify-warn]', err?.message || err);
    return false;
  }
}

async function reconcileOrderWithCashfree(orderId, webhookPayload = null) {
  const eventsMap = await getLiveEventsMap();
  const bundle = await getOrderBundleByOrderId(orderId);
  if (!bundle) {
    return { found: false };
  }

  if (
    bundle.order.paymentStatus === 'PAID' &&
    bundle.order.registrationStatus === 'CONFIRMED' &&
    bundle.payment?.paymentStatus === 'PAID' &&
    bundle.passes.length > 0
  ) {
    return {
      found: true,
      verified: true,
      paymentStatus: 'PAID',
      registrationStatus: 'CONFIRMED',
      order: bundle.order,
      payment: bundle.payment,
      events: bundle.events,
      passes: bundle.passes.map((p) =>
        buildPassResponseFromRecord(p, eventsMap, bundle.order.totalAmount)
      ),
      receipt: buildVerifiedReceiptData(bundle),
    };
  }

  const cfOrder = await fetchCashfreeOrder(orderId);
  const cfPayments = await fetchCashfreeOrderPayments(orderId);

  const expectedAmount = Number(Number(bundle.payment.amount).toFixed(2));
  const cfAmount = Number(Number(cfOrder.order_amount || 0).toFixed(2));
  const cfCurrency = String(cfOrder.order_currency || '').toUpperCase();

  if (
    String(cfOrder.order_id) !== orderId ||
    cfCurrency !== 'INR' ||
    Math.abs(cfAmount - expectedAmount) > 0.01
  ) {
    await updatePendingOrderCashfreeSession({
      cashfreeOrderId: orderId,
      paymentStatus: 'FAILED',
      paymentMessage: 'Gateway order amount or currency mismatch detected.',
    });
    return {
      found: true,
      verified: false,
      paymentStatus: 'FAILED',
      registrationStatus: 'FAILED',
      message: 'Payment amount or currency verification mismatch.',
      order: bundle.order,
      payment: bundle.payment,
      events: bundle.events,
    };
  }

  const paidAttempt = cfPayments.find(
    (attempt) =>
      String(attempt.payment_status || '').toUpperCase() === 'SUCCESS' &&
      String(attempt.payment_currency || 'INR').toUpperCase() === 'INR' &&
      Math.abs(Number(attempt.payment_amount || cfAmount) - expectedAmount) <= 0.01
  );

  if (String(cfOrder.order_status || '').toUpperCase() === 'PAID' && paidAttempt) {
    const finalized = await finalizeVerifiedOrderPayment({
      cashfreeOrderId: orderId,
      cashfreePaymentId: String(paidAttempt.cf_payment_id || ''),
      paymentMethod: summarizeCashfreePaymentMethod(paidAttempt),
      bankReference: paidAttempt.bank_reference ? String(paidAttempt.bank_reference) : null,
      paymentMessage: paidAttempt.payment_message || 'Payment verified with Cashfree.',
      webhookPayload,
      paidAt: paidAttempt.payment_time || new Date().toISOString(),
      eventsMap,
    });

    const receipt = buildVerifiedReceiptData(finalized);
    if (!finalized.alreadyConfirmed && receipt) {
      sendRegistrationConfirmationEmail(receipt);
    }

    return {
      found: true,
      verified: true,
      paymentStatus: 'PAID',
      registrationStatus: 'CONFIRMED',
      order: finalized.order,
      payment: finalized.payment,
      events: finalized.events,
      passes: finalized.passes.map((p) =>
        buildPassResponseFromRecord(p, eventsMap, finalized.order.totalAmount)
      ),
      receipt,
    };
  }

  const sortedAttempts = [...cfPayments].sort(
    (a, b) => new Date(b.payment_time || 0).getTime() - new Date(a.payment_time || 0).getTime()
  );
  const latestAttempt = sortedAttempts[0];
  const cfOrderStatus = String(cfOrder.order_status || '').toUpperCase();
  const attemptStatus = String(latestAttempt?.payment_status || '').toUpperCase();

  let mappedStatus = 'PENDING';
  let mappedRegStatus = 'PENDING';
  let statusMessage = 'Payment is currently awaiting confirmation from Cashfree.';

  if (cfOrderStatus === 'EXPIRED' || cfOrderStatus === 'TERMINATED') {
    mappedStatus = 'EXPIRED';
    mappedRegStatus = 'CANCELLED';
    statusMessage = 'Payment session expired before completion. Please retry to start a new order.';
  } else if (attemptStatus === 'USER_DROPPED' || attemptStatus === 'CANCELLED') {
    mappedStatus = 'CANCELLED';
    mappedRegStatus = 'CANCELLED';
    statusMessage = 'Checkout was cancelled before completion. Your selected events are saved to retry.';
  } else if (attemptStatus === 'FAILED') {
    mappedStatus = 'FAILED';
    mappedRegStatus = 'FAILED';
    statusMessage =
      latestAttempt?.payment_message || 'Payment attempt failed. Please retry with another method.';
  }

  if (mappedStatus !== 'PENDING') {
    await updatePendingOrderCashfreeSession({
      cashfreeOrderId: orderId,
      paymentStatus: mappedStatus,
      paymentMessage: statusMessage,
    });
  }

  return {
    found: true,
    verified: false,
    paymentStatus: mappedStatus,
    registrationStatus: mappedRegStatus,
    message: statusMessage,
    order: { ...bundle.order, paymentStatus: mappedStatus, registrationStatus: mappedRegStatus },
    payment: { ...bundle.payment, paymentStatus: mappedStatus, paymentMessage: statusMessage },
    events: bundle.events,
  };
}

app.get('/api/payments/config', (_req, res) => {
  const cfg = getCashfreeConfig();
  res.json({
    ok: true,
    configured: cfg.configured,
    mode: cfg.mode,
    env: cfg.env,
    currency: 'INR',
  });
});

function generateCashfreeOrderId() {
  const uniqueSuffix = crypto.randomBytes(6).toString('hex').toUpperCase();
  return `SARVAM27-ORDER-${uniqueSuffix}`;
}

function assertExistingOrderMatchesRequest(existingBundle, input, resolvedEvents, totalAmount) {
  const sameEmail =
    normalizeEmail(existingBundle.order.email) === normalizeEmail(input.email);
  const samePhone =
    normalizeMobile(existingBundle.order.phone) === normalizeMobile(input.mobile);
  const sameAmount =
    Math.abs(Number(existingBundle.order.totalAmount) - Number(totalAmount)) <= 0.01;

  let sameEvents = true;
  if (Array.isArray(existingBundle.events) && existingBundle.events.length > 0) {
    const existingIds = existingBundle.events.map((e) => String(e.eventId)).sort();
    const requestedIds = resolvedEvents.map(({ event }) => String(event.id)).sort();
    sameEvents =
      existingIds.length === requestedIds.length &&
      existingIds.every((id, idx) => id === requestedIds[idx]);
  }

  if (!sameEmail || !samePhone || !sameAmount || !sameEvents) {
    const err = new Error(
      'This payment request key belongs to a different participant, event selection, or total amount. Please refresh and start a new payment.'
    );
    err.code = 'IDEMPOTENCY_CONFLICT';
    err.status = 409;
    throw err;
  }
}

function ensureSelectedEventsAvailable(resolvedEvents) {
  for (const { event } of resolvedEvents) {
    if (Number(event.slotsRemaining) <= 0) {
      const err = new Error(`${event.title} has reached its maximum registration capacity.`);
      err.code = 'EVENT_FULL';
      err.status = 409;
      err.eventId = event.id;
      throw err;
    }
  }
}

async function waitForConcurrentOrderReady(idempotencyKey) {
  const delays = [150, 250, 350, 500, 750, 1000];
  let latest = await findOrderBundleByIdempotencyKey(idempotencyKey);
  for (const delayMs of delays) {
    if (
      latest &&
      (latest.order.paymentStatus !== 'PENDING' ||
        (latest.events.length > 0 && latest.payment?.paymentSessionId))
    ) {
      return latest;
    }
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    latest = await findOrderBundleByIdempotencyKey(idempotencyKey);
  }
  return latest;
}

async function createCashfreeSessionForOrder({
  cashfreeOrderId,
  registrationId,
  input,
  orderEvents,
  totalAmount,
  req,
}) {
  const frontendUrl = resolveCheckoutFrontendUrl(req);
  const backendUrl = resolveCheckoutBackendUrl(req);
  const customerDigits = input.mobile.replace(/\D/g, '').slice(-10);
  const expiryIso = new Date(Date.now() + 20 * 60 * 1000).toISOString();

  let cfResp;
  try {
    cfResp = await createCashfreeOrder({
      orderId: cashfreeOrderId,
      orderAmount: totalAmount,
      orderCurrency: 'INR',
      customerDetails: {
        customerId: `CUST_${crypto
          .createHash('sha1')
          .update(`${input.email}:${customerDigits}`)
          .digest('hex')
          .slice(0, 16)
          .toUpperCase()}`,
        customerName: input.studentName,
        customerEmail: input.email,
        customerPhone: customerDigits,
      },
      returnUrl: `${frontendUrl}/registration?order_id={order_id}`,
      notifyUrl: `${backendUrl}/api/payments/webhook`,
      orderNote: `SARVAM 2027 (${orderEvents.length} event${
        orderEvents.length > 1 ? 's' : ''
      }) · ${registrationId}`,
      orderExpiryTime: expiryIso,
      orderTags: {
        registration_id: registrationId,
        events_count: String(orderEvents.length),
      },
    });
  } catch (cfErr) {
    await updatePendingOrderCashfreeSession({
      cashfreeOrderId,
      paymentStatus: 'FAILED',
      paymentMessage: cfErr.message || 'Cashfree order creation rejected.',
    });
    throw cfErr;
  }

  await updatePendingOrderCashfreeSession({
    cashfreeOrderId,
    cfOrderId: cfResp.cf_order_id ? String(cfResp.cf_order_id) : null,
    paymentSessionId: cfResp.payment_session_id,
    paymentStatus: 'PENDING',
  });

  return {
    paymentSessionId: cfResp.payment_session_id,
    expiresAt: cfResp.order_expiry_time || expiryIso,
  };
}

function buildAlreadyPaidOrderResponse(bundle, eventsMap, mode) {
  return {
    ok: true,
    reused: true,
    alreadyPaid: true,
    verified: true,
    paymentStatus: 'PAID',
    registrationStatus: 'CONFIRMED',
    orderId: bundle.payment?.cashfreeOrderId || '',
    registrationId: bundle.order.registrationId,
    amount: bundle.order.totalAmount,
    currency: 'INR',
    mode,
    message: 'Payment for this registration has already been completed and verified.',
    passes: (bundle.passes || []).map((p) =>
      buildPassResponseFromRecord(p, eventsMap, bundle.order.totalAmount)
    ),
    receipt: buildVerifiedReceiptData(bundle),
  };
}

async function resolveExistingOrderSession(
  initialBundle,
  { input, resolvedEvents, orderEvents, totalAmount, cleanIdempotencyKey, req, eventsMap },
  depth = 0
) {
  const cfg = getCashfreeConfig();
  let bundle = initialBundle;
  assertExistingOrderMatchesRequest(bundle, input, resolvedEvents, totalAmount);

  // 1. Never create another payment for an already paid/confirmed registration
  if (
    bundle.order.paymentStatus === 'PAID' ||
    bundle.order.registrationStatus === 'CONFIRMED'
  ) {
    if (
      (!bundle.passes || bundle.passes.length === 0) &&
      bundle.payment?.cashfreeOrderId &&
      cfg.configured
    ) {
      const reconciled = await reconcileOrderWithCashfree(bundle.payment.cashfreeOrderId);
      if (reconciled.verified) {
        return {
          statusCode: 200,
          body: {
            ok: true,
            reused: true,
            alreadyPaid: true,
            verified: true,
            paymentStatus: 'PAID',
            registrationStatus: 'CONFIRMED',
            orderId: bundle.payment.cashfreeOrderId,
            registrationId: reconciled.order.registrationId,
            amount: reconciled.order.totalAmount,
            currency: 'INR',
            mode: cfg.mode,
            message: 'Payment for this registration has already been completed and verified.',
            passes: reconciled.passes,
            receipt: reconciled.receipt,
          },
        };
      }
    }
    return {
      statusCode: 200,
      body: buildAlreadyPaidOrderResponse(bundle, eventsMap, cfg.mode),
    };
  }

  let verifiedCashfreeOrderId = '';

  // 2. Pending order: recover incomplete rows or verify Cashfree status before reusing/retrying
  if (bundle.order.paymentStatus === 'PENDING') {
    if (bundle.events.length === 0 || !bundle.payment) {
      await ensureOrderBundleChildren({
        registrationId: bundle.order.registrationId,
        events: bundle.events.length === 0 ? orderEvents : [],
        payment: !bundle.payment
          ? { cashfreeOrderId: generateCashfreeOrderId(), amount: totalAmount }
          : null,
      });
      bundle = await findOrderBundleByIdempotencyKey(cleanIdempotencyKey);
      assertExistingOrderMatchesRequest(bundle, input, resolvedEvents, totalAmount);
    }

    const pay = bundle.payment;
    if (cfg.configured && pay?.cashfreeOrderId) {
      verifiedCashfreeOrderId = pay.cashfreeOrderId;
      let cfOrder = null;
      let cfNotFound = false;
      try {
        cfOrder = await fetchCashfreeOrder(pay.cashfreeOrderId);
      } catch (cfErr) {
        if (cfErr.status === 404) {
          cfNotFound = true;
        } else {
          throw cfErr;
        }
      }

      if (cfOrder) {
        const cfStatus = String(cfOrder.order_status || '').toUpperCase();
        if (cfStatus === 'PAID') {
          const reconciled = await reconcileOrderWithCashfree(pay.cashfreeOrderId);
          if (reconciled.verified) {
            return {
              statusCode: 200,
              body: {
                ok: true,
                reused: true,
                alreadyPaid: true,
                verified: true,
                paymentStatus: 'PAID',
                registrationStatus: 'CONFIRMED',
                orderId: pay.cashfreeOrderId,
                registrationId: reconciled.order.registrationId,
                amount: reconciled.order.totalAmount,
                currency: 'INR',
                mode: cfg.mode,
                message: 'Payment for this registration has already been completed and verified.',
                passes: reconciled.passes,
                receipt: reconciled.receipt,
              },
            };
          }
        }

        const expiryTimeMs = cfOrder.order_expiry_time
          ? new Date(cfOrder.order_expiry_time).getTime()
          : null;
        const isExpiredOnGateway =
          cfStatus === 'EXPIRED' ||
          cfStatus === 'TERMINATED' ||
          (Number.isFinite(expiryTimeMs) && expiryTimeMs <= Date.now() + 30_000);

        if (isExpiredOnGateway) {
          await updatePendingOrderCashfreeSession({
            cashfreeOrderId: pay.cashfreeOrderId,
            paymentStatus: 'EXPIRED',
            paymentMessage: 'Previous Cashfree payment session expired.',
          });
          bundle = await findOrderBundleByIdempotencyKey(cleanIdempotencyKey);
        } else if (cfStatus === 'ACTIVE') {
          const cfPayments = await fetchCashfreeOrderPayments(pay.cashfreeOrderId);
          const expectedAmt = Number(Number(totalAmount).toFixed(2));
          const hasSuccessAttempt = cfPayments.some(
            (attempt) =>
              String(attempt.payment_status || '').toUpperCase() === 'SUCCESS' &&
              String(attempt.payment_currency || 'INR').toUpperCase() === 'INR' &&
              Math.abs(Number(attempt.payment_amount || cfOrder.order_amount || 0) - expectedAmt) <=
                0.01
          );
          if (hasSuccessAttempt) {
            const reconciled = await reconcileOrderWithCashfree(pay.cashfreeOrderId);
            if (reconciled.verified) {
              return {
                statusCode: 200,
                body: {
                  ok: true,
                  reused: true,
                  alreadyPaid: true,
                  verified: true,
                  paymentStatus: 'PAID',
                  registrationStatus: 'CONFIRMED',
                  orderId: pay.cashfreeOrderId,
                  registrationId: reconciled.order.registrationId,
                  amount: reconciled.order.totalAmount,
                  currency: 'INR',
                  mode: cfg.mode,
                  message: 'Payment for this registration has already been completed and verified.',
                  passes: reconciled.passes,
                  receipt: reconciled.receipt,
                },
              };
            }
          }

          const sortedAttempts = [...cfPayments].sort(
            (a, b) => new Date(b.payment_time || 0).getTime() - new Date(a.payment_time || 0).getTime()
          );
          const latestAttemptStatus = String(
            sortedAttempts[0]?.payment_status || ''
          ).toUpperCase();

          if (
            latestAttemptStatus === 'FAILED' ||
            latestAttemptStatus === 'USER_DROPPED' ||
            latestAttemptStatus === 'CANCELLED'
          ) {
            const nextStatus = latestAttemptStatus === 'FAILED' ? 'FAILED' : 'CANCELLED';
            await updatePendingOrderCashfreeSession({
              cashfreeOrderId: pay.cashfreeOrderId,
              paymentStatus: nextStatus,
              paymentMessage:
                sortedAttempts[0]?.payment_message ||
                (nextStatus === 'CANCELLED'
                  ? 'Previous checkout was cancelled.'
                  : 'Previous payment attempt failed.'),
            });
            bundle = await findOrderBundleByIdempotencyKey(cleanIdempotencyKey);
          } else {
            const sessionToReuse = pay.paymentSessionId || cfOrder.payment_session_id;
            if (sessionToReuse) {
              if (!pay.paymentSessionId && cfOrder.payment_session_id) {
                await updatePendingOrderCashfreeSession({
                  cashfreeOrderId: pay.cashfreeOrderId,
                  cfOrderId: cfOrder.cf_order_id ? String(cfOrder.cf_order_id) : null,
                  paymentSessionId: cfOrder.payment_session_id,
                  paymentStatus: 'PENDING',
                });
              }
              return {
                statusCode: 200,
                body: {
                  ok: true,
                  reused: true,
                  recovered: !pay.paymentSessionId,
                  orderId: pay.cashfreeOrderId,
                  registrationId: bundle.order.registrationId,
                  paymentSessionId: sessionToReuse,
                  amount: bundle.order.totalAmount,
                  currency: 'INR',
                  mode: cfg.mode,
                  ...(cfOrder.order_expiry_time ? { expiresAt: cfOrder.order_expiry_time } : {}),
                },
              };
            }
          }
        }
      }

      // Incomplete order recovery: DB record exists without Cashfree order
      if (cfNotFound) {
        if (!pay.paymentSessionId) {
          ensureSelectedEventsAvailable(resolvedEvents);
          const dup = await checkDuplicateRegistration({
            email: input.email,
            mobile: input.mobile,
            eventIds: resolvedEvents.map(({ event }) => event.id),
          });
          if (dup.duplicate) {
            const matched = resolvedEvents.find(({ event }) => event.id === dup.eventId);
            const err = new Error(
              dup.field === 'email'
                ? `This email address is already registered for ${matched?.event?.title || dup.eventId}.`
                : `This mobile number is already registered for ${matched?.event?.title || dup.eventId}.`
            );
            err.code = dup.field === 'email' ? 'DUPLICATE_EMAIL' : 'DUPLICATE_MOBILE';
            err.eventId = dup.eventId;
            throw err;
          }

          const cfSession = await createCashfreeSessionForOrder({
            cashfreeOrderId: pay.cashfreeOrderId,
            registrationId: bundle.order.registrationId,
            input,
            orderEvents,
            totalAmount,
            req,
          });
          return {
            statusCode: 201,
            body: {
              ok: true,
              reused: false,
              recovered: true,
              orderId: pay.cashfreeOrderId,
              registrationId: bundle.order.registrationId,
              paymentSessionId: cfSession.paymentSessionId,
              amount: totalAmount,
              currency: 'INR',
              mode: cfg.mode,
              expiresAt: cfSession.expiresAt,
            },
          };
        }

        await updatePendingOrderCashfreeSession({
          cashfreeOrderId: pay.cashfreeOrderId,
          paymentStatus: 'EXPIRED',
          paymentMessage: 'Previous Cashfree order was not found on gateway.',
        });
        bundle = await findOrderBundleByIdempotencyKey(cleanIdempotencyKey);
      }
    } else if (pay?.paymentSessionId) {
      return {
        statusCode: 200,
        body: {
          ok: true,
          reused: true,
          orderId: pay.cashfreeOrderId,
          registrationId: bundle.order.registrationId,
          paymentSessionId: pay.paymentSessionId,
          amount: bundle.order.totalAmount,
          currency: 'INR',
          mode: cfg.mode,
        },
      };
    }
  }

  // 3. Safe retry for FAILED / CANCELLED / EXPIRED orders (reuses registration_orders row, adds new payment attempt)
  if (['FAILED', 'CANCELLED', 'EXPIRED'].includes(bundle.order.paymentStatus)) {
    if (
      cfg.configured &&
      bundle.payment?.cashfreeOrderId &&
      bundle.payment.cashfreeOrderId !== verifiedCashfreeOrderId
    ) {
      try {
        const cfOrder = await fetchCashfreeOrder(bundle.payment.cashfreeOrderId);
        if (String(cfOrder.order_status || '').toUpperCase() === 'PAID') {
          const reconciled = await reconcileOrderWithCashfree(bundle.payment.cashfreeOrderId);
          if (reconciled.verified) {
            return {
              statusCode: 200,
              body: {
                ok: true,
                reused: true,
                alreadyPaid: true,
                verified: true,
                paymentStatus: 'PAID',
                registrationStatus: 'CONFIRMED',
                orderId: bundle.payment.cashfreeOrderId,
                registrationId: reconciled.order.registrationId,
                amount: reconciled.order.totalAmount,
                currency: 'INR',
                mode: cfg.mode,
                message: 'Payment for this registration has already been completed and verified.',
                passes: reconciled.passes,
                receipt: reconciled.receipt,
              },
            };
          }
        }
      } catch (cfErr) {
        if (cfErr.status !== 404 && cfErr.code !== 'CASHFREE_NOT_CONFIGURED') {
          throw cfErr;
        }
      }
    }

    ensureSelectedEventsAvailable(resolvedEvents);
    const dup = await checkDuplicateRegistration({
      email: input.email,
      mobile: input.mobile,
      eventIds: resolvedEvents.map(({ event }) => event.id),
    });
    if (dup.duplicate) {
      const matched = resolvedEvents.find(({ event }) => event.id === dup.eventId);
      const err = new Error(
        dup.field === 'email'
          ? `This email address is already registered for ${matched?.event?.title || dup.eventId}.`
          : `This mobile number is already registered for ${matched?.event?.title || dup.eventId}.`
      );
      err.code = dup.field === 'email' ? 'DUPLICATE_EMAIL' : 'DUPLICATE_MOBILE';
      err.eventId = dup.eventId;
      throw err;
    }

    const retryCashfreeOrderId = generateCashfreeOrderId();
    const { claimed } = await claimOrderRetryAttempt({
      registrationId: bundle.order.registrationId,
      cashfreeOrderId: retryCashfreeOrderId,
      amount: totalAmount,
    });

    if (!claimed) {
      if (depth >= 2) {
        const err = new Error('Concurrent payment attempt is still in progress. Please try again in a moment.');
        err.code = 'PAYMENT_IN_PROGRESS';
        err.status = 409;
        throw err;
      }
      const latestBundle = await waitForConcurrentOrderReady(cleanIdempotencyKey);
      if (latestBundle) {
        return resolveExistingOrderSession(
          latestBundle,
          { input, resolvedEvents, orderEvents, totalAmount, cleanIdempotencyKey, req, eventsMap },
          depth + 1
        );
      }
    }

    const cfSession = await createCashfreeSessionForOrder({
      cashfreeOrderId: retryCashfreeOrderId,
      registrationId: bundle.order.registrationId,
      input,
      orderEvents,
      totalAmount,
      req,
    });

    return {
      statusCode: 201,
      body: {
        ok: true,
        reused: false,
        retried: true,
        orderId: retryCashfreeOrderId,
        registrationId: bundle.order.registrationId,
        paymentSessionId: cfSession.paymentSessionId,
        amount: totalAmount,
        currency: 'INR',
        mode: cfg.mode,
        expiresAt: cfSession.expiresAt,
      },
    };
  }

  // Fallback: if Cashfree is not configured and order is still PENDING without session
  const cfSession = await createCashfreeSessionForOrder({
    cashfreeOrderId: bundle.payment?.cashfreeOrderId || generateCashfreeOrderId(),
    registrationId: bundle.order.registrationId,
    input,
    orderEvents,
    totalAmount,
    req,
  });
  return {
    statusCode: 201,
    body: {
      ok: true,
      reused: false,
      recovered: true,
      orderId: bundle.payment?.cashfreeOrderId,
      registrationId: bundle.order.registrationId,
      paymentSessionId: cfSession.paymentSessionId,
      amount: totalAmount,
      currency: 'INR',
      mode: cfg.mode,
      expiresAt: cfSession.expiresAt,
    },
  };
}

app.post('/api/payments/create-order', writeLimiter, async (req, res) => {
  const eventsMap = await getLiveEventsMap();
  const orderSchema = buildCheckoutOrderSchema(eventsMap);
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Please correct the highlighted registration fields.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  const input = parsed.data;
  const resolvedEvents = input.events.map((entry) => ({
    entry,
    event: eventsMap.get(entry.eventId),
  }));

  // Independent server-side INR sum calculation (never trust frontend amounts!)
  const totalAmount = Number(
    resolvedEvents.reduce((sum, { event }) => sum + Number(event.feeAmount || 0), 0).toFixed(2)
  );
  if (!(totalAmount > 0)) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_AMOUNT',
      message: 'Select at least one paid event to proceed with checkout.',
    });
  }

  const cleanIdempotencyKey =
    input.idempotencyKey ||
    crypto
      .createHash('sha256')
      .update(
        JSON.stringify({
          e: input.email.trim().toLowerCase(),
          m: input.mobile.replace(/\D/g, '').slice(-10),
          ids: resolvedEvents.map(({ event }) => event.id).sort(),
          amt: totalAmount,
          bucket: Math.floor(Date.now() / (5 * 60 * 1000)),
        })
      )
      .digest('hex');

  const orderEvents = resolvedEvents.map(({ entry, event }) => {
    const teamMembersClean = event.isTeam
      ? (entry.teamMembers || []).filter((m) => m.name.length >= 2)
      : [];
    return {
      passCode: generatePassCode('SRV27'),
      eventId: event.id,
      eventName: event.title,
      eventPrice: Number(event.feeAmount),
      teamDetails: {
        teamName: event.isTeam ? entry.teamName || '' : '',
        teamMembers: teamMembersClean,
      },
    };
  });

  try {
    // 1. Check for an existing order by idempotency key BEFORE inserting
    const existingBundle = await findOrderBundleByIdempotencyKey(cleanIdempotencyKey);
    if (existingBundle) {
      const outcome = await resolveExistingOrderSession(existingBundle, {
        input,
        resolvedEvents,
        orderEvents,
        totalAmount,
        cleanIdempotencyKey,
        req,
        eventsMap,
      });
      return res.status(outcome.statusCode).json(outcome.body);
    }

    // 2. Capacity check on every selected event using live DB slot counts
    ensureSelectedEventsAvailable(resolvedEvents);

    const registrationId = generatePassCode('SARVAM27-REG');
    const cashfreeOrderId = generateCashfreeOrderId();

    const createResult = await createPendingOrderBundle({
      order: {
        registrationId,
        participantName: input.studentName,
        email: input.email,
        phone: input.mobile,
        college: input.collegeName,
        department: input.department,
        yearOfStudy: input.yearOfStudy,
        totalAmount,
        idempotencyKey: cleanIdempotencyKey,
      },
      events: orderEvents,
      payment: {
        cashfreeOrderId,
        amount: totalAmount,
      },
    });

    // 3. Concurrency-safe 23505 / ON CONFLICT recovery: retrieve existing order and resolve it
    if (createResult?.conflict) {
      const concurrentBundle = await waitForConcurrentOrderReady(cleanIdempotencyKey);
      if (!concurrentBundle) {
        return res.status(409).json({
          ok: false,
          code: 'PAYMENT_IN_PROGRESS',
          message: 'A payment order for this request is already being initialized. Please try again in a moment.',
        });
      }
      const outcome = await resolveExistingOrderSession(concurrentBundle, {
        input,
        resolvedEvents,
        orderEvents,
        totalAmount,
        cleanIdempotencyKey,
        req,
        eventsMap,
      });
      return res.status(outcome.statusCode).json(outcome.body);
    }

    const cfSession = await createCashfreeSessionForOrder({
      cashfreeOrderId,
      registrationId,
      input,
      orderEvents,
      totalAmount,
      req,
    });

    const cfg = getCashfreeConfig();
    return res.status(201).json({
      ok: true,
      reused: false,
      orderId: cashfreeOrderId,
      registrationId,
      paymentSessionId: cfSession.paymentSessionId,
      amount: totalAmount,
      currency: 'INR',
      mode: cfg.mode,
      expiresAt: cfSession.expiresAt,
    });
  } catch (err) {
    // Defense-in-depth: handle any unexpected 23505 unique constraint error gracefully
    if (isUniqueConstraintError(err)) {
      try {
        const fallbackBundle = await waitForConcurrentOrderReady(cleanIdempotencyKey);
        if (fallbackBundle) {
          const outcome = await resolveExistingOrderSession(fallbackBundle, {
            input,
            resolvedEvents,
            orderEvents,
            totalAmount,
            cleanIdempotencyKey,
            req,
            eventsMap,
          });
          return res.status(outcome.statusCode).json(outcome.body);
        }
      } catch (recoveryErr) {
        if (recoveryErr.status) {
          return res.status(recoveryErr.status).json({
            ok: false,
            code: recoveryErr.code || 'IDEMPOTENCY_CONFLICT',
            message: recoveryErr.message,
          });
        }
        console.error('[payment-create-order-recovery-error]', recoveryErr);
      }
      return res.status(409).json({
        ok: false,
        code: 'PAYMENT_IN_PROGRESS',
        message: 'A payment attempt with this key already exists. Please wait a moment and retry.',
      });
    }
    if (
      err.code === 'EVENT_FULL' ||
      err.code === 'IDEMPOTENCY_CONFLICT' ||
      err.code === 'PAYMENT_IN_PROGRESS'
    ) {
      return res.status(err.status || 409).json({
        ok: false,
        code: err.code,
        ...(err.eventId ? { eventId: err.eventId } : {}),
        message: err.message,
      });
    }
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
    if (err.code === 'CASHFREE_NOT_CONFIGURED' || err.code === 'CASHFREE_ORDER_ERROR') {
      return res.status(err.status || 502).json({
        ok: false,
        code: err.code,
        message: err.message,
      });
    }
    if (isMissingTableError(err)) {
      return res.status(503).json({
        ok: false,
        code: isPermissionDeniedError(err) ? 'DB_PERMISSION_DENIED' : 'DB_SCHEMA_NOT_READY',
        message: isPermissionDeniedError(err)
          ? 'Supabase role lacks table permissions (42501). Run the GRANT statements from supabase/schema.sql in Supabase SQL Editor.'
          : 'Database tables are not created yet. Run supabase/schema.sql in Supabase Dashboard -> SQL Editor.',
      });
    }
    console.error('[payment-create-order-error]', err);
    return res.status(500).json({
      ok: false,
      code: 'INTERNAL_ERROR',
      message: 'Unable to initialize Cashfree payment order. Please try again.',
    });
  }
});

app.post('/api/payments/verify', checkLimiter, async (req, res) => {
  const parsed = verifyOrderSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'Provide a valid Cashfree Order ID.',
      fieldErrors: formatZodErrors(parsed.error),
    });
  }

  try {
    const result = await reconcileOrderWithCashfree(parsed.data.orderId);
    if (!result.found) {
      return res.status(404).json({
        ok: false,
        code: 'ORDER_NOT_FOUND',
        message: 'Payment order not found.',
      });
    }

    return res.json({
      ok: true,
      verified: result.verified,
      paymentStatus: result.paymentStatus,
      registrationStatus: result.registrationStatus,
      message: result.message || 'Payment verified.',
      orderId: parsed.data.orderId,
      registrationId: result.order.registrationId,
      amount: result.order.totalAmount,
      currency: 'INR',
      ...(result.verified
        ? {
            passes: result.passes,
            receipt: result.receipt,
          }
        : {}),
    });
  } catch (err) {
    console.error('[payment-verify-error]', err);
    return res.status(err.status || 502).json({
      ok: false,
      code: err.code || 'PAYMENT_VERIFY_FAILED',
      message: err.message || 'Unable to verify payment status with Cashfree.',
    });
  }
});

app.get('/api/payments/status/:orderId', checkLimiter, async (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  const parsed = verifyOrderSchema.safeParse({ orderId });
  if (!parsed.success) {
    return res.status(400).json({
      ok: false,
      code: 'INVALID_ORDER_ID',
      message: 'Invalid payment order ID format.',
    });
  }

  try {
    const bundle = await getOrderBundleByOrderId(orderId);
    if (!bundle) {
      return res.status(404).json({
        ok: false,
        code: 'ORDER_NOT_FOUND',
        message: 'Payment order not found.',
      });
    }

    const cfg = getCashfreeConfig();
    if (
      bundle.order.paymentStatus === 'PENDING' &&
      bundle.payment?.paymentStatus === 'PENDING' &&
      cfg.configured
    ) {
      const reconciled = await reconcileOrderWithCashfree(orderId);
      return res.json({
        ok: true,
        verified: reconciled.verified,
        orderId,
        registrationId: reconciled.order.registrationId,
        paymentStatus: reconciled.paymentStatus,
        registrationStatus: reconciled.registrationStatus,
        amount: reconciled.order.totalAmount,
        currency: 'INR',
        message: reconciled.message || '',
        ...(reconciled.verified
          ? {
              passes: reconciled.passes,
              receipt: reconciled.receipt,
            }
          : {}),
      });
    }

    const eventsMap = await getLiveEventsMap();
    const isPaid =
      bundle.order.paymentStatus === 'PAID' &&
      bundle.order.registrationStatus === 'CONFIRMED' &&
      bundle.payment?.paymentStatus === 'PAID';

    return res.json({
      ok: true,
      verified: isPaid,
      orderId,
      registrationId: bundle.order.registrationId,
      paymentStatus: bundle.order.paymentStatus,
      registrationStatus: bundle.order.registrationStatus,
      amount: bundle.order.totalAmount,
      currency: 'INR',
      message: bundle.payment?.paymentMessage || '',
      ...(isPaid
        ? {
            passes: bundle.passes.map((p) =>
              buildPassResponseFromRecord(p, eventsMap, bundle.order.totalAmount)
            ),
            receipt: buildVerifiedReceiptData(bundle),
          }
        : {}),
    });
  } catch (err) {
    console.error('[payment-status-error]', err);
    return res.status(500).json({
      ok: false,
      code: 'PAYMENT_STATUS_ERROR',
      message: 'Unable to retrieve payment status right now.',
    });
  }
});

app.post('/api/payments/webhook', async (req, res) => {
  const timestamp = req.headers['x-webhook-timestamp'];
  const signature = req.headers['x-webhook-signature'];
  const rawBody = typeof req.rawBody === 'string' ? req.rawBody : JSON.stringify(req.body || {});

  const sigCheck = verifyCashfreeWebhookSignature({
    rawBody,
    timestamp,
    signature,
  });

  if (!sigCheck.valid) {
    await recordSecurityEvent({
      eventType: 'WEBHOOK_SIGNATURE_INVALID',
      severity: 'high',
      ipAddress: req.clientIp || 'unknown',
      method: req.method,
      path: req.path,
      detail: `Rejected Cashfree webhook (${sigCheck.reason})`,
      userAgent: req.headers['user-agent'] || '',
    });
    return res.status(401).json({
      ok: false,
      code: 'INVALID_WEBHOOK_SIGNATURE',
      message: 'Invalid Cashfree webhook signature.',
    });
  }

  try {
    const payload = req.body || {};
    const orderId = String(payload?.data?.order?.order_id || '').trim();
    if (!orderId) {
      return res.status(200).json({ ok: true, received: true, ignored: true });
    }

    const bundle = await getOrderBundleByOrderId(orderId);
    if (!bundle) {
      return res.status(200).json({ ok: true, received: true, unknownOrder: true });
    }

    const eventType = String(payload.type || '').toUpperCase();
    const webhookPayment = payload?.data?.payment || {};
    const webhookOrder = payload?.data?.order || {};

    if (
      eventType === 'PAYMENT_SUCCESS_WEBHOOK' &&
      String(webhookPayment.payment_status || '').toUpperCase() === 'SUCCESS'
    ) {
      const expectedAmt = Number(Number(bundle.payment.amount).toFixed(2));
      const paidAmt = Number(Number(webhookOrder.order_amount || webhookPayment.payment_amount || 0).toFixed(2));
      const curr = String(webhookOrder.order_currency || webhookPayment.payment_currency || 'INR').toUpperCase();

      if (curr === 'INR' && Math.abs(paidAmt - expectedAmt) <= 0.01) {
        const eventsMap = await getLiveEventsMap();
        const finalized = await finalizeVerifiedOrderPayment({
          cashfreeOrderId: orderId,
          cashfreePaymentId: String(webhookPayment.cf_payment_id || ''),
          paymentMethod: summarizeCashfreePaymentMethod(webhookPayment),
          bankReference: webhookPayment.bank_reference ? String(webhookPayment.bank_reference) : null,
          paymentMessage: webhookPayment.payment_message || 'Verified via Cashfree webhook.',
          webhookPayload: payload,
          paidAt: webhookPayment.payment_time || payload.event_time || new Date().toISOString(),
          eventsMap,
        });
        const receipt = buildVerifiedReceiptData(finalized);
        if (!finalized.alreadyConfirmed && receipt) {
          sendRegistrationConfirmationEmail(receipt);
        }
      }
    } else if (eventType === 'PAYMENT_FAILED_WEBHOOK' || eventType === 'PAYMENT_USER_DROPPED_WEBHOOK') {
      if (bundle.order.paymentStatus !== 'PAID') {
        const nextStatus =
          eventType === 'PAYMENT_USER_DROPPED_WEBHOOK' ? 'CANCELLED' : 'FAILED';
        await updatePendingOrderCashfreeSession({
          cashfreeOrderId: orderId,
          paymentStatus: nextStatus,
          paymentMessage:
            webhookPayment.payment_message ||
            (nextStatus === 'CANCELLED' ? 'Checkout cancelled by user.' : 'Payment failed.'),
        });
      }
    }

    return res.status(200).json({ ok: true, received: true });
  } catch (err) {
    console.error('[cashfree-webhook-error]', err);
    return res.status(500).json({ ok: false, message: 'Webhook processing error.' });
  }
});

// Direct unverified pass confirmation is disabled; participants must complete Cashfree Checkout.
app.post('/api/registrations', writeLimiter, (_req, res) => {
  return res.status(402).json({
    ok: false,
    code: 'PAYMENT_REQUIRED',
    message:
      'Direct registration without Cashfree payment verification is disabled. Initiate checkout via /api/payments/create-order.',
  });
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
  const auth = await resolveRequestAuth(req);
  if (!auth.authenticated) {
    return res.json({ ok: true, authenticated: false, authorized: false, user: null });
  }
  const cookies = parseCookies(req.headers.cookie);
  const csrfToken = auth.authorized ? cookies[CSRF_COOKIE_NAME] || setCsrfCookie(res, req) : undefined;
  return res.json({
    ok: true,
    authenticated: true,
    authorized: auth.authorized,
    authProvider: auth.authProvider,
    user: auth.user,
    ...(csrfToken ? { csrfToken } : {}),
  });
});

app.post('/api/admin/change-password', requireAdmin, requireAdminCsrf, async (req, res) => {
  if (req.authProvider === 'supabase') {
    return res.status(400).json({
      ok: false,
      code: 'USE_SUPABASE_PASSWORD_UPDATE',
      message: 'Supabase Auth passwords are updated directly through Supabase Auth.',
    });
  }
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

app.get('/api/admin/payments', requireAdmin, async (req, res) => {
  const paymentStatus = String(req.query.paymentStatus || 'ALL').trim().toUpperCase();
  const eventId = String(req.query.eventId || 'all').trim();
  const q = String(req.query.q || '').trim();
  const overview = await listAdminPaymentsOverview({ paymentStatus, eventId, q });
  res.json({ ok: true, ...overview });
});

app.post('/api/admin/payments/:orderId/sync', requireAdmin, requireAdminCsrf, async (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  const parsed = verifyOrderSchema.safeParse({ orderId });
  if (!parsed.success) {
    return res.status(400).json({ ok: false, message: 'Invalid Cashfree Order ID.' });
  }
  try {
    const result = await reconcileOrderWithCashfree(orderId);
    if (!result.found) {
      return res.status(404).json({ ok: false, message: 'Order not found.' });
    }
    return res.json({
      ok: true,
      verified: result.verified,
      paymentStatus: result.paymentStatus,
      registrationStatus: result.registrationStatus,
      message: result.message || `Order ${orderId} synced (${result.paymentStatus}).`,
    });
  } catch (err) {
    return res.status(err.status || 502).json({
      ok: false,
      message: err.message || 'Unable to sync status from Cashfree.',
    });
  }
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
  if (req.authProvider === 'supabase') {
    await revokeSupabaseOtherSessions(req.supabaseAccessToken);
    await recordSecurityEvent({
      eventType: 'SESSIONS_REVOKED',
      severity: 'medium',
      ipAddress: req.clientIp,
      method: req.method,
      path: req.path,
      detail: `Supabase organizer "${req.adminUser.email || req.adminUser.username}" revoked all other sessions`,
      userAgent: req.headers['user-agent'] || '',
    });
    return res.json({
      ok: true,
      message: 'All other Supabase organizer sessions have been revoked.',
    });
  }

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
  await syncEventsCatalogToDb(nextEvents);
  const liveList = await listPublicEventsWithAvailability(nextEvents);
  const enrichedNew = liveList.find((e) => e.id === newEvent.id) || newEvent;

  return res.status(201).json({ ok: true, event: enrichedNew, events: liveList });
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
  await syncEventsCatalogToDb(nextEvents);
  const liveList = await listPublicEventsWithAvailability(nextEvents);
  const enrichedUpdated = liveList.find((e) => e.id === updatedEvent.id) || updatedEvent;

  return res.json({ ok: true, event: enrichedUpdated, events: liveList });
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
  await syncEventsCatalogToDb(nextEvents);
  return res.json({ ok: true, events: await listPublicEventsWithAvailability(nextEvents) });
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

function isLocalhostUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const parsed = new URL(rawUrl);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1' ||
      parsed.hostname === '[::1]'
    );
  } catch {
    return /localhost|127\.0\.0\.1/i.test(String(rawUrl));
  }
}

function resolveRequestOrigin(req) {
  const xfHost = String(req.headers['x-forwarded-host'] || '')
    .split(',')[0]
    .trim();
  const host = xfHost || String(req.get('host') || '').trim();
  if (!host) return '';
  const xfProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const proto = xfProto === 'https' || xfProto === 'http' ? xfProto : req.protocol || 'https';
  return `${proto}://${host}`.replace(/\/+$/, '');
}

function resolvePublicBaseUrl(req) {
  const requestOrigin = resolveRequestOrigin(req);
  const envPublic = String(process.env.PUBLIC_SITE_URL || '').trim().replace(/\/+$/, '');
  if (envPublic && !(isLocalhostUrl(envPublic) && requestOrigin && !isLocalhostUrl(requestOrigin))) {
    return envPublic;
  }
  return requestOrigin || 'https://sarvam2027.easacollege.com';
}

function resolveCheckoutFrontendUrl(req) {
  const headerOrigin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
  const requestOrigin = resolveRequestOrigin(req);
  const envFrontend = String(process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');

  // Keep the participant on the exact site origin where they initiated checkout
  if (headerOrigin && headerOrigin !== 'null' && /^https?:\/\//i.test(headerOrigin)) {
    return headerOrigin;
  }
  if (envFrontend && !(isLocalhostUrl(envFrontend) && requestOrigin && !isLocalhostUrl(requestOrigin))) {
    return envFrontend;
  }
  return resolvePublicBaseUrl(req);
}

function resolveCheckoutBackendUrl(req) {
  const requestOrigin = resolveRequestOrigin(req);
  const envBackend = String(process.env.BACKEND_URL || '').trim().replace(/\/+$/, '');
  if (envBackend && !(isLocalhostUrl(envBackend) && requestOrigin && !isLocalhostUrl(requestOrigin))) {
    return envBackend;
  }
  return resolvePublicBaseUrl(req);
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
  if (isMissingTableError(err)) {
    return res.status(503).json({
      ok: false,
      code: isPermissionDeniedError(err) ? 'DB_PERMISSION_DENIED' : 'DB_SCHEMA_NOT_READY',
      message: isPermissionDeniedError(err)
        ? 'Supabase role lacks table permissions (42501). Run the GRANT statements from supabase/schema.sql in Supabase SQL Editor.'
        : 'Database tables are not created yet. Run supabase/schema.sql in Supabase Dashboard -> SQL Editor.',
    });
  }
  if (isDatabaseConfigError(err)) {
    return res.status(503).json({
      ok: false,
      code: 'DB_NOT_CONFIGURED',
      message:
        'Supabase backend environment variables (SUPABASE_URL and SUPABASE_SECRET_KEY) are missing or invalid in your deployment settings.',
    });
  }
  if (isDatabaseConnectionError(err)) {
    return res.status(503).json({
      ok: false,
      code: 'DB_UNREACHABLE',
      message:
        'Unable to reach the Supabase database host. Verify SUPABASE_URL in your deployment settings.',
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
