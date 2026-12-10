import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isVercel = Boolean(process.env.VERCEL);

export const dataDir = isVercel
  ? path.join(os.tmpdir(), 'sarvam27-data')
  : path.join(__dirname, 'data');

if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const tursoUrl = String(process.env.TURSO_DATABASE_URL || '').trim();
const tursoAuthToken = String(process.env.TURSO_AUTH_TOKEN || '').trim();
const dbPath = process.env.SARVAM_DB_PATH || path.join(dataDir, 'sarvam27.sqlite');

let driverType = 'node:sqlite';
let persistentDb = !isVercel;
let sqliteDb = null;
let libsqlClient = null;
let initPromise = null;

async function createDbAdapter() {
  if (tursoUrl) {
    const { createClient } = await import('@libsql/client');
    libsqlClient = createClient({
      url: tursoUrl,
      ...(tursoAuthToken ? { authToken: tursoAuthToken } : {}),
    });
    driverType = 'turso';
    persistentDb = true;
    return;
  }

  try {
    const { DatabaseSync } = await import('node:sqlite');
    sqliteDb = new DatabaseSync(dbPath);
    driverType = 'node:sqlite';
    persistentDb = !isVercel;
  } catch {
    const { createClient } = await import('@libsql/client');
    libsqlClient = createClient({
      url: `file:${dbPath}`,
    });
    driverType = isVercel ? 'libsql-tmp' : 'libsql-file';
    persistentDb = !isVercel;
  }
}

async function execStatements(sqlBatch) {
  if (sqliteDb) {
    sqliteDb.exec(sqlBatch);
    return;
  }
  const statements = sqlBatch
    .split(/;\s*(?:\r?\n|$)/)
    .map((s) => s.trim())
    .filter(Boolean);
  for (const sql of statements) {
    await libsqlClient.execute(sql);
  }
}

async function queryOne(sql, args = []) {
  if (sqliteDb) {
    return sqliteDb.prepare(sql).get(...args);
  }
  const res = await libsqlClient.execute({ sql, args });
  return res.rows[0] || undefined;
}

async function queryAll(sql, args = []) {
  if (sqliteDb) {
    return sqliteDb.prepare(sql).all(...args);
  }
  const res = await libsqlClient.execute({ sql, args });
  return res.rows;
}

async function executeSql(sql, args = []) {
  if (sqliteDb) {
    const info = sqliteDb.prepare(sql).run(...args);
    return { changes: Number(info?.changes || 0) };
  }
  const res = await libsqlClient.execute({ sql, args });
  return { changes: Number(res.rowsAffected || 0) };
}

async function runInTransaction(fn) {
  if (sqliteDb) {
    sqliteDb.exec('BEGIN IMMEDIATE');
    try {
      const tx = {
        get: (sql, args = []) => Promise.resolve(sqliteDb.prepare(sql).get(...args)),
        all: (sql, args = []) => Promise.resolve(sqliteDb.prepare(sql).all(...args)),
        run: (sql, args = []) => {
          const info = sqliteDb.prepare(sql).run(...args);
          return Promise.resolve({ changes: Number(info?.changes || 0) });
        },
      };
      const out = await fn(tx);
      sqliteDb.exec('COMMIT');
      return out;
    } catch (err) {
      try {
        sqliteDb.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }

  const txClient = await libsqlClient.transaction('write');
  try {
    const tx = {
      get: async (sql, args = []) => {
        const res = await txClient.execute({ sql, args });
        return res.rows[0] || undefined;
      },
      all: async (sql, args = []) => {
        const res = await txClient.execute({ sql, args });
        return res.rows;
      },
      run: async (sql, args = []) => {
        const res = await txClient.execute({ sql, args });
        return { changes: Number(res.rowsAffected || 0) };
      },
    };
    const out = await fn(tx);
    await txClient.commit();
    return out;
  } catch (err) {
    try {
      await txClient.rollback();
    } catch {}
    throw err;
  }
}

export async function ensureDbReady() {
  if (!initPromise) {
    initPromise = (async () => {
      await createDbAdapter();

      if (sqliteDb) {
        await execStatements(`
          PRAGMA journal_mode = WAL;
          PRAGMA busy_timeout = 5000;
          PRAGMA synchronous = NORMAL;
          PRAGMA foreign_keys = ON;
        `);
      }

      await execStatements(`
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
          created_at TEXT NOT NULL,
          checked_in_at TEXT,
          checked_in_by TEXT,
          bundle_code TEXT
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
          token_version INTEGER NOT NULL DEFAULT 1,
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

      const adminColumns = await queryAll(`PRAGMA table_info(admin_users)`);
      if (!adminColumns.some((col) => col.name === 'token_version')) {
        await execStatements(
          `ALTER TABLE admin_users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1`
        );
      }

      const regColumns = await queryAll(`PRAGMA table_info(registrations)`);
      if (!regColumns.some((col) => col.name === 'checked_in_at')) {
        await execStatements(`ALTER TABLE registrations ADD COLUMN checked_in_at TEXT`);
      }
      if (!regColumns.some((col) => col.name === 'checked_in_by')) {
        await execStatements(`ALTER TABLE registrations ADD COLUMN checked_in_by TEXT`);
      }
      if (!regColumns.some((col) => col.name === 'bundle_code')) {
        await execStatements(`ALTER TABLE registrations ADD COLUMN bundle_code TEXT`);
      }
    })();
  }
  return initPromise;
}

export function getDbInfo() {
  return { driver: driverType, persistent: persistentDb };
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
  const row = await queryOne(`SELECT COUNT(*) as total FROM admin_users`);
  if (Number(row?.total || 0) === 0) {
    const hash = hashPassword(defaultPassword);
    await executeSql(
      `INSERT OR IGNORE INTO admin_users (username, password_hash, role, token_version, updated_at) VALUES (?, ?, ?, 1, ?)`,
      [String(defaultUsername).trim().toLowerCase(), hash, 'Organizer', new Date().toISOString()]
    );
  }
}

export async function authenticateAdmin(username, plainPassword) {
  await ensureDbReady();
  const cleanUser = String(username || '').trim().toLowerCase();
  const user = await queryOne(
    `SELECT id, username, password_hash, role, token_version, updated_at FROM admin_users WHERE username = ? LIMIT 1`,
    [cleanUser]
  );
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
  const user = await queryOne(
    `SELECT id, username, password_hash, role, token_version, updated_at FROM admin_users WHERE username = ? LIMIT 1`,
    [cleanUser]
  );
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
  const user = await queryOne(
    `SELECT id, username, password_hash, role, token_version, updated_at FROM admin_users WHERE username = ? LIMIT 1`,
    [cleanUser]
  );
  if (!user || !verifyPasswordHash(currentPassword, user.password_hash)) {
    return null;
  }
  const nextHash = hashPassword(newPassword);
  await executeSql(
    `UPDATE admin_users SET password_hash = ?, token_version = token_version + 1, updated_at = ? WHERE username = ?`,
    [nextHash, new Date().toISOString(), cleanUser]
  );
  return getAdminUser(cleanUser);
}

export async function revokeAdminSessions(username) {
  await ensureDbReady();
  const cleanUser = String(username || '').trim().toLowerCase();
  await executeSql(
    `UPDATE admin_users SET token_version = token_version + 1, updated_at = ? WHERE username = ?`,
    [new Date().toISOString(), cleanUser]
  );
  return getAdminUser(cleanUser);
}

export async function getStoredContent(key, fallbackSeed) {
  await ensureDbReady();
  const row = await queryOne(`SELECT value_json, updated_at FROM site_content WHERE key = ? LIMIT 1`, [
    key,
  ]);
  if (!row) {
    const seededAt = new Date().toISOString();
    await executeSql(
      `INSERT OR IGNORE INTO site_content (key, value_json, updated_at) VALUES (?, ?, ?)`,
      [key, JSON.stringify(fallbackSeed), seededAt]
    );
    const reRead = await queryOne(
      `SELECT value_json, updated_at FROM site_content WHERE key = ? LIMIT 1`,
      [key]
    );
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

export async function setStoredContent(key, valueObj) {
  await ensureDbReady();
  await executeSql(
    `INSERT INTO site_content (key, value_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET
       value_json = excluded.value_json,
       updated_at = excluded.updated_at`,
    [key, JSON.stringify(valueObj), new Date().toISOString()]
  );
  return valueObj;
}

export async function checkDuplicateRegistration({ email, mobile, eventId, eventIds }) {
  await ensureDbReady();
  const emailNorm = normalizeEmail(email);
  const mobileNorm = normalizeMobile(mobile);
  const targetEventIds = Array.isArray(eventIds) && eventIds.length > 0
    ? eventIds.map((id) => String(id).trim()).filter(Boolean)
    : eventId
    ? [String(eventId).trim()]
    : [];

  const conflicts = [];

  for (const evId of targetEventIds) {
    if (emailNorm) {
      const emailHit = await queryOne(
        `SELECT id FROM registrations WHERE email_normalized = ? AND event_id = ? LIMIT 1`,
        [emailNorm, evId]
      );
      if (emailHit) {
        conflicts.push({
          eventId: evId,
          field: 'email',
          message: 'This email address is already registered for the selected event.',
        });
        continue;
      }
    }

    if (mobileNorm && mobileNorm.length >= 10) {
      const mobileHit = await queryOne(
        `SELECT id FROM registrations WHERE mobile_normalized = ? AND event_id = ? LIMIT 1`,
        [mobileNorm, evId]
      );
      if (mobileHit) {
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

  try {
    await runInTransaction(async (tx) => {
      for (const record of records) {
        const emailNorm = normalizeEmail(record.email);
        const mobileNorm = normalizeMobile(record.mobile);

        const emailDup = await tx.get(
          `SELECT id FROM registrations WHERE email_normalized = ? AND event_id = ? LIMIT 1`,
          [emailNorm, record.eventId]
        );
        if (emailDup) {
          const err = new Error(
            `This email address is already registered for ${record.eventTitle || record.eventId}.`
          );
          err.code = 'DUPLICATE_EMAIL';
          err.eventId = record.eventId;
          throw err;
        }

        const mobileDup = await tx.get(
          `SELECT id FROM registrations WHERE mobile_normalized = ? AND event_id = ? LIMIT 1`,
          [mobileNorm, record.eventId]
        );
        if (mobileDup) {
          const err = new Error(
            `This mobile number is already registered for ${record.eventTitle || record.eventId}.`
          );
          err.code = 'DUPLICATE_MOBILE';
          err.eventId = record.eventId;
          throw err;
        }

        await tx.run(
          `INSERT INTO registrations (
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
            created_at,
            bundle_code
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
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
            record.createdAt,
            record.bundleCode || null,
          ]
        );
      }
    });
  } catch (err) {
    const msg = String(err?.message || err?.cause?.message || '');
    if (msg.includes('UNIQUE constraint failed')) {
      const dupErr = new Error('Duplicate registration detected for one of the selected events.');
      dupErr.code = 'DUPLICATE_CONSTRAINT';
      throw dupErr;
    }
    throw err;
  }
}

export async function createRegistrationRecord(record) {
  return createRegistrationRecords([record]);
}

function mapRegistrationRow(row) {
  let teamMembers = [];
  try {
    teamMembers = JSON.parse(row.team_members_json || '[]');
  } catch {
    teamMembers = [];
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
  const rows = await queryAll(
    `SELECT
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
      checked_in_by,
      bundle_code
    FROM registrations
    ${whereClause}
    ORDER BY id DESC`,
    params
  );

  return rows.map((row) => mapRegistrationRow(row));
}

export async function getRegistrationByCode(registrationCode) {
  await ensureDbReady();
  const clean = String(registrationCode || '').trim().toUpperCase();
  if (!clean) return null;
  const row = await queryOne(
    `SELECT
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
      checked_in_by,
      bundle_code
    FROM registrations
    WHERE UPPER(registration_code) = ?
    LIMIT 1`,
    [clean]
  );
  return row ? mapRegistrationRow(row) : null;
}

export async function markRegistrationCheckedIn(registrationCode, checkedInBy = 'organizer') {
  await ensureDbReady();
  const clean = String(registrationCode || '').trim().toUpperCase();
  if (!clean) return { found: false };

  return runInTransaction(async (tx) => {
    const existing = await tx.get(
      `SELECT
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
        checked_in_by,
        bundle_code
      FROM registrations
      WHERE UPPER(registration_code) = ?
      LIMIT 1`,
      [clean]
    );
    if (!existing) {
      return { found: false };
    }
    if (existing.checked_in_at) {
      return {
        found: true,
        alreadyCheckedIn: true,
        registration: mapRegistrationRow(existing),
      };
    }

    const nowIso = new Date().toISOString();
    await tx.run(
      `UPDATE registrations SET checked_in_at = ?, checked_in_by = ? WHERE UPPER(registration_code) = ?`,
      [nowIso, String(checkedInBy || 'organizer').slice(0, 64), clean]
    );
    const updated = await tx.get(
      `SELECT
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
        checked_in_by,
        bundle_code
      FROM registrations
      WHERE UPPER(registration_code) = ?
      LIMIT 1`,
      [clean]
    );
    return {
      found: true,
      alreadyCheckedIn: false,
      registration: mapRegistrationRow(updated),
    };
  });
}

export async function deleteRegistrationById(id) {
  await ensureDbReady();
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return false;
  const info = await executeSql(`DELETE FROM registrations WHERE id = ?`, [numericId]);
  return info.changes > 0;
}

export async function createInquiryRecord(record) {
  await ensureDbReady();
  await executeSql(
    `INSERT INTO inquiries (
      reference_code,
      name,
      email,
      organization,
      topic,
      message,
      created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      record.referenceCode,
      record.name,
      record.email,
      record.organization || null,
      record.topic,
      record.message,
      record.createdAt,
    ]
  );
}

export async function listInquiries() {
  await ensureDbReady();
  const rows = await queryAll(
    `SELECT id, reference_code, name, email, organization, topic, message, created_at
     FROM inquiries
     ORDER BY id DESC`
  );
  return rows.map((row) => ({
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
    const row = await queryOne(`SELECT 1 AS ok`);
    return Number(row?.ok) === 1;
  } catch {
    return false;
  }
}

export async function getPublicStats() {
  await ensureDbReady();
  const row = await queryOne(`SELECT COUNT(*) as total FROM registrations`);
  return { totalRegistrations: Number(row?.total || 0) };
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

  for (const key of keys) {
    const row = await queryOne(
      `SELECT attempt_key, fail_count, first_fail_at, locked_until, last_attempt_at FROM login_attempts WHERE attempt_key = ? LIMIT 1`,
      [key]
    );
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

export async function recordLoginFailure(ipAddress, username) {
  await ensureDbReady();
  const now = Date.now();
  const keys = buildLoginAttemptKeys(ipAddress, username);
  let maxFailCount = 0;
  let maxLockedUntil = 0;

  await runInTransaction(async (tx) => {
    for (const key of keys) {
      const existing = await tx.get(
        `SELECT attempt_key, fail_count, first_fail_at, locked_until, last_attempt_at FROM login_attempts WHERE attempt_key = ? LIMIT 1`,
        [key]
      );
      let failCount = 1;
      let firstFailAt = now;

      if (existing && now - Number(existing.first_fail_at) <= LOGIN_WINDOW_MS) {
        failCount = Number(existing.fail_count) + 1;
        firstFailAt = Number(existing.first_fail_at);
      }

      const lockedUntil = failCount >= MAX_LOGIN_FAILURES ? now + LOGIN_LOCKOUT_MS : 0;

      await tx.run(
        `INSERT INTO login_attempts (attempt_key, fail_count, first_fail_at, locked_until, last_attempt_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(attempt_key) DO UPDATE SET
           fail_count = excluded.fail_count,
           first_fail_at = excluded.first_fail_at,
           locked_until = excluded.locked_until,
           last_attempt_at = excluded.last_attempt_at`,
        [key, failCount, firstFailAt, lockedUntil, now]
      );
      if (failCount > maxFailCount) maxFailCount = failCount;
      if (lockedUntil > maxLockedUntil) maxLockedUntil = lockedUntil;
    }
  });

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
  for (const key of buildLoginAttemptKeys(ipAddress, username)) {
    await executeSql(`DELETE FROM login_attempts WHERE attempt_key = ?`, [key]);
  }
}

export async function isIpQuarantined(ipAddress) {
  await ensureDbReady();
  if (!ipAddress) return { blocked: false };
  const row = await queryOne(
    `SELECT ip_address, reason, hit_count, blocked_until, created_at FROM blocked_ips WHERE ip_address = ? LIMIT 1`,
    [String(ipAddress).trim()]
  );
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

  await executeSql(
    `INSERT INTO security_events (event_type, severity, ip_address, method, path, detail, user_agent, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(eventType || 'SECURITY_EVENT').slice(0, 64),
      String(severity || 'medium').slice(0, 16),
      safeIp,
      String(method || 'GET').slice(0, 12),
      String(reqPath || '/').slice(0, 200),
      String(detail || '').slice(0, 240),
      String(userAgent || '').slice(0, 180),
      nowIso,
    ]
  );

  if (now % 25 === 0) {
    await executeSql(
      `DELETE FROM security_events WHERE id NOT IN (SELECT id FROM security_events ORDER BY id DESC LIMIT 1500)`
    );
  }

  let autoBlocked = false;
  if ((severity === 'high' || severity === 'critical') && safeIp !== 'unknown') {
    const windowIso = new Date(now - THREAT_WINDOW_MS).toISOString();
    const row = await queryOne(
      `SELECT COUNT(*) AS total FROM security_events WHERE ip_address = ? AND severity IN ('high', 'critical') AND created_at >= ?`,
      [safeIp, windowIso]
    );
    const threatCount = Number(row?.total || 0);
    if (threatCount >= AUTO_BAN_THRESHOLD) {
      await executeSql(
        `INSERT INTO blocked_ips (ip_address, reason, hit_count, blocked_until, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(ip_address) DO UPDATE SET
           reason = excluded.reason,
           hit_count = blocked_ips.hit_count + 1,
           blocked_until = excluded.blocked_until`,
        [
          safeIp,
          `Auto-quarantined after ${threatCount} malicious security events (${eventType})`,
          1,
          now + IP_BAN_DURATION_MS,
          nowIso,
        ]
      );
      autoBlocked = true;
    }
  }

  return { autoBlocked };
}

export async function unblockIpAddress(ipAddress) {
  await ensureDbReady();
  const cleanIp = String(ipAddress || '').trim();
  if (!cleanIp) return false;
  const info = await executeSql(`DELETE FROM blocked_ips WHERE ip_address = ?`, [cleanIp]);
  await executeSql(`DELETE FROM login_attempts WHERE attempt_key = ?`, [`ip:${cleanIp}`]);
  return info.changes > 0;
}

export async function getSecurityOverview(limit = 40) {
  await ensureDbReady();
  const now = Date.now();
  const cutoff24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const stats =
    (await queryOne(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) AS critical_count,
        SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) AS high_count
      FROM security_events
      WHERE created_at >= ?`,
      [cutoff24h]
    )) || {};

  const blockedRows = await queryAll(
    `SELECT ip_address, reason, hit_count, blocked_until, created_at FROM blocked_ips WHERE blocked_until > ? ORDER BY blocked_until DESC`,
    [now]
  );
  const blockedIps = blockedRows.map((b) => ({
    ipAddress: b.ip_address,
    reason: b.reason,
    hitCount: Number(b.hit_count || 1),
    retryAfterSeconds: Math.max(1, Math.ceil((Number(b.blocked_until) - now) / 1000)),
    createdAt: b.created_at,
  }));

  const lockedRows = await queryAll(
    `SELECT attempt_key, fail_count, locked_until FROM login_attempts WHERE locked_until > ? ORDER BY locked_until DESC`,
    [now]
  );
  const lockedLogins = lockedRows.map((l) => ({
    key: l.attempt_key,
    failCount: Number(l.fail_count || 0),
    retryAfterSeconds: Math.max(1, Math.ceil((Number(l.locked_until) - now) / 1000)),
  }));

  const eventRows = await queryAll(
    `SELECT id, event_type, severity, ip_address, method, path, detail, user_agent, created_at
     FROM security_events
     ORDER BY id DESC
     LIMIT ?`,
    [Math.max(1, Math.min(100, Number(limit) || 40))]
  );
  const recentEvents = eventRows.map((e) => ({
    id: Number(e.id),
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
      dbDriver: driverType,
      persistentDb,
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
