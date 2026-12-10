import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const dataDir = path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = process.env.SARVAM_DB_PATH || path.join(dataDir, 'sarvam27.sqlite');
const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  PRAGMA synchronous = NORMAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS registrations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    registration_code TEXT NOT NULL UNIQUE,
    student_name TEXT NOT NULL,
    college_name TEXT NOT NULL,
    department TEXT NOT NULL,
    year_of_study TEXT NOT NULL,
    email TEXT NOT NULL,
    email_normalized TEXT NOT NULL,
    mobile TEXT NOT NULL,
    mobile_normalized TEXT NOT NULL,
    event_id TEXT NOT NULL,
    event_title TEXT NOT NULL,
    team_name TEXT,
    team_members_json TEXT NOT NULL DEFAULT '[]',
    payment_status TEXT NOT NULL,
    payment_method TEXT,
    payment_reference TEXT,
    fee_amount INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_email_event
    ON registrations (email_normalized, event_id);

  CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_mobile_event
    ON registrations (mobile_normalized, event_id);

  CREATE TABLE IF NOT EXISTS inquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reference_code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    organization TEXT,
    topic TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'Organizer',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS site_content (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS login_attempts (
    attempt_key TEXT PRIMARY KEY,
    fail_count INTEGER NOT NULL DEFAULT 0,
    first_fail_at INTEGER NOT NULL,
    locked_until INTEGER NOT NULL DEFAULT 0,
    last_attempt_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS security_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    severity TEXT NOT NULL,
    ip_address TEXT NOT NULL,
    method TEXT NOT NULL,
    path TEXT NOT NULL,
    detail TEXT NOT NULL,
    user_agent TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_security_events_ip_id
    ON security_events (ip_address, id DESC);

  CREATE INDEX IF NOT EXISTS idx_security_events_created
    ON security_events (created_at DESC);

  CREATE TABLE IF NOT EXISTS blocked_ips (
    ip_address TEXT PRIMARY KEY,
    reason TEXT NOT NULL,
    hit_count INTEGER NOT NULL DEFAULT 1,
    blocked_until INTEGER NOT NULL,
    created_at TEXT NOT NULL
  );
`);

// Safe migration for existing databases missing admin_users.token_version
const adminColumns = db.prepare(`PRAGMA table_info(admin_users)`).all();
if (!adminColumns.some((col) => col.name === 'token_version')) {
  db.exec(`ALTER TABLE admin_users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1`);
}

// Safe migration for existing databases missing registrations check-in columns
const regColumns = db.prepare(`PRAGMA table_info(registrations)`).all();
if (!regColumns.some((col) => col.name === 'checked_in_at')) {
  db.exec(`ALTER TABLE registrations ADD COLUMN checked_in_at TEXT`);
}
if (!regColumns.some((col) => col.name === 'checked_in_by')) {
  db.exec(`ALTER TABLE registrations ADD COLUMN checked_in_by TEXT`);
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

const findDuplicateByEmailStmt = db.prepare(`
  SELECT id FROM registrations
  WHERE email_normalized = ? AND event_id = ?
  LIMIT 1
`);

const findDuplicateByMobileStmt = db.prepare(`
  SELECT id FROM registrations
  WHERE mobile_normalized = ? AND event_id = ?
  LIMIT 1
`);

const insertRegistrationStmt = db.prepare(`
  INSERT INTO registrations (
    registration_code,
    student_name,
    college_name,
    department,
    year_of_study,
    email,
    email_normalized,
    mobile,
    mobile_normalized,
    event_id,
    event_title,
    team_name,
    team_members_json,
    payment_status,
    payment_method,
    payment_reference,
    fee_amount,
    created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

const countRegistrationsStmt = db.prepare(`
  SELECT COUNT(*) as total FROM registrations
`);

const insertInquiryStmt = db.prepare(`
  INSERT INTO inquiries (
    reference_code,
    name,
    email,
    organization,
    topic,
    message,
    created_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?)
`);

const countAdminUsersStmt = db.prepare(`SELECT COUNT(*) as total FROM admin_users`);
const getAdminByUsernameStmt = db.prepare(
  `SELECT id, username, password_hash, role, token_version, updated_at FROM admin_users WHERE username = ? LIMIT 1`
);
const insertAdminStmt = db.prepare(
  `INSERT OR IGNORE INTO admin_users (username, password_hash, role, token_version, updated_at) VALUES (?, ?, ?, 1, ?)`
);
const updateAdminPasswordStmt = db.prepare(
  `UPDATE admin_users SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE username = ?`
);
const bumpTokenVersionStmt = db.prepare(
  `UPDATE admin_users SET token_version = token_version + 1, updated_at = ? WHERE username = ?`
);

const getSiteContentStmt = db.prepare(
  `SELECT value_json, updated_at FROM site_content WHERE key = ? LIMIT 1`
);
const upsertSiteContentStmt = db.prepare(`
  INSERT INTO site_content (key, value_json, updated_at)
  VALUES (?, ?, ?)
  ON CONFLICT(key) DO UPDATE SET
    value_json = excluded.value_json,
    updated_at = excluded.updated_at
`);

const deleteRegistrationStmt = db.prepare(`DELETE FROM registrations WHERE id = ?`);
const listInquiriesStmt = db.prepare(`
  SELECT id, reference_code, name, email, organization, topic, message, created_at
  FROM inquiries
  ORDER BY id DESC
`);

export function seedAdminIfEmpty(defaultUsername, defaultPassword) {
  const row = countAdminUsersStmt.get();
  if (Number(row?.total || 0) === 0) {
    const hash = hashPassword(defaultPassword);
    insertAdminStmt.run(
      String(defaultUsername).trim().toLowerCase(),
      hash,
      'Organizer',
      new Date().toISOString()
    );
  }
}

export function authenticateAdmin(username, plainPassword) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const user = getAdminByUsernameStmt.get(cleanUser);
  if (!user) return null;
  if (!verifyPasswordHash(plainPassword, user.password_hash)) return null;
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    tokenVersion: Number(user.token_version || 1),
  };
}

export function getAdminUser(username) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const user = getAdminByUsernameStmt.get(cleanUser);
  if (!user) return null;
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    tokenVersion: Number(user.token_version || 1),
    updatedAt: user.updated_at,
  };
}

export function changeAdminPassword(username, currentPassword, newPassword) {
  const cleanUser = String(username || '').trim().toLowerCase();
  const user = getAdminByUsernameStmt.get(cleanUser);
  if (!user || !verifyPasswordHash(currentPassword, user.password_hash)) {
    return null;
  }
  const nextHash = hashPassword(newPassword);
  updateAdminPasswordStmt.run(nextHash, new Date().toISOString(), cleanUser);
  return getAdminUser(cleanUser);
}

export function revokeAdminSessions(username) {
  const cleanUser = String(username || '').trim().toLowerCase();
  bumpTokenVersionStmt.run(new Date().toISOString(), cleanUser);
  return getAdminUser(cleanUser);
}

export function getStoredContent(key, fallbackSeed) {
  const row = getSiteContentStmt.get(key);
  if (!row) {
    const seededAt = new Date().toISOString();
    db.prepare(
      `INSERT OR IGNORE INTO site_content (key, value_json, updated_at) VALUES (?, ?, ?)`
    ).run(key, JSON.stringify(fallbackSeed), seededAt);
    const reRead = getSiteContentStmt.get(key);
    if (reRead) {
      try {
        return JSON.parse(reRead.value_json);
      } catch {
        return fallbackSeed;
      }
    }
    return fallbackSeed;
  }
  try {
    return JSON.parse(row.value_json);
  } catch {
    return fallbackSeed;
  }
}

export function setStoredContent(key, valueObj) {
  upsertSiteContentStmt.run(key, JSON.stringify(valueObj), new Date().toISOString());
  return valueObj;
}

export function checkDuplicateRegistration({ email, mobile, eventId }) {
  const emailNorm = normalizeEmail(email);
  const mobileNorm = normalizeMobile(mobile);

  if (emailNorm) {
    const emailHit = findDuplicateByEmailStmt.get(emailNorm, eventId);
    if (emailHit) {
      return {
        duplicate: true,
        field: 'email',
        message: 'This email address is already registered for the selected event.',
      };
    }
  }

  if (mobileNorm && mobileNorm.length >= 10) {
    const mobileHit = findDuplicateByMobileStmt.get(mobileNorm, eventId);
    if (mobileHit) {
      return {
        duplicate: true,
        field: 'mobile',
        message: 'This mobile number is already registered for the selected event.',
      };
    }
  }

  return { duplicate: false };
}

export function createRegistrationRecord(record) {
  const emailNorm = normalizeEmail(record.email);
  const mobileNorm = normalizeMobile(record.mobile);

  db.exec('BEGIN IMMEDIATE');
  try {
    const emailDup = findDuplicateByEmailStmt.get(emailNorm, record.eventId);
    if (emailDup) {
      db.exec('ROLLBACK');
      const err = new Error('This email address is already registered for the selected event.');
      err.code = 'DUPLICATE_EMAIL';
      throw err;
    }

    const mobileDup = findDuplicateByMobileStmt.get(mobileNorm, record.eventId);
    if (mobileDup) {
      db.exec('ROLLBACK');
      const err = new Error('This mobile number is already registered for the selected event.');
      err.code = 'DUPLICATE_MOBILE';
      throw err;
    }

    insertRegistrationStmt.run(
      record.registrationCode,
      record.studentName,
      record.collegeName,
      record.department,
      record.yearOfStudy,
      record.email,
      emailNorm,
      record.mobile,
      mobileNorm,
      record.eventId,
      record.eventTitle,
      record.teamName || null,
      JSON.stringify(record.teamMembers || []),
      record.paymentStatus,
      record.paymentMethod || null,
      record.paymentReference || null,
      record.feeAmount || 0,
      record.createdAt
    );

    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback error if transaction already closed
    }
    if (String(err.message || '').includes('UNIQUE constraint failed')) {
      const dupErr = new Error('Duplicate registration detected for this event.');
      dupErr.code = 'DUPLICATE_CONSTRAINT';
      throw dupErr;
    }
    throw err;
  }
}

export function listRegistrations({ eventId = '', q = '' } = {}) {
  const conditions = [];
  const params = [];

  if (eventId && eventId !== 'all') {
    conditions.push('event_id = ?');
    params.push(eventId);
  }

  const query = String(q || '').trim().toLowerCase();
  if (query) {
    const pattern = `%${query}%`;
    conditions.push(
      '(LOWER(student_name) LIKE ? OR LOWER(college_name) LIKE ? OR LOWER(email) LIKE ? OR mobile LIKE ? OR LOWER(registration_code) LIKE ? OR LOWER(COALESCE(team_name, "")) LIKE ?)'
    );
    params.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const stmt = db.prepare(`
    SELECT
      id,
      registration_code,
      student_name,
      college_name,
      department,
      year_of_study,
      email,
      mobile,
      event_id,
      event_title,
      team_name,
      team_members_json,
      payment_status,
      payment_method,
      payment_reference,
      fee_amount,
      created_at,
      checked_in_at,
      checked_in_by
    FROM registrations
    ${whereClause}
    ORDER BY id DESC
  `);

  return stmt.all(...params).map((row) => mapRegistrationRow(row));
}

function mapRegistrationRow(row) {
  let teamMembers = [];
  try {
    teamMembers = JSON.parse(row.team_members_json || '[]');
  } catch {
    teamMembers = [];
  }
  return {
    id: row.id,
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
    feeAmount: row.fee_amount,
    createdAt: row.created_at,
    checkedInAt: row.checked_in_at || null,
    checkedInBy: row.checked_in_by || null,
  };
}

const getRegistrationByCodeStmt = db.prepare(`
  SELECT
    id,
    registration_code,
    student_name,
    college_name,
    department,
    year_of_study,
    email,
    mobile,
    event_id,
    event_title,
    team_name,
    team_members_json,
    payment_status,
    payment_method,
    payment_reference,
    fee_amount,
    created_at,
    checked_in_at,
    checked_in_by
  FROM registrations
  WHERE UPPER(registration_code) = ?
  LIMIT 1
`);

const markCheckedInStmt = db.prepare(`
  UPDATE registrations
  SET checked_in_at = ?, checked_in_by = ?
  WHERE UPPER(registration_code) = ?
`);

export function getRegistrationByCode(registrationCode) {
  const clean = String(registrationCode || '').trim().toUpperCase();
  if (!clean) return null;
  const row = getRegistrationByCodeStmt.get(clean);
  return row ? mapRegistrationRow(row) : null;
}

export function markRegistrationCheckedIn(registrationCode, checkedInBy = 'organizer') {
  const clean = String(registrationCode || '').trim().toUpperCase();
  if (!clean) return { found: false };

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = getRegistrationByCodeStmt.get(clean);
    if (!existing) {
      db.exec('ROLLBACK');
      return { found: false };
    }
    if (existing.checked_in_at) {
      db.exec('COMMIT');
      return {
        found: true,
        alreadyCheckedIn: true,
        registration: mapRegistrationRow(existing),
      };
    }

    const nowIso = new Date().toISOString();
    markCheckedInStmt.run(nowIso, String(checkedInBy || 'organizer').slice(0, 64), clean);
    const updated = getRegistrationByCodeStmt.get(clean);
    db.exec('COMMIT');
    return {
      found: true,
      alreadyCheckedIn: false,
      registration: mapRegistrationRow(updated),
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

export function deleteRegistrationById(id) {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return false;
  const info = deleteRegistrationStmt.run(numericId);
  return info.changes > 0;
}

export function createInquiryRecord(record) {
  insertInquiryStmt.run(
    record.referenceCode,
    record.name,
    record.email,
    record.organization || null,
    record.topic,
    record.message,
    record.createdAt
  );
}

export function listInquiries() {
  return listInquiriesStmt.all().map((row) => ({
    id: row.id,
    referenceCode: row.reference_code,
    name: row.name,
    email: row.email,
    organization: row.organization,
    topic: row.topic,
    message: row.message,
    createdAt: row.created_at,
  }));
}

const healthProbeStmt = db.prepare(`SELECT 1 AS ok`);

export function checkDatabaseReady() {
  try {
    const row = healthProbeStmt.get();
    return row?.ok === 1;
  } catch {
    return false;
  }
}

export function getPublicStats() {
  const row = countRegistrationsStmt.get();
  return { totalRegistrations: Number(row?.total || 0) };
}

// ---------- Security Audit, Brute-Force Lockout & Auto-IP Quarantine ----------

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_LOGIN_FAILURES = 5;
const LOGIN_LOCKOUT_MS = 15 * 60 * 1000;
const THREAT_WINDOW_MS = 15 * 60 * 1000;
const AUTO_BAN_THRESHOLD = 6;
const IP_BAN_DURATION_MS = 30 * 60 * 1000;

const getLoginAttemptStmt = db.prepare(
  `SELECT attempt_key, fail_count, first_fail_at, locked_until, last_attempt_at FROM login_attempts WHERE attempt_key = ? LIMIT 1`
);
const upsertLoginAttemptStmt = db.prepare(`
  INSERT INTO login_attempts (attempt_key, fail_count, first_fail_at, locked_until, last_attempt_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(attempt_key) DO UPDATE SET
    fail_count = excluded.fail_count,
    first_fail_at = excluded.first_fail_at,
    locked_until = excluded.locked_until,
    last_attempt_at = excluded.last_attempt_at
`);
const deleteLoginAttemptStmt = db.prepare(`DELETE FROM login_attempts WHERE attempt_key = ?`);
const listActiveLockoutsStmt = db.prepare(
  `SELECT attempt_key, fail_count, locked_until FROM login_attempts WHERE locked_until > ? ORDER BY locked_until DESC`
);

const insertSecurityEventStmt = db.prepare(`
  INSERT INTO security_events (event_type, severity, ip_address, method, path, detail, user_agent, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);
const countRecentThreatsByIpStmt = db.prepare(`
  SELECT COUNT(*) AS total FROM security_events
  WHERE ip_address = ?
    AND severity IN ('high', 'critical')
    AND created_at >= ?
`);
const listSecurityEventsStmt = db.prepare(`
  SELECT id, event_type, severity, ip_address, method, path, detail, user_agent, created_at
  FROM security_events
  ORDER BY id DESC
  LIMIT ?
`);
const trimSecurityEventsStmt = db.prepare(`
  DELETE FROM security_events
  WHERE id NOT IN (SELECT id FROM security_events ORDER BY id DESC LIMIT 1500)
`);
const count24hSecurityStatsStmt = db.prepare(`
  SELECT
    COUNT(*) AS total,
    SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) AS critical_count,
    SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) AS high_count
  FROM security_events
  WHERE created_at >= ?
`);

const getBlockedIpStmt = db.prepare(
  `SELECT ip_address, reason, hit_count, blocked_until, created_at FROM blocked_ips WHERE ip_address = ? LIMIT 1`
);
const upsertBlockedIpStmt = db.prepare(`
  INSERT INTO blocked_ips (ip_address, reason, hit_count, blocked_until, created_at)
  VALUES (?, ?, ?, ?, ?)
  ON CONFLICT(ip_address) DO UPDATE SET
    reason = excluded.reason,
    hit_count = blocked_ips.hit_count + 1,
    blocked_until = excluded.blocked_until
`);
const listBlockedIpsStmt = db.prepare(
  `SELECT ip_address, reason, hit_count, blocked_until, created_at FROM blocked_ips WHERE blocked_until > ? ORDER BY blocked_until DESC`
);
const deleteBlockedIpStmt = db.prepare(`DELETE FROM blocked_ips WHERE ip_address = ?`);

function buildLoginAttemptKeys(ipAddress, username) {
  const keys = [];
  if (ipAddress) keys.push(`ip:${String(ipAddress).trim()}`);
  const cleanUser = String(username || '').trim().toLowerCase();
  if (cleanUser) keys.push(`user:${cleanUser}`);
  return keys;
}

export function checkLoginLockout(ipAddress, username) {
  const now = Date.now();
  const keys = buildLoginAttemptKeys(ipAddress, username);
  let maxLockedUntil = 0;

  for (const key of keys) {
    const row = getLoginAttemptStmt.get(key);
    if (row && Number(row.locked_until) > now && Number(row.locked_until) > maxLockedUntil) {
      maxLockedUntil = Number(row.locked_until);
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

export function recordLoginFailure(ipAddress, username) {
  const now = Date.now();
  const keys = buildLoginAttemptKeys(ipAddress, username);
  let maxFailCount = 0;
  let maxLockedUntil = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const key of keys) {
      const existing = getLoginAttemptStmt.get(key);
      let failCount = 1;
      let firstFailAt = now;

      if (existing && now - Number(existing.first_fail_at) <= LOGIN_WINDOW_MS) {
        failCount = Number(existing.fail_count) + 1;
        firstFailAt = Number(existing.first_fail_at);
      }

      const lockedUntil =
        failCount >= MAX_LOGIN_FAILURES ? now + LOGIN_LOCKOUT_MS : 0;

      upsertLoginAttemptStmt.run(key, failCount, firstFailAt, lockedUntil, now);
      if (failCount > maxFailCount) maxFailCount = failCount;
      if (lockedUntil > maxLockedUntil) maxLockedUntil = lockedUntil;
    }
    db.exec('COMMIT');
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }

  return {
    locked: maxLockedUntil > now,
    failCount: maxFailCount,
    remainingAttempts: Math.max(0, MAX_LOGIN_FAILURES - maxFailCount),
    retryAfterSeconds:
      maxLockedUntil > now ? Math.max(1, Math.ceil((maxLockedUntil - now) / 1000)) : 0,
  };
}

export function clearLoginFailures(ipAddress, username) {
  for (const key of buildLoginAttemptKeys(ipAddress, username)) {
    deleteLoginAttemptStmt.run(key);
  }
}

export function isIpQuarantined(ipAddress) {
  if (!ipAddress) return { blocked: false };
  const row = getBlockedIpStmt.get(String(ipAddress).trim());
  const now = Date.now();
  if (!row || Number(row.blocked_until) <= now) {
    return { blocked: false };
  }
  return {
    blocked: true,
    reason: row.reason,
    retryAfterSeconds: Math.max(1, Math.ceil((Number(row.blocked_until) - now) / 1000)),
  };
}

export function recordSecurityEvent({
  eventType,
  severity = 'medium',
  ipAddress = 'unknown',
  method = 'GET',
  path: reqPath = '/',
  detail = '',
  userAgent = '',
}) {
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const safeIp = String(ipAddress || 'unknown').slice(0, 64);

  insertSecurityEventStmt.run(
    String(eventType || 'SECURITY_EVENT').slice(0, 64),
    String(severity || 'medium').slice(0, 16),
    safeIp,
    String(method || 'GET').slice(0, 12),
    String(reqPath || '/').slice(0, 200),
    String(detail || '').slice(0, 240),
    String(userAgent || '').slice(0, 180),
    nowIso
  );

  // Periodically prune old audit records to cap database size
  if (now % 25 === 0) {
    trimSecurityEventsStmt.run();
  }

  let autoBlocked = false;
  if ((severity === 'high' || severity === 'critical') && safeIp !== 'unknown') {
    const windowIso = new Date(now - THREAT_WINDOW_MS).toISOString();
    const row = countRecentThreatsByIpStmt.get(safeIp, windowIso);
    const threatCount = Number(row?.total || 0);
    if (threatCount >= AUTO_BAN_THRESHOLD) {
      upsertBlockedIpStmt.run(
        safeIp,
        `Auto-quarantined after ${threatCount} malicious security events (${eventType})`,
        1,
        now + IP_BAN_DURATION_MS,
        nowIso
      );
      autoBlocked = true;
    }
  }

  return { autoBlocked };
}

export function unblockIpAddress(ipAddress) {
  const cleanIp = String(ipAddress || '').trim();
  if (!cleanIp) return false;
  const info = deleteBlockedIpStmt.run(cleanIp);
  deleteLoginAttemptStmt.run(`ip:${cleanIp}`);
  return info.changes > 0;
}

export function getSecurityOverview(limit = 40) {
  const now = Date.now();
  const cutoff24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const stats = count24hSecurityStatsStmt.get(cutoff24h) || {};

  const blockedIps = listBlockedIpsStmt.all(now).map((b) => ({
    ipAddress: b.ip_address,
    reason: b.reason,
    hitCount: Number(b.hit_count || 1),
    retryAfterSeconds: Math.max(1, Math.ceil((Number(b.blocked_until) - now) / 1000)),
    createdAt: b.created_at,
  }));

  const lockedLogins = listActiveLockoutsStmt.all(now).map((l) => ({
    key: l.attempt_key,
    failCount: Number(l.fail_count || 0),
    retryAfterSeconds: Math.max(1, Math.ceil((Number(l.locked_until) - now) / 1000)),
  }));

  const recentEvents = listSecurityEventsStmt.all(Math.max(1, Math.min(100, Number(limit) || 40))).map((e) => ({
    id: e.id,
    eventType: e.event_type,
    severity: e.severity,
    ipAddress: e.ip_address,
    method: e.method,
    path: e.path,
    detail: e.detail,
    createdAt: e.created_at,
  }));

  return {
    posture: {
      wafPayloadInspection: true,
      sqliteBruteForceLockout: true,
      csrfDoubleSubmitAndOrigin: true,
      sessionTokenVersionRevocation: true,
      autoIpQuarantineThreshold: AUTO_BAN_THRESHOLD,
      ipQuarantineMinutes: Math.round(IP_BAN_DURATION_MS / 60000),
      maxLoginFailures: MAX_LOGIN_FAILURES,
    },
    stats24h: {
      totalThreats: Number(stats.total || 0),
      critical: Number(stats.critical_count || 0),
      high: Number(stats.high_count || 0),
    },
    blockedIps,
    lockedLogins,
    recentEvents,
  };
}

export default db;
