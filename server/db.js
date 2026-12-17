import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isVercel = Boolean(process.env.VERCEL);

export const dataDir = isVercel
  ? path.join(os.tmpdir(), 'sarvam27-data')
  : path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const supabaseUrl = String(process.env.SUPABASE_URL || '').trim();
const supabaseKey = String(
  process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || ''
).trim();
const testStoreFile = String(process.env.SARVAM_TEST_STORE_FILE || '').trim();

const useTestStore = Boolean(testStoreFile);
const supabase =
  !useTestStore && supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

if (!useTestStore && !supabase) {
  console.warn(
    '[SARVAM-DB] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. Set them in .env or Vercel Environment Variables and run supabase/schema.sql.'
  );
}

// ---------- Isolated JSON Test Store (only used by server/security-check.js) ----------

function readTestStore() {
  if (!fs.existsSync(testStoreFile)) {
    return {
      seq: { registrations: 0, inquiries: 0, admin_users: 0, security_events: 0 },
      registrations: [],
      inquiries: [],
      admin_users: [],
      site_content: {},
      login_attempts: {},
      security_events: [],
      blocked_ips: {},
    };
  }
  return JSON.parse(fs.readFileSync(testStoreFile, 'utf8'));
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
      'Supabase is not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }
  return true;
}

export function getDbInfo() {
  if (useTestStore) return { driver: 'test-store', persistent: false };
  if (supabase) return { driver: 'supabase', persistent: true };
  return { driver: 'unconfigured', persistent: false };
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

  const { count, error } = await supabase
    .from('admin_users')
    .select('id', { count: 'exact', head: true });
  if (error) throw error;

  if (Number(count || 0) === 0) {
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
    .select('id', { count: 'exact', head: true });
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
    if (error) throw error;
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
  if (insErr) throw insErr;

  if ((severity === 'high' || severity === 'critical') && safeIp !== 'unknown') {
    const windowIso = new Date(now - THREAT_WINDOW_MS).toISOString();
    const { count, error: cntErr } = await supabase
      .from('security_events')
      .select('id', { count: 'exact', head: true })
      .eq('ip_address', safeIp)
      .in('severity', ['high', 'critical'])
      .gte('created_at', windowIso);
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
        .select('id', { count: 'exact', head: true })
        .gte('created_at', cutoff24h),
      supabase
        .from('security_events')
        .select('id', { count: 'exact', head: true })
        .eq('severity', 'critical')
        .gte('created_at', cutoff24h),
      supabase
        .from('security_events')
        .select('id', { count: 'exact', head: true })
        .eq('severity', 'high')
        .gte('created_at', cutoff24h),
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
