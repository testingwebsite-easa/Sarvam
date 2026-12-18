import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdminClient } from '@supabase/server/core';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isVercel = Boolean(process.env.VERCEL);

export const dataDir = isVercel
  ? path.join(os.tmpdir(), 'sarvam27-data')
  : path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const supabaseUrl = String(process.env.SUPABASE_URL || '').trim();
const rawSecretKey = String(
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || ''
).trim();
const isValidSecretKey =
  Boolean(rawSecretKey) &&
  !rawSecretKey.includes('•') &&
  !rawSecretKey.startsWith('REPLACE_WITH_');
const testStoreFile = String(process.env.SARVAM_TEST_STORE_FILE || '').trim();

const useTestStore = Boolean(testStoreFile);
const supabase =
  !useTestStore && supabaseUrl && isValidSecretKey
    ? createAdminClient({
        env: {
          url: supabaseUrl,
          secretKeys: { default: rawSecretKey },
        },
      })
    : null;

if (!useTestStore && !supabase) {
  console.warn(
    '[SARVAM-DB] Missing or placeholder SUPABASE_URL / SUPABASE_SECRET_KEY. Set the full unmasked keys in .env or hosting environment variables and run supabase/schema.sql.'
  );
}

// ---------- Isolated JSON Test Store (only used by server/security-check.js) ----------

function readTestStore() {
  if (!fs.existsSync(testStoreFile)) {
    return {
      seq: {
        registrations: 0,
        inquiries: 0,
        admin_users: 0,
        security_events: 0,
        registration_orders: 0,
        registration_events: 0,
        payments: 0,
      },
      events: [],
      registrations: [],
      registration_orders: [],
      registration_events: [],
      payments: [],
      inquiries: [],
      admin_users: [],
      site_content: {},
      login_attempts: {},
      security_events: [],
      blocked_ips: {},
    };
  }
  const parsed = JSON.parse(fs.readFileSync(testStoreFile, 'utf8'));
  parsed.seq = {
    registrations: 0,
    inquiries: 0,
    admin_users: 0,
    security_events: 0,
    registration_orders: 0,
    registration_events: 0,
    payments: 0,
    ...(parsed.seq || {}),
  };
  parsed.events ||= [];
  parsed.registration_orders ||= [];
  parsed.registration_events ||= [];
  parsed.payments ||= [];
  return parsed;
}

function writeTestStore(store) {
  fs.writeFileSync(testStoreFile, JSON.stringify(store), 'utf8');
}

export async function ensureDbReady() {
  if (useTestStore) {
    if (!fs.existsSync(testStoreFile)) {
      writeTestStore(readTestStore());
    }
    return true;
  }
  if (!supabase) {
    throw new Error(
      'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env.'
    );
  }
  return true;
}

export function isPermissionDeniedError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return code === '42501' || msg.includes('permission denied');
}

export function isMissingTableError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    isPermissionDeniedError(err) ||
    msg.includes('schema cache')
  );
}

export function isDatabaseConfigError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    msg.includes('supabase is not configured') ||
    msg.includes('invalid api key') ||
    msg.includes('no api key found') ||
    code === 'PGRST301'
  );
}

export function isDatabaseConnectionError(err) {
  const msg = String(err?.message || '').toLowerCase();
  const details = String(err?.details || '').toLowerCase();
  return (
    msg.includes('fetch failed') ||
    details.includes('enotfound') ||
    details.includes('econnrefused') ||
    details.includes('etimedout')
  );
}

export function isUniqueConstraintError(err) {
  const code = String(err?.code || '').trim();
  const msg = String(err?.message || '').toLowerCase();
  const details = String(err?.details || '').toLowerCase();
  return (
    code === '23505' ||
    msg.includes('duplicate key value violates unique constraint') ||
    details.includes('already exists')
  );
}

function isMissingRpcError(err) {
  const code = String(err?.code || '').toUpperCase();
  const msg = String(err?.message || '').toLowerCase();
  return (
    code === 'PGRST202' ||
    code === '42883' ||
    msg.includes('could not find the function') ||
    msg.includes('does not exist')
  );
}

export function getDbInfo() {
  if (useTestStore) return { driver: 'test-store', persistent: false };
  if (supabase) return { driver: 'supabase', persistent: true };
  return { driver: 'unconfigured', persistent: false };
}

export async function verifySupabaseAccessToken(accessToken) {
  if (!supabase || !accessToken) return null;
  const { data, error } = await supabase.auth.getUser(accessToken);
  if (error || !data?.user) return null;
  return data.user;
}

export async function revokeSupabaseOtherSessions(accessToken) {
  if (!supabase || !accessToken) return false;
  const { error } = await supabase.auth.admin.signOut(accessToken, 'others');
  if (error) throw error;
  return true;
}

export function hashPassword(plainPassword) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(plainPassword, storedHash) {
  const [salt, expectedHex] = String(storedHash || '').split(':');
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(String(plainPassword), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function normalizeMobile(mobile) {
  const digits = String(mobile || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(-10);
}

export async function seedAdminIfEmpty(defaultUsername, defaultPassword) {
  await ensureDbReady();
  const cleanUser = String(defaultUsername).trim().toLowerCase();

  if (useTestStore) {
    const store = readTestStore();
    if (store.admin_users.length === 0) {
      store.seq.admin_users += 1;
      store.admin_users.push({
        id: store.seq.admin_users,
        username: cleanUser,
        password_hash: hashPassword(defaultPassword),
        role: 'Organizer',
        token_version: 1,
        updated_at: new Date().toISOString(),
      });
      writeTestStore(store);
    }
    return;
  }

  const { data: existingAdmins, error } = await supabase
    .from('admin_users')
    .select('id')
    .limit(1);
  if (error) throw error;

  if (!existingAdmins || existingAdmins.length === 0) {
    const { error: insertErr } = await supabase.from('admin_users').upsert(
      {
        username: cleanUser,
        password_hash: hashPassword(defaultPassword),
        role: 'Organizer',
        token_version: 1,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'username', ignoreDuplicates: true }
    );
    if (insertErr) throw insertErr;
  }
}

export async function authenticateAdmin(username, plainPassword) {
  await ensureDbReady();
  const cleanUser = String(username || '').trim().toLowerCase();

  let user = null;
  if (useTestStore) {
    const store = readTestStore();
    user = store.admin_users.find((u) => u.username === cleanUser) || null;
  } else {
    const { data, error } = await supabase
      .from('admin_users')
      .select('id, username, password_hash, role, token_version, updated_at')
      .eq('username', cleanUser)
      .maybeSingle();
    if (error) throw error;
    user = data;
  }

  if (!user) return null;
  if (!verifyPasswordHash(plainPassword, user.password_hash)) return null;
  return {
    id: Number(user.id),
    username: user.username,
    role: user.role,
    tokenVersion: Number(user.token_version || 1),
  };
}

export async function getAdminUser(username) {
  await ensureDbReady();
  const cleanUser = String(username || '').trim().toLowerCase();

  let user = null;
  if (useTestStore) {
    const store = readTestStore();
    user = store.admin_users.find((u) => u.username === cleanUser) || null;
  } else {
    const { data, error } = await supabase
      .from('admin_users')
      .select('id, username, password_hash, role, token_version, updated_at')
      .eq('username', cleanUser)
      .maybeSingle();
    if (error) throw error;
    user = data;
  }

  if (!user) return null;
  return {
    id: Number(user.id),
    username: user.username,
    role: user.role,
    tokenVersion: Number(user.token_version || 1),
    updatedAt: user.updated_at,
  };
}

export async function changeAdminPassword(username, currentPassword, newPassword) {
  await ensureDbReady();
  const cleanUser = String(username || '').trim().toLowerCase();

  if (useTestStore) {
    const store = readTestStore();
    const user = store.admin_users.find((u) => u.username === cleanUser);
    if (!user || !verifyPasswordHash(currentPassword, user.password_hash)) {
      return null;
    }
    user.password_hash = hashPassword(newPassword);
    user.token_version = Number(user.token_version || 1) + 1;
    user.updated_at = new Date().toISOString();
    writeTestStore(store);
    return getAdminUser(cleanUser);
  }

  const { data: user, error } = await supabase
    .from('admin_users')
    .select('id, username, password_hash, role, token_version')
    .eq('username', cleanUser)
    .maybeSingle();
  if (error) throw error;

  if (!user || !verifyPasswordHash(currentPassword, user.password_hash)) {
    return null;
  }

  const nextHash = hashPassword(newPassword);
  const nextVersion = Number(user.token_version || 1) + 1;
  const { error: updateErr } = await supabase
    .from('admin_users')
    .update({
      password_hash: nextHash,
      token_version: nextVersion,
      updated_at: new Date().toISOString(),
    })
    .eq('username', cleanUser);
  if (updateErr) throw updateErr;

  return getAdminUser(cleanUser);
}

export async function revokeAdminSessions(username) {
  await ensureDbReady();
  const cleanUser = String(username || '').trim().toLowerCase();

  if (useTestStore) {
    const store = readTestStore();
    const user = store.admin_users.find((u) => u.username === cleanUser);
    if (user) {
      user.token_version = Number(user.token_version || 1) + 1;
      user.updated_at = new Date().toISOString();
      writeTestStore(store);
    }
    return getAdminUser(cleanUser);
  }

  const existing = await getAdminUser(cleanUser);
  if (!existing) return null;

  const { error } = await supabase
    .from('admin_users')
    .update({
      token_version: Number(existing.tokenVersion || 1) + 1,
      updated_at: new Date().toISOString(),
    })
    .eq('username', cleanUser);
  if (error) throw error;

  return getAdminUser(cleanUser);
}

export async function getStoredContent(key, fallbackSeed) {
  await ensureDbReady();

  if (useTestStore) {
    const store = readTestStore();
    if (!store.site_content[key]) {
      store.site_content[key] = {
        value_json: structuredClone(fallbackSeed),
        updated_at: new Date().toISOString(),
      };
      writeTestStore(store);
    }
    return store.site_content[key].value_json;
  }

  const { data: row, error } = await supabase
    .from('site_content')
    .select('value_json, updated_at')
    .eq('key', key)
    .maybeSingle();
  if (error) throw error;

  if (!row) {
    const { error: upsertErr } = await supabase.from('site_content').upsert(
      {
        key,
        value_json: fallbackSeed,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key', ignoreDuplicates: true }
    );
    if (upsertErr) throw upsertErr;

    const { data: reRead, error: reErr } = await supabase
      .from('site_content')
      .select('value_json')
      .eq('key', key)
      .maybeSingle();
    if (reErr) throw reErr;
    if (reRead?.value_json !== undefined && reRead?.value_json !== null) {
      return typeof reRead.value_json === 'string'
        ? JSON.parse(reRead.value_json)
        : reRead.value_json;
    }
    return fallbackSeed;
  }

  try {
    return typeof row.value_json === 'string' ? JSON.parse(row.value_json) : row.value_json;
  } catch {
    return fallbackSeed;
  }
}

export async function setStoredContent(key, valueObj) {
  await ensureDbReady();

  if (useTestStore) {
    const store = readTestStore();
    store.site_content[key] = {
      value_json: structuredClone(valueObj),
      updated_at: new Date().toISOString(),
    };
    writeTestStore(store);
    return valueObj;
  }

  const { error } = await supabase.from('site_content').upsert(
    {
      key,
      value_json: valueObj,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' }
  );
  if (error) throw error;
  return valueObj;
}

export async function checkDuplicateRegistration({ email, mobile, eventId, eventIds }) {
  await ensureDbReady();
  const emailNorm = normalizeEmail(email);
  const mobileNorm = normalizeMobile(mobile);
  const targetEventIds =
    Array.isArray(eventIds) && eventIds.length > 0
      ? eventIds.map((id) => String(id).trim()).filter(Boolean)
      : eventId
      ? [String(eventId).trim()]
      : [];

  if (targetEventIds.length === 0) {
    return { duplicate: false, conflicts: [] };
  }

  const conflicts = [];

  if (useTestStore) {
    const store = readTestStore();
    for (const evId of targetEventIds) {
      if (
        emailNorm &&
        store.registrations.some((r) => r.email_normalized === emailNorm && r.event_id === evId)
      ) {
        conflicts.push({
          eventId: evId,
          field: 'email',
          message: 'This email address is already registered for the selected event.',
        });
        continue;
      }
      if (
        mobileNorm &&
        mobileNorm.length >= 10 &&
        store.registrations.some((r) => r.mobile_normalized === mobileNorm && r.event_id === evId)
      ) {
        conflicts.push({
          eventId: evId,
          field: 'mobile',
          message: 'This mobile number is already registered for the selected event.',
        });
      }
    }
  } else {
    let emailHits = new Set();
    if (emailNorm) {
      const { data, error } = await supabase
        .from('registrations')
        .select('event_id')
        .eq('email_normalized', emailNorm)
        .in('event_id', targetEventIds);
      if (error) throw error;
      emailHits = new Set((data || []).map((r) => r.event_id));
    }

    let mobileHits = new Set();
    if (mobileNorm && mobileNorm.length >= 10) {
      const { data, error } = await supabase
        .from('registrations')
        .select('event_id')
        .eq('mobile_normalized', mobileNorm)
        .in('event_id', targetEventIds);
      if (error) throw error;
      mobileHits = new Set((data || []).map((r) => r.event_id));
    }

    for (const evId of targetEventIds) {
      if (emailHits.has(evId)) {
        conflicts.push({
          eventId: evId,
          field: 'email',
          message: 'This email address is already registered for the selected event.',
        });
      } else if (mobileHits.has(evId)) {
        conflicts.push({
          eventId: evId,
          field: 'mobile',
          message: 'This mobile number is already registered for the selected event.',
        });
      }
    }
  }

  if (conflicts.length > 0) {
    return {
      duplicate: true,
      field: conflicts[0].field,
      eventId: conflicts[0].eventId,
      conflicts,
      message: conflicts[0].message,
    };
  }

  return { duplicate: false, conflicts: [] };
}

export async function createRegistrationRecords(records) {
  await ensureDbReady();
  if (!Array.isArray(records) || records.length === 0) return;

  const first = records[0];
  const dup = await checkDuplicateRegistration({
    email: first.email,
    mobile: first.mobile,
    eventIds: records.map((r) => r.eventId),
  });
  if (dup.duplicate) {
    const matched = records.find((r) => r.eventId === dup.eventId);
    const err = new Error(
      dup.field === 'email'
        ? `This email address is already registered for ${matched?.eventTitle || dup.eventId}.`
        : `This mobile number is already registered for ${matched?.eventTitle || dup.eventId}.`
    );
    err.code = dup.field === 'email' ? 'DUPLICATE_EMAIL' : 'DUPLICATE_MOBILE';
    err.eventId = dup.eventId;
    throw err;
  }

  const rows = records.map((record) => ({
    registration_code: record.registrationCode,
    student_name: record.studentName,
    college_name: record.collegeName,
    department: record.department,
    year_of_study: record.yearOfStudy,
    email: record.email,
    email_normalized: normalizeEmail(record.email),
    mobile: record.mobile,
    mobile_normalized: normalizeMobile(record.mobile),
    event_id: record.eventId,
    event_title: record.eventTitle,
    team_name: record.teamName || null,
    team_members_json: record.teamMembers || [],
    payment_status: record.paymentStatus,
    payment_method: record.paymentMethod || null,
    payment_reference: record.paymentReference || null,
    fee_amount: Number(record.feeAmount || 0),
    created_at: record.createdAt,
    bundle_code: record.bundleCode || null,
  }));

  if (useTestStore) {
    const store = readTestStore();
    for (const row of rows) {
      store.seq.registrations += 1;
      store.registrations.push({
        id: store.seq.registrations,
        ...row,
        checked_in_at: null,
        checked_in_by: null,
      });
    }
    writeTestStore(store);
    return;
  }

  const { error } = await supabase.from('registrations').insert(rows);
  if (error) {
    if (error.code === '23505') {
      const detail = `${error.message || ''} ${error.details || ''}`.toLowerCase();
      const dupErr = new Error('Duplicate registration detected for one of the selected events.');
      dupErr.code = detail.includes('email')
        ? 'DUPLICATE_EMAIL'
        : detail.includes('mobile')
        ? 'DUPLICATE_MOBILE'
        : 'DUPLICATE_CONSTRAINT';
      throw dupErr;
    }
    throw error;
  }
}

export async function createRegistrationRecord(record) {
  return createRegistrationRecords([record]);
}

function mapRegistrationRow(row) {
  let teamMembers = [];
  if (Array.isArray(row.team_members_json)) {
    teamMembers = row.team_members_json;
  } else if (typeof row.team_members_json === 'string') {
    try {
      teamMembers = JSON.parse(row.team_members_json || '[]');
    } catch {
      teamMembers = [];
    }
  }
  return {
    id: Number(row.id),
    registrationCode: row.registration_code,
    studentName: row.student_name,
    collegeName: row.college_name,
    department: row.department,
    yearOfStudy: row.year_of_study,
    email: row.email,
    mobile: row.mobile,
    eventId: row.event_id,
    eventTitle: row.event_title,
    teamName: row.team_name,
    teamMembers,
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method,
    paymentReference: row.payment_reference,
    feeAmount: Number(row.fee_amount || 0),
    createdAt: row.created_at,
    checkedInAt: row.checked_in_at || null,
    checkedInBy: row.checked_in_by || null,
    bundleCode: row.bundle_code || null,
    registrationStatus: row.registration_status || 'CONFIRMED',
    cashfreeOrderId: row.cashfree_order_id || null,
    cashfreePaymentId: row.cashfree_payment_id || null,
    paidAt: row.paid_at || null,
  };
}

// ---------- Normalized Events, Capacities & Cashfree Payment Storage ----------

export async function syncEventsCatalogToDb(eventsArray) {
  await ensureDbReady();
  const list = Array.isArray(eventsArray) ? eventsArray : [];
  const nowIso = new Date().toISOString();
  const rows = list.map((ev) => ({
    id: String(ev.id),
    event_name: String(ev.title || ev.eventName || ev.id),
    category: String(ev.category || 'Cultural'),
    registration_fee: Number(ev.feeAmount || 0),
    participation_type: String(ev.participationType || 'Individual'),
    capacity: Math.max(1, Number(ev.capacity || 100)),
    is_active: ev.isActive !== false,
    updated_at: nowIso,
  }));

  if (useTestStore) {
    const store = readTestStore();
    store.events = rows;
    writeTestStore(store);
    return;
  }

  try {
    if (rows.length > 0) {
      const { error } = await supabase.from('events').upsert(rows, { onConflict: 'id' });
      if (error && !String(error.message || '').includes('does not exist')) {
        throw error;
      }
    }
  } catch (err) {
    // Allow graceful startup if SQL migration 002 hasn't been executed yet
    console.warn('[SARVAM-DB] syncEventsCatalogToDb notice:', err?.message || err);
  }
}

export async function listPublicEventsWithAvailability(eventsArray) {
  await ensureDbReady();
  const list = Array.isArray(eventsArray) ? eventsArray : [];
  const counts = new Map();
  let dbEventsMap = new Map();

  if (useTestStore) {
    const store = readTestStore();
    for (const r of store.registrations) {
      if ((r.registration_status || 'CONFIRMED') === 'CONFIRMED') {
        counts.set(r.event_id, (counts.get(r.event_id) || 0) + 1);
      }
    }
    dbEventsMap = new Map((store.events || []).map((e) => [e.id, e]));
  } else {
    const [{ data: regRows, error: regErr }, { data: evRows, error: evErr }] = await Promise.all([
      supabase.from('registrations').select('event_id'),
      supabase.from('events').select('id, registration_fee, capacity, is_active'),
    ]);
    if (regErr) throw regErr;
    for (const row of regRows || []) {
      counts.set(row.event_id, (counts.get(row.event_id) || 0) + 1);
    }
    if (!evErr && Array.isArray(evRows)) {
      dbEventsMap = new Map(evRows.map((e) => [e.id, e]));
    }
  }

  return list.map((ev) => {
    const dbEv = dbEventsMap.get(ev.id);
    const feeAmount =
      dbEv && dbEv.registration_fee !== null && dbEv.registration_fee !== undefined
        ? Number(dbEv.registration_fee)
        : Number(ev.feeAmount || 0);
    const capacity = Math.max(1, Number(dbEv?.capacity ?? ev.capacity ?? 100));
    const isActive = dbEv?.is_active !== undefined ? Boolean(dbEv.is_active) : ev.isActive !== false;
    const confirmedCount = counts.get(ev.id) || 0;
    const slotsRemaining = Math.max(0, capacity - confirmedCount);

    return {
      ...ev,
      feeAmount,
      feeDisplay: feeAmount > 0 ? `₹${feeAmount}` : ev.feeDisplay || '₹0',
      paymentRequired: feeAmount > 0,
      capacity,
      isActive,
      confirmedCount,
      slotsRemaining,
    };
  });
}

function mapOrderRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    registrationId: row.registration_id,
    participantName: row.participant_name,
    email: row.email,
    phone: row.phone,
    college: row.college,
    department: row.department,
    yearOfStudy: row.year_of_study,
    totalAmount: Number(row.total_amount || 0),
    paymentStatus: row.payment_status,
    registrationStatus: row.registration_status,
    idempotencyKey: row.idempotency_key || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapOrderEventRow(row) {
  let teamDetails = {};
  if (row.team_details && typeof row.team_details === 'object') {
    teamDetails = row.team_details;
  } else if (typeof row.team_details === 'string') {
    try {
      teamDetails = JSON.parse(row.team_details || '{}');
    } catch {
      teamDetails = {};
    }
  }
  return {
    id: Number(row.id),
    registrationId: row.registration_id,
    passCode: row.pass_code,
    eventId: row.event_id,
    eventName: row.event_name,
    eventPrice: Number(row.event_price || 0),
    teamDetails,
    status: row.status,
    createdAt: row.created_at,
  };
}

function mapPaymentRow(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    registrationId: row.registration_id,
    cashfreeOrderId: row.cashfree_order_id,
    cfOrderId: row.cf_order_id || null,
    cashfreePaymentId: row.cashfree_payment_id || null,
    paymentSessionId: row.payment_session_id || null,
    amount: Number(row.amount || 0),
    currency: row.currency || 'INR',
    paymentStatus: row.payment_status,
    paymentMethod: row.payment_method || null,
    bankReference: row.bank_reference || null,
    paymentMessage: row.payment_message || null,
    paidAt: row.paid_at || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function findOrderBundleByIdempotencyKey(idempotencyKey) {
  await ensureDbReady();
  const cleanKey = String(idempotencyKey || '').trim();
  if (!cleanKey) return null;

  if (useTestStore) {
    const store = readTestStore();
    const order = store.registration_orders.find((o) => o.idempotency_key === cleanKey);
    if (!order) return null;
    const payments = store.payments
      .filter((p) => p.registration_id === order.registration_id)
      .sort((a, b) => Number(b.id) - Number(a.id));
    const payment = payments[0] || null;
    const events = store.registration_events
      .filter((e) => e.registration_id === order.registration_id)
      .sort((a, b) => Number(a.id) - Number(b.id));
    const passes = store.registrations
      .filter(
        (r) =>
          r.bundle_code === order.registration_id ||
          (payment?.cashfree_order_id && r.cashfree_order_id === payment.cashfree_order_id)
      )
      .sort((a, b) => Number(a.id) - Number(b.id));
    return {
      order: mapOrderRow(order),
      payment: mapPaymentRow(payment),
      events: events.map(mapOrderEventRow),
      passes: passes.map(mapRegistrationRow),
    };
  }

  const { data: order, error } = await supabase
    .from('registration_orders')
    .select('*')
    .eq('idempotency_key', cleanKey)
    .maybeSingle();
  if (error) throw error;
  if (!order) return null;

  const [{ data: payment, error: pErr }, { data: evRows, error: eErr }, { data: passRows, error: rErr }] =
    await Promise.all([
      supabase
        .from('payments')
        .select('*')
        .eq('registration_id', order.registration_id)
        .order('id', { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from('registration_events')
        .select('*')
        .eq('registration_id', order.registration_id)
        .order('id', { ascending: true }),
      supabase
        .from('registrations')
        .select('*')
        .eq('bundle_code', order.registration_id)
        .order('id', { ascending: true }),
    ]);
  if (pErr) throw pErr;
  if (eErr) throw eErr;
  if (rErr) throw rErr;

  return {
    order: mapOrderRow(order),
    payment: mapPaymentRow(payment),
    events: (evRows || []).map(mapOrderEventRow),
    passes: (passRows || []).map(mapRegistrationRow),
  };
}

export async function findActivePendingOrderByIdempotencyKey(idempotencyKey) {
  const bundle = await findOrderBundleByIdempotencyKey(idempotencyKey);
  if (!bundle) return null;
  const freshnessCutoff = Date.now() - 12 * 60 * 1000;
  if (
    bundle.order.paymentStatus !== 'PENDING' ||
    new Date(bundle.order.createdAt).getTime() < freshnessCutoff ||
    !bundle.payment?.paymentSessionId ||
    bundle.payment.paymentStatus !== 'PENDING'
  ) {
    return null;
  }
  return bundle;
}

export async function ensureOrderBundleChildren({ registrationId, events, payment }) {
  await ensureDbReady();
  const nowIso = new Date().toISOString();

  const eventRows = (events || []).map((ev) => ({
    registration_id: registrationId,
    pass_code: ev.passCode,
    event_id: ev.eventId,
    event_name: ev.eventName,
    event_price: Number(ev.eventPrice),
    team_details: ev.teamDetails || {},
    status: 'PENDING',
    created_at: nowIso,
  }));

  const paymentRow = payment
    ? {
        registration_id: registrationId,
        cashfree_order_id: payment.cashfreeOrderId,
        cf_order_id: null,
        cashfree_payment_id: null,
        payment_session_id: payment.paymentSessionId || null,
        amount: Number(payment.amount),
        currency: 'INR',
        payment_status: 'PENDING',
        payment_method: null,
        bank_reference: null,
        payment_message: null,
        webhook_payload_json: null,
        paid_at: null,
        created_at: nowIso,
        updated_at: nowIso,
      }
    : null;

  if (useTestStore) {
    const store = readTestStore();
    for (const er of eventRows) {
      const exists = store.registration_events.some(
        (e) => e.registration_id === registrationId && e.event_id === er.event_id
      );
      if (!exists) {
        store.seq.registration_events += 1;
        store.registration_events.push({ id: store.seq.registration_events, ...er });
      }
    }
    if (paymentRow) {
      const hasAnyPayment = store.payments.some((p) => p.registration_id === registrationId);
      if (!hasAnyPayment) {
        store.seq.payments += 1;
        store.payments.push({ id: store.seq.payments, ...paymentRow });
      }
    }
    writeTestStore(store);
    return;
  }

  if (eventRows.length > 0) {
    const { error: eErr } = await supabase
      .from('registration_events')
      .upsert(eventRows, { onConflict: 'registration_id,event_id', ignoreDuplicates: true });
    if (eErr) throw eErr;
  }

  if (paymentRow) {
    const { data: existingPay, error: checkErr } = await supabase
      .from('payments')
      .select('id')
      .eq('registration_id', registrationId)
      .limit(1)
      .maybeSingle();
    if (checkErr) throw checkErr;

    if (!existingPay) {
      const { error: pErr } = await supabase
        .from('payments')
        .upsert(paymentRow, { onConflict: 'cashfree_order_id', ignoreDuplicates: true });
      if (pErr && !isUniqueConstraintError(pErr)) throw pErr;
    }
  }
}

export async function claimOrderRetryAttempt({ registrationId, cashfreeOrderId, amount }) {
  await ensureDbReady();
  const nowIso = new Date().toISOString();

  if (useTestStore) {
    const store = readTestStore();
    const ord = store.registration_orders.find((o) => o.registration_id === registrationId);
    if (!ord || !['FAILED', 'CANCELLED', 'EXPIRED'].includes(ord.payment_status)) {
      return { claimed: false };
    }
    ord.payment_status = 'PENDING';
    ord.registration_status = 'PENDING';
    ord.updated_at = nowIso;

    for (const ev of store.registration_events) {
      if (ev.registration_id === registrationId && ev.status !== 'CONFIRMED') {
        ev.status = 'PENDING';
      }
    }

    store.seq.payments += 1;
    store.payments.push({
      id: store.seq.payments,
      registration_id: registrationId,
      cashfree_order_id: cashfreeOrderId,
      cf_order_id: null,
      cashfree_payment_id: null,
      payment_session_id: null,
      amount: Number(amount),
      currency: 'INR',
      payment_status: 'PENDING',
      payment_method: null,
      bank_reference: null,
      payment_message: null,
      webhook_payload_json: null,
      paid_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    });

    writeTestStore(store);
    return { claimed: true };
  }

  // Atomic conditional update: only one concurrent retry wins FAILED/CANCELLED/EXPIRED -> PENDING
  const { data: claimedOrder, error: claimErr } = await supabase
    .from('registration_orders')
    .update({
      payment_status: 'PENDING',
      registration_status: 'PENDING',
      updated_at: nowIso,
    })
    .eq('registration_id', registrationId)
    .in('payment_status', ['FAILED', 'CANCELLED', 'EXPIRED'])
    .select('registration_id')
    .maybeSingle();
  if (claimErr) throw claimErr;
  if (!claimedOrder) {
    return { claimed: false };
  }

  const { error: evErr } = await supabase
    .from('registration_events')
    .update({ status: 'PENDING' })
    .eq('registration_id', registrationId)
    .neq('status', 'CONFIRMED');
  if (evErr) throw evErr;

  const { error: payErr } = await supabase.from('payments').insert({
    registration_id: registrationId,
    cashfree_order_id: cashfreeOrderId,
    cf_order_id: null,
    cashfree_payment_id: null,
    payment_session_id: null,
    amount: Number(amount),
    currency: 'INR',
    payment_status: 'PENDING',
    payment_method: null,
    bank_reference: null,
    payment_message: null,
    webhook_payload_json: null,
    paid_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  });
  if (payErr) throw payErr;

  return { claimed: true };
}

export async function createPendingOrderBundle({ order, events, payment }) {
  await ensureDbReady();

  const dup = await checkDuplicateRegistration({
    email: order.email,
    mobile: order.phone,
    eventIds: events.map((e) => e.eventId),
  });
  if (dup.duplicate) {
    const matched = events.find((e) => e.eventId === dup.eventId);
    const err = new Error(
      dup.field === 'email'
        ? `This email address is already registered for ${matched?.eventName || dup.eventId}.`
        : `This mobile number is already registered for ${matched?.eventName || dup.eventId}.`
    );
    err.code = dup.field === 'email' ? 'DUPLICATE_EMAIL' : 'DUPLICATE_MOBILE';
    err.eventId = dup.eventId;
    throw err;
  }

  const nowIso = new Date().toISOString();
  const cleanIdempKey = String(order.idempotencyKey || '').trim() || null;
  const orderRow = {
    registration_id: order.registrationId,
    participant_name: order.participantName,
    email: order.email,
    email_normalized: normalizeEmail(order.email),
    phone: order.phone,
    phone_normalized: normalizeMobile(order.phone),
    college: order.college,
    department: order.department,
    year_of_study: order.yearOfStudy,
    total_amount: Number(order.totalAmount),
    payment_status: 'PENDING',
    registration_status: 'PENDING',
    idempotency_key: cleanIdempKey,
    created_at: nowIso,
    updated_at: nowIso,
  };

  const eventRows = events.map((ev) => ({
    registration_id: order.registrationId,
    pass_code: ev.passCode,
    event_id: ev.eventId,
    event_name: ev.eventName,
    event_price: Number(ev.eventPrice),
    team_details: ev.teamDetails || {},
    status: 'PENDING',
    created_at: nowIso,
  }));

  const paymentRow = {
    registration_id: order.registrationId,
    cashfree_order_id: payment.cashfreeOrderId,
    cf_order_id: null,
    cashfree_payment_id: null,
    payment_session_id: payment.paymentSessionId || null,
    amount: Number(payment.amount),
    currency: 'INR',
    payment_status: 'PENDING',
    payment_method: null,
    bank_reference: null,
    payment_message: null,
    webhook_payload_json: null,
    paid_at: null,
    created_at: nowIso,
    updated_at: nowIso,
  };

  if (useTestStore) {
    const store = readTestStore();
    if (cleanIdempKey) {
      const existing = store.registration_orders.find(
        (o) => o.idempotency_key === cleanIdempKey
      );
      if (existing) {
        return {
          created: false,
          conflict: true,
          registrationId: existing.registration_id,
        };
      }
    }
    store.seq.registration_orders += 1;
    store.registration_orders.push({ id: store.seq.registration_orders, ...orderRow });
    for (const er of eventRows) {
      store.seq.registration_events += 1;
      store.registration_events.push({ id: store.seq.registration_events, ...er });
    }
    store.seq.payments += 1;
    store.payments.push({ id: store.seq.payments, ...paymentRow });
    writeTestStore(store);
    return {
      created: true,
      conflict: false,
      registrationId: order.registrationId,
    };
  }

  // Prefer single-transaction atomic RPC when migration 003 is applied
  const { data: rpcRows, error: rpcErr } = await supabase.rpc(
    'create_or_get_registration_order',
    {
      p_registration_id: orderRow.registration_id,
      p_participant_name: orderRow.participant_name,
      p_email: orderRow.email,
      p_email_normalized: orderRow.email_normalized,
      p_phone: orderRow.phone,
      p_phone_normalized: orderRow.phone_normalized,
      p_college: orderRow.college,
      p_department: orderRow.department,
      p_year_of_study: orderRow.year_of_study,
      p_total_amount: orderRow.total_amount,
      p_idempotency_key: cleanIdempKey,
      p_cashfree_order_id: paymentRow.cashfree_order_id,
      p_events: events.map((ev) => ({
        passCode: ev.passCode,
        eventId: ev.eventId,
        eventName: ev.eventName,
        eventPrice: Number(ev.eventPrice),
        teamDetails: ev.teamDetails || {},
      })),
    }
  );

  if (!rpcErr && Array.isArray(rpcRows) && rpcRows.length > 0) {
    const firstRow = rpcRows[0];
    return {
      created: Boolean(firstRow.created),
      conflict: !firstRow.created,
      registrationId: firstRow.registration_id,
    };
  }

  if (rpcErr && !isMissingRpcError(rpcErr)) {
    throw rpcErr;
  }

  // Fallback path (also handles PostgreSQL 23505 unique constraint conflict gracefully)
  const { error: oErr } = await supabase.from('registration_orders').insert(orderRow);
  if (oErr) {
    if (isUniqueConstraintError(oErr)) {
      return { created: false, conflict: true, registrationId: null };
    }
    throw oErr;
  }

  const { error: eErr } = await supabase
    .from('registration_events')
    .upsert(eventRows, { onConflict: 'registration_id,event_id', ignoreDuplicates: true });
  if (eErr) throw eErr;

  const { error: pErr } = await supabase
    .from('payments')
    .upsert(paymentRow, { onConflict: 'cashfree_order_id', ignoreDuplicates: true });
  if (pErr) throw pErr;

  return {
    created: true,
    conflict: false,
    registrationId: order.registrationId,
  };
}

export async function updatePendingOrderCashfreeSession({
  cashfreeOrderId,
  cfOrderId = null,
  paymentSessionId = null,
  paymentStatus = 'PENDING',
  paymentMessage = null,
}) {
  await ensureDbReady();
  const nowIso = new Date().toISOString();

  if (useTestStore) {
    const store = readTestStore();
    const pay = store.payments.find((p) => p.cashfree_order_id === cashfreeOrderId);
    if (pay) {
      if (cfOrderId) pay.cf_order_id = cfOrderId;
      if (paymentSessionId) pay.payment_session_id = paymentSessionId;
      if (paymentStatus && pay.payment_status !== 'PAID') pay.payment_status = paymentStatus;
      if (paymentMessage) pay.payment_message = paymentMessage;
      pay.updated_at = nowIso;
    }
    if (pay && paymentStatus && paymentStatus !== 'PENDING') {
      const latestForReg = store.payments
        .filter((p) => p.registration_id === pay.registration_id)
        .sort((a, b) => Number(b.id) - Number(a.id))[0];
      const ord = store.registration_orders.find(
        (o) => o.registration_id === pay.registration_id
      );
      if (
        ord &&
        ord.payment_status !== 'PAID' &&
        latestForReg?.cashfree_order_id === cashfreeOrderId
      ) {
        ord.payment_status = paymentStatus;
        ord.registration_status = paymentStatus === 'FAILED' ? 'FAILED' : 'CANCELLED';
        ord.updated_at = nowIso;
      }
    }
    writeTestStore(store);
    return;
  }

  const { data: updatedPay, error: pErr } = await supabase
    .from('payments')
    .update({
      ...(cfOrderId ? { cf_order_id: cfOrderId } : {}),
      ...(paymentSessionId ? { payment_session_id: paymentSessionId } : {}),
      payment_status: paymentStatus,
      ...(paymentMessage ? { payment_message: paymentMessage } : {}),
      updated_at: nowIso,
    })
    .eq('cashfree_order_id', cashfreeOrderId)
    .neq('payment_status', 'PAID')
    .select('id, registration_id')
    .maybeSingle();
  if (pErr) throw pErr;

  if (updatedPay && paymentStatus && paymentStatus !== 'PENDING') {
    const { data: latestPay } = await supabase
      .from('payments')
      .select('id')
      .eq('registration_id', updatedPay.registration_id)
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();

    // Only transition parent order if this payment row is still the latest attempt
    if (!latestPay || Number(latestPay.id) === Number(updatedPay.id)) {
      await supabase
        .from('registration_orders')
        .update({
          payment_status: paymentStatus,
          registration_status: paymentStatus === 'FAILED' ? 'FAILED' : 'CANCELLED',
          updated_at: nowIso,
        })
        .eq('registration_id', updatedPay.registration_id)
        .neq('payment_status', 'PAID');
    }
  }
}

export async function getOrderBundleByOrderId(cashfreeOrderId) {
  await ensureDbReady();
  const cleanOrderId = String(cashfreeOrderId || '').trim();
  if (!cleanOrderId) return null;

  if (useTestStore) {
    const store = readTestStore();
    const pay = store.payments.find((p) => p.cashfree_order_id === cleanOrderId);
    if (!pay) return null;
    const ord = store.registration_orders.find((o) => o.registration_id === pay.registration_id);
    if (!ord) return null;
    const evs = store.registration_events.filter(
      (e) => e.registration_id === pay.registration_id
    );
    const passes = store.registrations.filter(
      (r) => r.cashfree_order_id === cleanOrderId || r.bundle_code === ord.registration_id
    );
    return {
      order: mapOrderRow(ord),
      payment: mapPaymentRow(pay),
      events: evs.map(mapOrderEventRow),
      passes: passes.map(mapRegistrationRow),
    };
  }

  const { data: pay, error: pErr } = await supabase
    .from('payments')
    .select('*')
    .eq('cashfree_order_id', cleanOrderId)
    .maybeSingle();
  if (pErr) throw pErr;
  if (!pay) return null;

  const [{ data: ord, error: oErr }, { data: evs, error: eErr }, { data: passes, error: rErr }] =
    await Promise.all([
      supabase
        .from('registration_orders')
        .select('*')
        .eq('registration_id', pay.registration_id)
        .maybeSingle(),
      supabase
        .from('registration_events')
        .select('*')
        .eq('registration_id', pay.registration_id)
        .order('id', { ascending: true }),
      supabase
        .from('registrations')
        .select('*')
        .eq('bundle_code', pay.registration_id)
        .order('id', { ascending: true }),
    ]);

  if (oErr) throw oErr;
  if (eErr) throw eErr;
  if (rErr) throw rErr;
  if (!ord) return null;

  return {
    order: mapOrderRow(ord),
    payment: mapPaymentRow(pay),
    events: (evs || []).map(mapOrderEventRow),
    passes: (passes || []).map(mapRegistrationRow),
  };
}

export async function finalizeVerifiedOrderPayment({
  cashfreeOrderId,
  cashfreePaymentId,
  paymentMethod,
  bankReference = null,
  paymentMessage = 'Payment Verified by Cashfree',
  webhookPayload = null,
  paidAt = new Date().toISOString(),
  eventsMap = new Map(),
}) {
  await ensureDbReady();
  const bundle = await getOrderBundleByOrderId(cashfreeOrderId);
  if (!bundle) {
    const err = new Error(`Order ${cashfreeOrderId} was not found.`);
    err.code = 'ORDER_NOT_FOUND';
    throw err;
  }

  if (
    bundle.order.paymentStatus === 'PAID' &&
    bundle.order.registrationStatus === 'CONFIRMED' &&
    bundle.passes.length > 0
  ) {
    return { alreadyConfirmed: true, ...bundle };
  }

  const nowIso = new Date().toISOString();
  const cleanPaidAt = paidAt || nowIso;

  const passRows = bundle.events.map((ev) => {
    const catalogEv = eventsMap.get(ev.eventId);
    const teamMembers = Array.isArray(ev.teamDetails?.teamMembers)
      ? ev.teamDetails.teamMembers
      : [];
    return {
      registration_code: ev.passCode,
      student_name: bundle.order.participantName,
      college_name: bundle.order.college,
      department: bundle.order.department,
      year_of_study: bundle.order.yearOfStudy,
      email: bundle.order.email,
      email_normalized: normalizeEmail(bundle.order.email),
      mobile: bundle.order.phone,
      mobile_normalized: normalizeMobile(bundle.order.phone),
      event_id: ev.eventId,
      event_title: ev.eventName || catalogEv?.title || ev.eventId,
      team_name: ev.teamDetails?.teamName || null,
      team_members_json: teamMembers,
      payment_status: 'PAID',
      payment_method: paymentMethod || 'Cashfree Online',
      payment_reference: cashfreePaymentId || cashfreeOrderId,
      fee_amount: Number(ev.eventPrice || 0),
      created_at: nowIso,
      bundle_code: bundle.order.registrationId,
      registration_status: 'CONFIRMED',
      cashfree_order_id: cashfreeOrderId,
      cashfree_payment_id: cashfreePaymentId || null,
      paid_at: cleanPaidAt,
    };
  });

  if (useTestStore) {
    const store = readTestStore();
    const pay = store.payments.find((p) => p.cashfree_order_id === cashfreeOrderId);
    if (pay) {
      pay.payment_status = 'PAID';
      pay.cashfree_payment_id = cashfreePaymentId || pay.cashfree_payment_id;
      pay.payment_method = paymentMethod || pay.payment_method;
      pay.bank_reference = bankReference || pay.bank_reference;
      pay.payment_message = paymentMessage;
      if (webhookPayload) pay.webhook_payload_json = webhookPayload;
      pay.paid_at = pay.paid_at || cleanPaidAt;
      pay.updated_at = nowIso;
    }

    const ord = store.registration_orders.find(
      (o) => o.registration_id === bundle.order.registrationId
    );
    if (ord) {
      ord.payment_status = 'PAID';
      ord.registration_status = 'CONFIRMED';
      ord.updated_at = nowIso;
    }

    for (const evRow of store.registration_events) {
      if (evRow.registration_id === bundle.order.registrationId) {
        evRow.status = 'CONFIRMED';
      }
    }

    for (const pRow of passRows) {
      const existingIdx = store.registrations.findIndex(
        (r) => r.registration_code === pRow.registration_code
      );
      if (existingIdx === -1) {
        store.seq.registrations += 1;
        store.registrations.push({
          id: store.seq.registrations,
          ...pRow,
          checked_in_at: null,
          checked_in_by: null,
        });
      }
    }

    writeTestStore(store);
    const updated = await getOrderBundleByOrderId(cashfreeOrderId);
    return { alreadyConfirmed: false, ...updated };
  }

  // Upsert confirmed event passes first (respecting unique constraints cleanly)
  if (passRows.length > 0) {
    const { error: regErr } = await supabase
      .from('registrations')
      .upsert(passRows, { onConflict: 'registration_code', ignoreDuplicates: true });
    if (regErr) throw regErr;
  }

  const [{ error: pErr }, { error: oErr }, { error: eErr }] = await Promise.all([
    supabase
      .from('payments')
      .update({
        payment_status: 'PAID',
        ...(cashfreePaymentId ? { cashfree_payment_id: cashfreePaymentId } : {}),
        ...(paymentMethod ? { payment_method: paymentMethod } : {}),
        ...(bankReference ? { bank_reference: bankReference } : {}),
        payment_message: paymentMessage,
        ...(webhookPayload ? { webhook_payload_json: webhookPayload } : {}),
        paid_at: cleanPaidAt,
        updated_at: nowIso,
      })
      .eq('cashfree_order_id', cashfreeOrderId),
    supabase
      .from('registration_orders')
      .update({
        payment_status: 'PAID',
        registration_status: 'CONFIRMED',
        updated_at: nowIso,
      })
      .eq('registration_id', bundle.order.registrationId),
    supabase
      .from('registration_events')
      .update({ status: 'CONFIRMED' })
      .eq('registration_id', bundle.order.registrationId),
  ]);

  if (pErr) throw pErr;
  if (oErr) throw oErr;
  if (eErr) throw eErr;

  const updated = await getOrderBundleByOrderId(cashfreeOrderId);
  return { alreadyConfirmed: false, ...updated };
}

export async function listAdminPaymentsOverview({
  paymentStatus = 'ALL',
  eventId = 'all',
  q = '',
} = {}) {
  await ensureDbReady();
  const statusFilter = String(paymentStatus || 'ALL').toUpperCase();
  const queryText = String(q || '').trim().toLowerCase();

  let allOrders = [];
  let allEvents = [];
  let allPayments = [];

  if (useTestStore) {
    const store = readTestStore();
    allOrders = [...store.registration_orders]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .map(mapOrderRow);
    allEvents = [...store.registration_events]
      .sort((a, b) => Number(a.id) - Number(b.id))
      .map(mapOrderEventRow);
    allPayments = [...store.payments]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .map(mapPaymentRow);
  } else {
    const [oRes, eRes, pRes] = await Promise.all([
      supabase.from('registration_orders').select('*').order('id', { ascending: false }),
      supabase.from('registration_events').select('*').order('id', { ascending: true }),
      supabase.from('payments').select('*').order('id', { ascending: false }),
    ]);
    if (oRes.error) throw oRes.error;
    if (eRes.error) throw eRes.error;
    if (pRes.error) throw pRes.error;
    allOrders = (oRes.data || []).map(mapOrderRow);
    allEvents = (eRes.data || []).map(mapOrderEventRow);
    allPayments = (pRes.data || []).map(mapPaymentRow);
  }

  const eventsByReg = new Map();
  for (const ev of allEvents) {
    if (!eventsByReg.has(ev.registrationId)) eventsByReg.set(ev.registrationId, []);
    eventsByReg.get(ev.registrationId).push(ev);
  }

  const paymentByReg = new Map();
  for (const pay of allPayments) {
    if (!paymentByReg.has(pay.registrationId)) {
      paymentByReg.set(pay.registrationId, pay);
    }
  }

  // Metrics across ALL orders cleanly
  let totalRevenue = 0;
  let paidOrders = 0;
  let pendingOrders = 0;
  let failedOrders = 0;
  const eventStatsMap = new Map();

  const enrichedOrders = allOrders.map((ord) => {
    const evs = eventsByReg.get(ord.registrationId) || [];
    const pay = paymentByReg.get(ord.registrationId) || null;

    if (ord.paymentStatus === 'PAID') {
      totalRevenue += Number(ord.totalAmount || 0);
      paidOrders += 1;
      for (const ev of evs) {
        const prev = eventStatsMap.get(ev.eventId) || {
          eventId: ev.eventId,
          eventName: ev.eventName,
          confirmedCount: 0,
          revenue: 0,
        };
        prev.confirmedCount += 1;
        prev.revenue += Number(ev.eventPrice || 0);
        eventStatsMap.set(ev.eventId, prev);
      }
    } else if (ord.paymentStatus === 'PENDING') {
      pendingOrders += 1;
    } else {
      failedOrders += 1;
    }

    return {
      ...ord,
      events: evs,
      payment: pay,
    };
  });

  const filteredOrders = enrichedOrders.filter((item) => {
    if (statusFilter !== 'ALL' && item.paymentStatus !== statusFilter) return false;
    if (eventId && eventId !== 'all' && !item.events.some((e) => e.eventId === eventId)) {
      return false;
    }
    if (!queryText) return true;
    return [
      item.registrationId,
      item.participantName,
      item.email,
      item.phone,
      item.college,
      item.payment?.cashfreeOrderId || '',
      item.payment?.cashfreePaymentId || '',
      item.payment?.bankReference || '',
      ...item.events.map((e) => e.eventName),
    ].some((val) => String(val || '').toLowerCase().includes(queryText));
  });

  return {
    metrics: {
      totalRevenue,
      totalOrders: enrichedOrders.length,
      paidOrders,
      pendingOrders,
      failedOrders,
      confirmedParticipants: paidOrders,
      eventRevenueBreakdown: Array.from(eventStatsMap.values()).sort(
        (a, b) => b.revenue - a.revenue
      ),
    },
    orders: filteredOrders,
  };
}

export async function listRegistrations({ eventId = '', q = '' } = {}) {
  await ensureDbReady();
  const queryText = String(q || '').trim().toLowerCase();

  if (useTestStore) {
    const store = readTestStore();
    return store.registrations
      .filter((row) => {
        if (eventId && eventId !== 'all' && row.event_id !== eventId) return false;
        if (!queryText) return true;
        return [
          row.student_name,
          row.college_name,
          row.email,
          row.mobile,
          row.registration_code,
          row.team_name || '',
        ].some((val) => String(val || '').toLowerCase().includes(queryText));
      })
      .sort((a, b) => Number(b.id) - Number(a.id))
      .map(mapRegistrationRow);
  }

  let query = supabase
    .from('registrations')
    .select(
      'id, registration_code, student_name, college_name, department, year_of_study, email, mobile, event_id, event_title, team_name, team_members_json, payment_status, payment_method, payment_reference, fee_amount, created_at, checked_in_at, checked_in_by, bundle_code'
    )
    .order('id', { ascending: false });

  if (eventId && eventId !== 'all') {
    query = query.eq('event_id', eventId);
  }

  if (queryText) {
    const safe = queryText.replace(/[,()%*\\]/g, ' ').trim();
    if (safe) {
      query = query.or(
        `student_name.ilike.%${safe}%,college_name.ilike.%${safe}%,email.ilike.%${safe}%,mobile.ilike.%${safe}%,registration_code.ilike.%${safe}%,team_name.ilike.%${safe}%`
      );
    }
  }

  const { data, error } = await query;
  if (error) throw error;
  return (data || []).map(mapRegistrationRow);
}

export async function getRegistrationByCode(registrationCode) {
  await ensureDbReady();
  const clean = String(registrationCode || '').trim().toUpperCase();
  if (!clean) return null;

  if (useTestStore) {
    const store = readTestStore();
    const row = store.registrations.find(
      (r) => String(r.registration_code).toUpperCase() === clean
    );
    return row ? mapRegistrationRow(row) : null;
  }

  const { data, error } = await supabase
    .from('registrations')
    .select(
      'id, registration_code, student_name, college_name, department, year_of_study, email, mobile, event_id, event_title, team_name, team_members_json, payment_status, payment_method, payment_reference, fee_amount, created_at, checked_in_at, checked_in_by, bundle_code'
    )
    .eq('registration_code', clean)
    .maybeSingle();
  if (error) throw error;
  return data ? mapRegistrationRow(data) : null;
}

export async function markRegistrationCheckedIn(registrationCode, checkedInBy = 'organizer') {
  await ensureDbReady();
  const clean = String(registrationCode || '').trim().toUpperCase();
  if (!clean) return { found: false };

  const actor = String(checkedInBy || 'organizer').slice(0, 64);

  if (useTestStore) {
    const store = readTestStore();
    const row = store.registrations.find(
      (r) => String(r.registration_code).toUpperCase() === clean
    );
    if (!row) return { found: false };
    if (row.checked_in_at) {
      return { found: true, alreadyCheckedIn: true, registration: mapRegistrationRow(row) };
    }
    row.checked_in_at = new Date().toISOString();
    row.checked_in_by = actor;
    writeTestStore(store);
    return { found: true, alreadyCheckedIn: false, registration: mapRegistrationRow(row) };
  }

  const existing = await getRegistrationByCode(clean);
  if (!existing) return { found: false };
  if (existing.checkedInAt) {
    return { found: true, alreadyCheckedIn: true, registration: existing };
  }

  const nowIso = new Date().toISOString();
  const { data: updated, error } = await supabase
    .from('registrations')
    .update({ checked_in_at: nowIso, checked_in_by: actor })
    .eq('registration_code', clean)
    .is('checked_in_at', null)
    .select(
      'id, registration_code, student_name, college_name, department, year_of_study, email, mobile, event_id, event_title, team_name, team_members_json, payment_status, payment_method, payment_reference, fee_amount, created_at, checked_in_at, checked_in_by, bundle_code'
    )
    .maybeSingle();
  if (error) throw error;

  if (!updated) {
    const latest = await getRegistrationByCode(clean);
    return latest
      ? { found: true, alreadyCheckedIn: true, registration: latest }
      : { found: false };
  }

  return {
    found: true,
    alreadyCheckedIn: false,
    registration: mapRegistrationRow(updated),
  };
}

export async function deleteRegistrationById(id) {
  await ensureDbReady();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return false;

  if (useTestStore) {
    const store = readTestStore();
    const before = store.registrations.length;
    store.registrations = store.registrations.filter((r) => Number(r.id) !== numericId);
    writeTestStore(store);
    return store.registrations.length < before;
  }

  const { data, error } = await supabase
    .from('registrations')
    .delete()
    .eq('id', numericId)
    .select('id');
  if (error) throw error;
  return Array.isArray(data) && data.length > 0;
}

export async function createInquiryRecord(record) {
  await ensureDbReady();

  if (useTestStore) {
    const store = readTestStore();
    store.seq.inquiries += 1;
    store.inquiries.push({
      id: store.seq.inquiries,
      reference_code: record.referenceCode,
      name: record.name,
      email: record.email,
      organization: record.organization || null,
      topic: record.topic,
      message: record.message,
      created_at: record.createdAt,
    });
    writeTestStore(store);
    return;
  }

  const { error } = await supabase.from('inquiries').insert({
    reference_code: record.referenceCode,
    name: record.name,
    email: record.email,
    organization: record.organization || null,
    topic: record.topic,
    message: record.message,
    created_at: record.createdAt,
  });
  if (error) throw error;
}

export async function listInquiries() {
  await ensureDbReady();

  if (useTestStore) {
    const store = readTestStore();
    return [...store.inquiries]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .map((row) => ({
        id: Number(row.id),
        referenceCode: row.reference_code,
        name: row.name,
        email: row.email,
        organization: row.organization,
        topic: row.topic,
        message: row.message,
        createdAt: row.created_at,
      }));
  }

  const { data, error } = await supabase
    .from('inquiries')
    .select('id, reference_code, name, email, organization, topic, message, created_at')
    .order('id', { ascending: false });
  if (error) throw error;

  return (data || []).map((row) => ({
    id: Number(row.id),
    referenceCode: row.reference_code,
    name: row.name,
    email: row.email,
    organization: row.organization,
    topic: row.topic,
    message: row.message,
    createdAt: row.created_at,
  }));
}

export async function checkDatabaseReady() {
  try {
    await ensureDbReady();
    if (useTestStore) return true;
    const { error } = await supabase.from('site_content').select('key').limit(1);
    return !error;
  } catch {
    return false;
  }
}

export async function getPublicStats() {
  await ensureDbReady();

  if (useTestStore) {
    const store = readTestStore();
    return { totalRegistrations: store.registrations.length };
  }

  const { count, error } = await supabase
    .from('registrations')
    .select('id', { count: 'exact' })
    .limit(1);
  if (error) throw error;
  return { totalRegistrations: Number(count || 0) };
}

// ---------- Security Audit, Brute-Force Lockout & Auto-IP Quarantine ----------

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const THREAT_WINDOW_MS = 15 * 60 * 1000;
const AUTO_BAN_THRESHOLD = 6;
const IP_BAN_DURATION_MS = 30 * 60 * 1000;

function buildLoginAttemptKeys(ipAddress, username) {
  const keys = [];
  if (ipAddress) keys.push(`ip:${String(ipAddress).trim()}`);
  const cleanUser = String(username || '').trim().toLowerCase();
  if (cleanUser) keys.push(`user:${cleanUser}`);
  return keys;
}

export async function checkLoginLockout(ipAddress, username) {
  await ensureDbReady();
  const now = Date.now();
  const keys = buildLoginAttemptKeys(ipAddress, username);
  let maxLockedUntil = 0;

  if (useTestStore) {
    const store = readTestStore();
    for (const key of keys) {
      const row = store.login_attempts[key];
      if (row && Number(row.locked_until) > now && Number(row.locked_until) > maxLockedUntil) {
        maxLockedUntil = Number(row.locked_until);
      }
    }
  } else {
    const { data, error } = await supabase
      .from('login_attempts')
      .select('attempt_key, locked_until')
      .in('attempt_key', keys);
    if (error) throw error;
    for (const row of data || []) {
      if (Number(row.locked_until) > now && Number(row.locked_until) > maxLockedUntil) {
        maxLockedUntil = Number(row.locked_until);
      }
    }
  }

  if (maxLockedUntil > now) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)),
    };
  }
  return { locked: false, retryAfterSeconds: 0 };
}

export async function recordLoginFailure(ipAddress, username) {
  await ensureDbReady();
  const now = Date.now();
  const keys = buildLoginAttemptKeys(ipAddress, username);
  let maxFailCount = 0;
  let maxLockedUntil = 0;

  if (useTestStore) {
    const store = readTestStore();
    for (const key of keys) {
      const existing = store.login_attempts[key];
      let failCount = 1;
      let firstFailAt = now;
      if (existing && now - Number(existing.first_fail_at) <= LOGIN_WINDOW_MS) {
        failCount = Number(existing.fail_count) + 1;
        firstFailAt = Number(existing.first_fail_at);
      }
      const lockedUntil = failCount >= MAX_LOGIN_FAILURES ? now + LOGIN_LOCKOUT_MS : 0;
      store.login_attempts[key] = {
        attempt_key: key,
        fail_count: failCount,
        first_fail_at: firstFailAt,
        locked_until: lockedUntil,
        last_attempt_at: now,
      };
      if (failCount > maxFailCount) maxFailCount = failCount;
      if (lockedUntil > maxLockedUntil) maxLockedUntil = lockedUntil;
    }
    writeTestStore(store);
  } else {
    const { data: existingRows, error } = await supabase
      .from('login_attempts')
      .select('attempt_key, fail_count, first_fail_at')
      .in('attempt_key', keys);
    if (error) throw error;

    const existingMap = new Map((existingRows || []).map((r) => [r.attempt_key, r]));
    const upserts = [];

    for (const key of keys) {
      const existing = existingMap.get(key);
      let failCount = 1;
      let firstFailAt = now;
      if (existing && now - Number(existing.first_fail_at) <= LOGIN_WINDOW_MS) {
        failCount = Number(existing.fail_count) + 1;
        firstFailAt = Number(existing.first_fail_at);
      }
      const lockedUntil = failCount >= MAX_LOGIN_FAILURES ? now + LOGIN_LOCKOUT_MS : 0;
      upserts.push({
        attempt_key: key,
        fail_count: failCount,
        first_fail_at: firstFailAt,
        locked_until: lockedUntil,
        last_attempt_at: now,
      });
      if (failCount > maxFailCount) maxFailCount = failCount;
      if (lockedUntil > maxLockedUntil) maxLockedUntil = lockedUntil;
    }

    const { error: upsertErr } = await supabase
      .from('login_attempts')
      .upsert(upserts, { onConflict: 'attempt_key' });
    if (upsertErr) throw upsertErr;
  }

  return {
    locked: maxLockedUntil > now,
    failCount: maxFailCount,
    remainingAttempts: Math.max(0, MAX_LOGIN_FAILURES - maxFailCount),
    retryAfterSeconds:
      maxLockedUntil > now ? Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)) : 0,
  };
}

export async function clearLoginFailures(ipAddress, username) {
  await ensureDbReady();
  const keys = buildLoginAttemptKeys(ipAddress, username);
  if (keys.length === 0) return;

  if (useTestStore) {
    const store = readTestStore();
    for (const key of keys) {
      delete store.login_attempts[key];
    }
    writeTestStore(store);
    return;
  }

  const { error } = await supabase.from('login_attempts').delete().in('attempt_key', keys);
  if (error) throw error;
}

export async function isIpQuarantined(ipAddress) {
  await ensureDbReady();
  if (!ipAddress) return { blocked: false };
  const cleanIp = String(ipAddress).trim();
  const now = Date.now();

  let row = null;
  if (useTestStore) {
    const store = readTestStore();
    row = store.blocked_ips[cleanIp] || null;
  } else {
    const { data, error } = await supabase
      .from('blocked_ips')
      .select('ip_address, reason, hit_count, blocked_until, created_at')
      .eq('ip_address', cleanIp)
      .maybeSingle();
    if (error) {
      if (isMissingTableError(error)) return { blocked: false };
      throw error;
    }
    row = data;
  }

  if (!row || Number(row.blocked_until) <= now) {
    return { blocked: false };
  }
  return {
    blocked: true,
    reason: row.reason,
    retryAfterSeconds: Math.max(1, Math.ceil((Number(row.blocked_until) - now) / 1000)),
  };
}

export async function recordSecurityEvent({
  eventType,
  severity = 'medium',
  ipAddress = 'unknown',
  method = 'GET',
  path: reqPath = '/',
  detail = '',
  userAgent = '',
}) {
  await ensureDbReady();
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const safeIp = String(ipAddress || 'unknown').slice(0, 64);

  const eventRow = {
    event_type: String(eventType || 'SECURITY_EVENT').slice(0, 64),
    severity: String(severity || 'medium').slice(0, 16),
    ip_address: safeIp,
    method: String(method || 'GET').slice(0, 12),
    path: String(reqPath || '/').slice(0, 200),
    detail: String(detail || '').slice(0, 240),
    user_agent: String(userAgent || '').slice(0, 180),
    created_at: nowIso,
  };

  let autoBlocked = false;

  if (useTestStore) {
    const store = readTestStore();
    store.seq.security_events += 1;
    store.security_events.push({ id: store.seq.security_events, ...eventRow });
    if (store.security_events.length > 1500) {
      store.security_events = store.security_events.slice(-1500);
    }

    if ((severity === 'high' || severity === 'critical') && safeIp !== 'unknown') {
      const windowIso = new Date(now - THREAT_WINDOW_MS).toISOString();
      const threatCount = store.security_events.filter(
        (e) =>
          e.ip_address === safeIp &&
          (e.severity === 'high' || e.severity === 'critical') &&
          e.created_at >= windowIso
      ).length;
      if (threatCount >= AUTO_BAN_THRESHOLD) {
        const prev = store.blocked_ips[safeIp];
        store.blocked_ips[safeIp] = {
          ip_address: safeIp,
          reason: `Auto-quarantined after ${threatCount} malicious security events (${eventType})`,
          hit_count: Number(prev?.hit_count || 0) + 1,
          blocked_until: now + IP_BAN_DURATION_MS,
          created_at: prev?.created_at || nowIso,
        };
        autoBlocked = true;
      }
    }
    writeTestStore(store);
    return { autoBlocked };
  }

  const { error: insErr } = await supabase.from('security_events').insert(eventRow);
  if (insErr) {
    if (isMissingTableError(insErr)) return { autoBlocked: false };
    throw insErr;
  }

  if ((severity === 'high' || severity === 'critical') && safeIp !== 'unknown') {
    const windowIso = new Date(now - THREAT_WINDOW_MS).toISOString();
    const { count, error: cntErr } = await supabase
      .from('security_events')
      .select('id', { count: 'exact' })
      .eq('ip_address', safeIp)
      .in('severity', ['high', 'critical'])
      .gte('created_at', windowIso)
      .limit(1);
    if (cntErr) throw cntErr;

    const threatCount = Number(count || 0);
    if (threatCount >= AUTO_BAN_THRESHOLD) {
      const { data: existingBan } = await supabase
        .from('blocked_ips')
        .select('hit_count')
        .eq('ip_address', safeIp)
        .maybeSingle();

      const { error: banErr } = await supabase.from('blocked_ips').upsert(
        {
          ip_address: safeIp,
          reason: `Auto-quarantined after ${threatCount} malicious security events (${eventType})`,
          hit_count: Number(existingBan?.hit_count || 0) + 1,
          blocked_until: now + IP_BAN_DURATION_MS,
          created_at: nowIso,
        },
        { onConflict: 'ip_address' }
      );
      if (banErr) throw banErr;
      autoBlocked = true;
    }
  }

  return { autoBlocked };
}

export async function unblockIpAddress(ipAddress) {
  await ensureDbReady();
  const cleanIp = String(ipAddress || '').trim();
  if (!cleanIp) return false;

  if (useTestStore) {
    const store = readTestStore();
    const existed = Boolean(store.blocked_ips[cleanIp]);
    delete store.blocked_ips[cleanIp];
    delete store.login_attempts[`ip:${cleanIp}`];
    writeTestStore(store);
    return existed;
  }

  const { data, error } = await supabase
    .from('blocked_ips')
    .delete()
    .eq('ip_address', cleanIp)
    .select('ip_address');
  if (error) throw error;

  await supabase.from('login_attempts').delete().eq('attempt_key', `ip:${cleanIp}`);
  return Array.isArray(data) && data.length > 0;
}

export async function getSecurityOverview(limit = 40) {
  await ensureDbReady();
  const now = Date.now();
  const cutoff24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 40));

  let totalThreats = 0;
  let criticalCount = 0;
  let highCount = 0;
  let blockedIps = [];
  let lockedLogins = [];
  let recentEvents = [];

  if (useTestStore) {
    const store = readTestStore();
    const events24h = store.security_events.filter((e) => e.created_at >= cutoff24h);
    totalThreats = events24h.length;
    criticalCount = events24h.filter((e) => e.severity === 'critical').length;
    highCount = events24h.filter((e) => e.severity === 'high').length;

    blockedIps = Object.values(store.blocked_ips)
      .filter((b) => Number(b.blocked_until) > now)
      .sort((a, b) => Number(b.blocked_until) - Number(a.blocked_until))
      .map((b) => ({
        ipAddress: b.ip_address,
        reason: b.reason,
        hitCount: Number(b.hit_count || 1),
        retryAfterSeconds: Math.max(1, Math.ceil((Number(b.blocked_until) - now) / 1000)),
        createdAt: b.created_at,
      }));

    lockedLogins = Object.values(store.login_attempts)
      .filter((l) => Number(l.locked_until) > now)
      .sort((a, b) => Number(b.locked_until) - Number(a.locked_until))
      .map((l) => ({
        key: l.attempt_key,
        failCount: Number(l.fail_count || 0),
        retryAfterSeconds: Math.max(1, Math.ceil((Number(l.locked_until) - now) / 1000)),
      }));

    recentEvents = [...store.security_events]
      .sort((a, b) => Number(b.id) - Number(a.id))
      .slice(0, safeLimit)
      .map((e) => ({
        id: Number(e.id),
        eventType: e.event_type,
        severity: e.severity,
        ipAddress: e.ip_address,
        method: e.method,
        path: e.path,
        detail: e.detail,
        createdAt: e.created_at,
      }));
  } else {
    const [
      totalRes,
      critRes,
      highRes,
      blockedRes,
      lockedRes,
      eventsRes,
    ] = await Promise.all([
      supabase
        .from('security_events')
        .select('id', { count: 'exact' })
        .gte('created_at', cutoff24h)
        .limit(1),
      supabase
        .from('security_events')
        .select('id', { count: 'exact' })
        .eq('severity', 'critical')
        .gte('created_at', cutoff24h)
        .limit(1),
      supabase
        .from('security_events')
        .select('id', { count: 'exact' })
        .eq('severity', 'high')
        .gte('created_at', cutoff24h)
        .limit(1),
      supabase
        .from('blocked_ips')
        .select('ip_address, reason, hit_count, blocked_until, created_at')
        .gt('blocked_until', now)
        .order('blocked_until', { ascending: false }),
      supabase
        .from('login_attempts')
        .select('attempt_key, fail_count, locked_until')
        .gt('locked_until', now)
        .order('locked_until', { ascending: false }),
      supabase
        .from('security_events')
        .select('id, event_type, severity, ip_address, method, path, detail, created_at')
        .order('id', { ascending: false })
        .limit(safeLimit),
    ]);

    if (totalRes.error) throw totalRes.error;
    if (critRes.error) throw critRes.error;
    if (highRes.error) throw highRes.error;
    if (blockedRes.error) throw blockedRes.error;
    if (lockedRes.error) throw lockedRes.error;
    if (eventsRes.error) throw eventsRes.error;

    totalThreats = Number(totalRes.count || 0);
    criticalCount = Number(critRes.count || 0);
    highCount = Number(highRes.count || 0);

    blockedIps = (blockedRes.data || []).map((b) => ({
      ipAddress: b.ip_address,
      reason: b.reason,
      hitCount: Number(b.hit_count || 1),
      retryAfterSeconds: Math.max(1, Math.ceil((Number(b.blocked_until) - now) / 1000)),
      createdAt: b.created_at,
    }));

    lockedLogins = (lockedRes.data || []).map((l) => ({
      key: l.attempt_key,
      failCount: Number(l.fail_count || 0),
      retryAfterSeconds: Math.max(1, Math.ceil((Number(l.locked_until) - now) / 1000)),
    }));

    recentEvents = (eventsRes.data || []).map((e) => ({
      id: Number(e.id),
      eventType: e.event_type,
      severity: e.severity,
      ipAddress: e.ip_address,
      method: e.method,
      path: e.path,
      detail: e.detail,
      createdAt: e.created_at,
    }));
  }

  return {
    posture: {
      wafPayloadInspection: true,
      persistentBruteForceLockout: true,
      csrfDoubleSubmitAndOrigin: true,
      sessionTokenVersionRevocation: true,
      autoIpQuarantineThreshold: AUTO_BAN_THRESHOLD,
      ipQuarantineMinutes: Math.round(IP_BAN_DURATION_MS / 60000),
      maxLoginFailures: MAX_LOGIN_FAILURES,
      dbDriver: getDbInfo().driver,
      persistentDb: getDbInfo().persistent,
    },
    stats24h: {
      totalThreats,
      critical: criticalCount,
      high: highCount,
    },
    blockedIps,
    lockedLogins,
    recentEvents,
  };
}
