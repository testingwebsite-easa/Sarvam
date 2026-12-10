import './env.js';
import http from 'node:http';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { getStoredContent, isIpQuarantined, recordSecurityEvent, seedAdminIfEmpty } from './db.js';
import { verifyActiveSession } from './auth.js';
import { defaultEventsCatalog, defaultScheduleData } from './validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const LB_PORT = Number(process.env.PORT || 3001);
const LB_HOST = process.env.HOST || '0.0.0.0';
const BASE_WORKER_PORT = Number(process.env.LB_BASE_PORT || 3101);
const WORKER_COUNT = Math.max(
  2,
  Math.min(8, Number(process.env.LB_WORKERS || Math.min(4, os.cpus().length || 2)))
);
const HEALTH_INTERVAL_MS = 5000;
const REQUEST_TIMEOUT_MS = 15000;
const MAX_BODY_BYTES = 131072; // 128 KB edge payload cap
const ALLOWED_METHODS = new Set(['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'OPTIONS']);
const EDGE_PROBE_PATTERNS = [
  /\.\.[\\/]/,
  /%2e%2e/i,
  /\0/,
  /\/\.env\b/i,
  /\/\.git(?:\/|$)/i,
  /\/\.session-key\b/i,
  /\.sqlite(?:-wal|-shm)?$/i,
  /\/wp-login\.php\b/i,
];

// Pre-seed database & session secret cleanly in primary before spawning workers
await seedAdminIfEmpty(
  process.env.ADMIN_USERNAME || 'admin',
  process.env.ADMIN_PASSWORD || 'sarvam2027admin'
);
await getStoredContent('events', defaultEventsCatalog.events);
await getStoredContent('schedule', defaultScheduleData);

const workers = [];
let rrCursor = 0;
let totalRouted = 0;
let isShuttingDown = false;

const keepAliveAgent = new http.Agent({
  keepAlive: true,
  maxSockets: 128,
  keepAliveMsecs: 10000,
});

function spawnWorker(slotIndex) {
  const workerId = `worker-${slotIndex + 1}`;
  const workerPort = BASE_WORKER_PORT + slotIndex;

  const existing = workers[slotIndex] || {
    id: workerId,
    slotIndex,
    port: workerPort,
    pid: null,
    healthy: false,
    activeConnections: 0,
    totalHandled: 0,
    failures: 0,
    restarts: 0,
    process: null,
  };

  const child = spawn('node', ['server/index.js'], {
    cwd: rootDir,
    env: {
      ...process.env,
      PORT: String(workerPort),
      HOST: '127.0.0.1',
      WORKER_ID: workerId,
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  existing.process = child;
  existing.pid = child.pid;
  workers[slotIndex] = existing;

  child.stdout.on('data', (chunk) => {
    const text = chunk.toString().trim();
    if (text.includes('Listening on')) {
      existing.healthy = true;
      existing.failures = 0;
      console.log(`[SARVAM-LB] ${workerId} ready on 127.0.0.1:${workerPort} (pid ${child.pid})`);
    }
  });

  child.stderr.on('data', (chunk) => {
    const msg = chunk.toString().trim();
    if (msg) console.error(`[${workerId}] ${msg}`);
  });

  child.on('exit', (code, signal) => {
    existing.healthy = false;
    existing.pid = null;
    if (isShuttingDown) return;

    existing.restarts += 1;
    console.warn(
      `[SARVAM-LB] ${workerId} exited (code=${code}, signal=${signal}); respawning in 1000ms...`
    );
    setTimeout(() => {
      if (!isShuttingDown) spawnWorker(slotIndex);
    }, 1000);
  });
}

function probeWorkerHealth(worker) {
  if (!worker.pid) {
    worker.healthy = false;
    return;
  }
  const req = http.get(
    {
      hostname: '127.0.0.1',
      port: worker.port,
      path: '/api/health/ready',
      timeout: 2500,
    },
    (res) => {
      res.resume();
      if (res.statusCode === 200) {
        worker.healthy = true;
        worker.failures = 0;
      } else {
        worker.failures += 1;
        if (worker.failures >= 2) worker.healthy = false;
      }
    }
  );
  req.on('error', () => {
    worker.failures += 1;
    if (worker.failures >= 2) worker.healthy = false;
  });
  req.on('timeout', () => {
    req.destroy();
  });
}

function pickNextWorker(excludedIds = new Set()) {
  const candidates = workers.filter((w) => w.healthy && !excludedIds.has(w.id));
  if (candidates.length === 0) return null;

  // Least-connections with round-robin tie-breaking
  let minConn = Infinity;
  for (const w of candidates) {
    if (w.activeConnections < minConn) {
      minConn = w.activeConnections;
    }
  }
  const tied = candidates.filter((w) => w.activeConnections === minConn);
  const selected = tied[rrCursor % tied.length];
  rrCursor = (rrCursor + 1) % 1000000;
  return selected;
}

function sendJson(res, status, data, extraHeaders = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Load-Balancer': 'sarvam-l7',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    ...extraHeaders,
  });
  res.end(body);
}

function getEdgeClientIp(req) {
  const raw = String(req.socket?.remoteAddress || '127.0.0.1');
  const peer = raw.startsWith('::ffff:') ? raw.slice(7) : raw;
  if (process.env.TRUST_UPSTREAM_PROXY === 'true') {
    const xff = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (xff) return xff.startsWith('::ffff:') ? xff.slice(7) : xff;
  }
  return peer;
}

function proxyRequest(req, res, clientIp, attempt = 0, excludedIds = new Set()) {
  const target = pickNextWorker(excludedIds);
  if (!target) {
    return sendJson(res, 503, {
      ok: false,
      message: 'All backend workers are temporarily unavailable.',
    });
  }

  target.activeConnections += 1;
  target.totalHandled += 1;
  totalRouted += 1;

  // Prevent client X-Forwarded-For / X-Real-IP spoofing at L7 edge
  const upstreamHeaders = { ...req.headers };
  delete upstreamHeaders['x-forwarded-for'];
  delete upstreamHeaders['x-real-ip'];
  upstreamHeaders['x-forwarded-for'] = clientIp;
  upstreamHeaders['x-forwarded-host'] = req.headers.host || '';
  upstreamHeaders['x-forwarded-proto'] = 'http';
  upstreamHeaders['x-real-ip'] = clientIp;

  let settled = false;
  const decrement = () => {
    if (!settled) {
      settled = true;
      target.activeConnections = Math.max(0, target.activeConnections - 1);
    }
  };

  const proxyReq = http.request(
    {
      hostname: '127.0.0.1',
      port: target.port,
      path: req.url,
      method: req.method,
      headers: upstreamHeaders,
      agent: keepAliveAgent,
      timeout: REQUEST_TIMEOUT_MS,
    },
    (proxyRes) => {
      const headers = {
        ...proxyRes.headers,
        'x-load-balancer': 'sarvam-l7',
        'x-upstream-worker': target.id,
      };
      res.writeHead(proxyRes.statusCode || 502, headers);
      proxyRes.pipe(res);
      proxyRes.on('end', decrement);
      proxyRes.on('close', decrement);
    }
  );

  proxyReq.on('timeout', () => {
    proxyReq.destroy(new Error('Upstream worker timeout'));
  });

  proxyReq.on('error', (err) => {
    decrement();
    target.failures += 1;
    if (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET') {
      target.healthy = false;
    }

    // Automatic failover retry for idempotent GET/HEAD before headers sent
    const canRetry =
      !res.headersSent &&
      (req.method === 'GET' || req.method === 'HEAD') &&
      attempt < WORKER_COUNT - 1;

    if (canRetry) {
      excludedIds.add(target.id);
      return proxyRequest(req, res, clientIp, attempt + 1, excludedIds);
    }

    if (!res.headersSent) {
      sendJson(res, 502, {
        ok: false,
        message: 'Bad gateway: upstream worker failed to respond.',
      });
    } else {
      res.end();
    }
  });

  // Enforce streaming request body byte cap against chunked flood attacks
  let receivedBytes = 0;
  let abortedForSize = false;
  req.on('data', (chunk) => {
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_BODY_BYTES && !abortedForSize) {
      abortedForSize = true;
      proxyReq.destroy(new Error('Payload too large'));
      if (!res.headersSent) {
        sendJson(res, 413, {
          ok: false,
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request payload exceeds maximum permitted size (128 KB).',
        });
      }
    }
  });

  req.pipe(proxyReq);
  res.on('close', decrement);
}

for (let i = 0; i < WORKER_COUNT; i++) {
  spawnWorker(i);
}

const healthInterval = setInterval(() => {
  workers.forEach(probeWorkerHealth);
}, HEALTH_INTERVAL_MS);
healthInterval.unref();

const lbServer = http.createServer(async (req, res) => {
  const clientIp = getEdgeClientIp(req);
  const rawUrl = req.url || '/';
  const urlPath = rawUrl.split('?')[0];

  // 1. Block auto-quarantined IPs directly at L7 edge
  const quarantine = await isIpQuarantined(clientIp);
  if (quarantine.blocked) {
    return sendJson(
      res,
      403,
      {
        ok: false,
        code: 'IP_BLOCKED',
        retryAfterSeconds: quarantine.retryAfterSeconds,
        message: 'Access temporarily suspended due to repeated security violations.',
      },
      { 'Retry-After': String(quarantine.retryAfterSeconds) }
    );
  }

  // 2. Method allowlist & HTTP request smuggling guard
  if (!ALLOWED_METHODS.has(req.method)) {
    return sendJson(res, 405, { ok: false, code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed.' });
  }
  if (req.headers['transfer-encoding'] && req.headers['content-length']) {
    await recordSecurityEvent({
      eventType: 'SMUGGLING_ATTEMPT',
      severity: 'critical',
      ipAddress: clientIp,
      method: req.method,
      path: urlPath,
      detail: 'Conflicting Transfer-Encoding and Content-Length headers',
      userAgent: req.headers['user-agent'] || '',
    });
    return sendJson(res, 400, { ok: false, code: 'MALFORMED_HEADERS', message: 'Ambiguous framing headers rejected.' });
  }

  // 3. Enforce URI limit & sensitive path probes at edge
  if (rawUrl.length > 2048) {
    return sendJson(res, 414, { ok: false, code: 'URI_TOO_LONG', message: 'Request URI too long.' });
  }
  for (const rx of EDGE_PROBE_PATTERNS) {
    if (rx.test(rawUrl)) {
      await recordSecurityEvent({
        eventType: 'PATH_PROBE',
        severity: 'high',
        ipAddress: clientIp,
        method: req.method,
        path: urlPath,
        detail: `Edge blocked path probe: ${urlPath.slice(0, 120)}`,
        userAgent: req.headers['user-agent'] || '',
      });
      return sendJson(res, 403, { ok: false, code: 'SECURITY_POLICY_VIOLATION', message: 'Access denied.' });
    }
  }

  // 4. Reject declared oversized bodies before opening upstream connection
  const contentLength = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    return sendJson(res, 413, {
      ok: false,
      code: 'PAYLOAD_TOO_LARGE',
      message: 'Request payload exceeds maximum permitted size (128 KB).',
    });
  }

  // Lightweight load balancer public health summary
  if (req.method === 'GET' && urlPath === '/api/lb/health') {
    const healthyCount = workers.filter((w) => w.healthy).length;
    return sendJson(res, healthyCount > 0 ? 200 : 503, {
      ok: healthyCount > 0,
      algorithm: 'least_conn',
      healthyWorkers: healthyCount,
      totalWorkers: workers.length,
    });
  }

  // Protected telemetry endpoint for /admin Organizer Console
  if (req.method === 'GET' && urlPath === '/api/admin/lb-status') {
    const adminUser = await verifyActiveSession(req.headers.cookie);
    if (!adminUser) {
      return sendJson(
        res,
        401,
        {
          ok: false,
          code: 'UNAUTHORIZED',
          message: 'Authentication required.',
        },
        { 'Cache-Control': 'no-store' }
      );
    }

    return sendJson(
      res,
      200,
      {
        ok: true,
        mode: 'layer7-load-balancer',
        algorithm: 'least_conn',
        totalRouted,
        workers: workers.map((w) => ({
          id: w.id,
          port: w.port,
          pid: w.pid,
          healthy: w.healthy,
          activeConnections: w.activeConnections,
          totalHandled: w.totalHandled,
          restarts: w.restarts,
        })),
      },
      {
        'Cache-Control': 'no-store, no-cache, must-revalidate, private',
        'X-Robots-Tag': 'noindex, nofollow, noarchive',
      }
    );
  }

  return proxyRequest(req, res, clientIp);
});

lbServer.headersTimeout = 10000;
lbServer.requestTimeout = 20000;
lbServer.keepAliveTimeout = 15000;

lbServer.listen(LB_PORT, LB_HOST, () => {
  console.log(
    `[SARVAM-LB] Layer-7 Load Balancer (least_conn) listening on http://${LB_HOST}:${LB_PORT} -> ${WORKER_COUNT} workers (${BASE_WORKER_PORT}..${
      BASE_WORKER_PORT + WORKER_COUNT - 1
    })`
  );
});

function shutdown(signal) {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`[SARVAM-LB] Received ${signal}, draining load balancer and stopping workers...`);
  clearInterval(healthInterval);
  keepAliveAgent.destroy();

  lbServer.close(() => {
    for (const w of workers) {
      try {
        w.process?.kill('SIGTERM');
      } catch {}
    }
    process.exit(0);
  });

  setTimeout(() => {
    for (const w of workers) {
      try {
        w.process?.kill('SIGKILL');
      } catch {}
    }
    process.exit(1);
  }, 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
