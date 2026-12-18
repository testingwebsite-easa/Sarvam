import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn, execSync } from 'node:child_process';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rootDir = path.resolve(import.meta.dirname, '..');

function rawHttpRequest({
  host = '127.0.0.1',
  port,
  localAddress,
  method = 'GET',
  reqPath = '/',
  headers = {},
  body = '',
}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: host,
        port,
        ...(localAddress ? { localAddress } : {}),
        method,
        path: reqPath,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {}
          resolve({
            status: res.statusCode,
            headers: res.headers,
            text,
            json,
          });
        });
      }
    );
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

function killTree(pid) {
  if (!pid) return;
  try {
    if (process.platform === 'win32') {
      execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' });
    } else {
      process.kill(-pid, 'SIGKILL');
    }
  } catch {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {}
  }
}

async function main() {
  const testPort = Number(process.env.SEC_TEST_PORT || 3094);
  const workerBasePort = testPort + 200;
  const tmpStore = path.join(os.tmpdir(), `sarvam-sec-audit-${process.pid}.json`);
  const baseUrl = `http://127.0.0.1:${testPort}`;

  let lbProc = null;
  const results = [];
  const pass = (name, detail) => {
    results.push({ name, status: 'PASS', detail });
    console.log(`  ✓ [PASS] ${name}${detail ? ` — ${detail}` : ''}`);
  };

  try {
    console.log('\n[SARVAM-27 Security Check] Launching isolated Load Balancer + 2 Workers...\n');

    lbProc = spawn('node', ['server/load-balancer.js'], {
      cwd: rootDir,
      detached: process.platform !== 'win32',
      env: {
        ...process.env,
        PORT: String(testPort),
        HOST: '127.0.0.1',
        LB_BASE_PORT: String(workerBasePort),
        LB_WORKERS: '2',
        SARVAM_TEST_STORE_FILE: tmpStore,
        ADMIN_USERNAME: 'admin',
        ADMIN_PASSWORD: 'sarvam2027admin',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let ready = false;
    for (let i = 0; i < 40; i++) {
      try {
        const res = await rawHttpRequest({ port: testPort, reqPath: '/api/lb/health' });
        if (res.status === 200 && res.json?.healthyWorkers === 2) {
          ready = true;
          break;
        }
      } catch {}
      await wait(250);
    }
    assert.ok(ready, 'Load balancer failed to become ready for security check');

    // 1. Security Response Headers & Info-Leakage Check
    {
      const healthRes = await rawHttpRequest({ port: testPort, reqPath: '/api/health' });
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers['x-powered-by'], undefined);
      assert.equal(healthRes.headers['x-frame-options'], 'DENY');
      assert.equal(healthRes.headers['x-content-type-options'], 'nosniff');
      assert.equal(healthRes.headers['referrer-policy'], 'no-referrer');
      assert.ok(healthRes.headers['permissions-policy']?.includes('camera=()'));
      assert.ok(healthRes.headers['content-security-policy']?.includes("object-src 'none'"));

      const adminMetaRes = await rawHttpRequest({ port: testPort, reqPath: '/api/admin/me' });
      assert.ok(adminMetaRes.headers['cache-control']?.includes('no-store'));
      assert.ok(adminMetaRes.headers['x-robots-tag']?.includes('noindex'));
      pass('HTTP Security Headers & Anti-Leak', 'Helmet, CSP, Permissions-Policy, Cache-Control verified');
    }

    // 2. Authenticate clean admin session for admin checks (before IP quarantine tests)
    let adminCookiePair = '';
    let adminCsrfToken = '';
    {
      const loginRes = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/admin/login',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: 'admin', password: 'sarvam2027admin' }),
      });
      assert.equal(loginRes.status, 200);
      const setCookies = loginRes.headers['set-cookie'] || [];
      adminCookiePair = setCookies.map((c) => c.split(';')[0]).join('; ');
      adminCsrfToken = loginRes.json?.csrfToken || '';
      assert.ok(adminCookiePair.includes('sarvam_admin_session='));
      assert.ok(adminCookiePair.includes('sarvam_csrf='));
      assert.ok(adminCsrfToken.length >= 32);
    }

    // Detect if simulated attacker IP 127.0.0.2 works on this OS loopback so attacker tests don't block 127.0.0.1 prematurely
    let attackerLocalIp;
    try {
      const probe = await rawHttpRequest({
        port: testPort,
        localAddress: '127.0.0.2',
        reqPath: '/api/health/live',
      });
      if (probe.status === 200) attackerLocalIp = '127.0.0.2';
    } catch {}

    // 3. SQL Injection Probes Blocked
    {
      const qSqli = await rawHttpRequest({
        port: testPort,
        localAddress: attackerLocalIp,
        reqPath: '/api/registrations/check?eventId=solo-dance&email=' + encodeURIComponent("' OR 1=1--"),
      });
      assert.equal(qSqli.status, 403);
      assert.equal(qSqli.json?.code, 'SECURITY_POLICY_VIOLATION');

      const bodySqli = await rawHttpRequest({
        port: testPort,
        localAddress: attackerLocalIp,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Probe',
          email: 'probe@example.com',
          topic: 'General Query',
          message: "hello'; DROP TABLE registrations; --",
        }),
      });
      assert.equal(bodySqli.status, 403);
      pass('SQL Injection WAF', 'Blocked query & JSON body SQLi attempts (403)');
    }

    // 4. XSS & Script Injection Probes Blocked
    {
      const xss1 = await rawHttpRequest({
        port: testPort,
        localAddress: attackerLocalIp,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '<script>alert(1)</script>',
          email: 'xss@example.com',
          topic: 'General Query',
          message: 'Trying script injection <img src=x onerror=alert(document.cookie)>',
        }),
      });
      assert.equal(xss1.status, 403);
      pass('XSS & Event-Handler WAF', 'Blocked <script> / onerror= payloads (403)');
    }

    // 5. Path Traversal & Sensitive File Probes Blocked
    {
      for (const probePath of [
        '/.env',
        '/.git/config',
        '/.session-key',
        '/server/data/sarvam27.sqlite',
        '/../../etc/passwd',
        '/wp-login.php',
      ]) {
        const res = await rawHttpRequest({
          port: testPort,
          localAddress: attackerLocalIp,
          reqPath: probePath,
        });
        assert.equal(res.status, 403, `Expected 403 on sensitive path probe ${probePath}`);
      }
      pass('Path Traversal & Recon Blocker', 'Blocked .env, .git, .session-key, .sqlite, traversal (403)');
    }

    // 6. Prototype Pollution & Payload Depth Abuse Blocked
    {
      const protoRes = await rawHttpRequest({
        port: testPort,
        localAddress: attackerLocalIp,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: { 'Content-Type': 'application/json' },
        body: '{"__proto__":{"polluted":true},"name":"Test","email":"a@b.com","topic":"General Query","message":"Valid length message here"}',
      });
      assert.equal(protoRes.status, 403);

      let deepObj = { leaf: 'x' };
      for (let i = 0; i < 11; i++) deepObj = { nested: deepObj };
      const depthRes = await rawHttpRequest({
        port: testPort,
        localAddress: attackerLocalIp,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(deepObj),
      });
      assert.equal(depthRes.status, 403);
      pass('Prototype Pollution & Nesting DoS', 'Blocked __proto__ key & >8 nested payloads (403)');
    }

    // 7. HTTP Parameter Pollution, Method Tampering, Smuggling, Oversized Body & Malformed JSON
    {
      const hppRes = await rawHttpRequest({
        port: testPort,
        reqPath: '/api/registrations/check?eventId=solo-dance&eventId=group-dance',
      });
      assert.equal(hppRes.status, 400);
      assert.equal(hppRes.json?.code, 'PARAMETER_POLLUTION');

      const traceRes = await rawHttpRequest({
        port: testPort,
        method: 'TRACE',
        reqPath: '/api/health',
      });
      assert.equal(traceRes.status, 405);

      const bigBody = JSON.stringify({ pad: 'A'.repeat(145000) });
      const bigRes = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': String(Buffer.byteLength(bigBody)),
        },
        body: bigBody,
      });
      assert.equal(bigRes.status, 413);

      const badJsonRes = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: { 'Content-Type': 'application/json' },
        body: '{"broken": ',
      });
      assert.equal(badJsonRes.status, 400);
      assert.equal(badJsonRes.json?.code, 'MALFORMED_JSON');
      pass('Protocol & Parser Hardening', 'HPP (400), TRACE (405), >128KB flood (413), Malformed JSON (400)');
    }

    // 8. Cross-Origin CSRF & Content-Type Forgery Blocking
    {
      const badOrigin = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://evil-phishing-site.example',
        },
        body: JSON.stringify({
          name: 'CSRF Test',
          email: 'csrf@example.com',
          topic: 'General Query',
          message: 'Testing cross origin check cleanly',
        }),
      });
      assert.equal(badOrigin.status, 403);

      const crossSite = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: {
          'Content-Type': 'application/json',
          'Sec-Fetch-Site': 'cross-site',
        },
        body: JSON.stringify({
          name: 'CSRF Test',
          email: 'csrf@example.com',
          topic: 'General Query',
          message: 'Testing fetch metadata block cleanly',
        }),
      });
      assert.equal(crossSite.status, 403);

      const formCsrf = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/registrations',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'studentName=Hacker',
      });
      assert.equal(formCsrf.status, 415);
      pass('Cross-Origin & Content-Type CSRF Guard', 'Blocked rogue Origin (403), Sec-Fetch-Site (403), form POST (415)');
    }

    // 9. Unauthenticated Admin Block & Double-Submit X-CSRF-Token Check
    {
      for (const p of ['/api/admin/registrations', '/api/admin/security-status', '/api/admin/lb-status']) {
        const res = await rawHttpRequest({ port: testPort, reqPath: p });
        assert.equal(res.status, 401);
      }

      const missingCsrf = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/admin/events',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookiePair,
        },
        body: JSON.stringify({ title: 'Should Fail' }),
      });
      assert.equal(missingCsrf.status, 403);
      assert.equal(missingCsrf.json?.code, 'CSRF_INVALID');
      pass('Admin Auth & Double-Submit CSRF Token', 'Rejected missing cookie (401) and missing X-CSRF-Token (403)');
    }

    // 10. Password Rotation & Revoke Sessions Immediately Invalidate Old Cookies Across Workers
    {
      const rotateRes = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/admin/change-password',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookiePair,
          'X-CSRF-Token': adminCsrfToken,
        },
        body: JSON.stringify({
          currentPassword: 'sarvam2027admin',
          newPassword: 'SarvamStrong2027',
          confirmPassword: 'SarvamStrong2027',
        }),
      });
      assert.equal(rotateRes.status, 200);

      // Replay old token across multiple LB workers -> all must return 401!
      for (let i = 0; i < 3; i++) {
        const replayReg = await rawHttpRequest({
          port: testPort,
          reqPath: '/api/admin/registrations',
          headers: { Cookie: adminCookiePair },
        });
        assert.equal(replayReg.status, 401);
        const replayLb = await rawHttpRequest({
          port: testPort,
          reqPath: '/api/admin/lb-status',
          headers: { Cookie: adminCookiePair },
        });
        assert.equal(replayLb.status, 401);
      }

      // Refresh local test cookie from password change Set-Cookie response
      const nextCookies = rotateRes.headers['set-cookie'] || [];
      adminCookiePair = nextCookies.map((c) => c.split(';')[0]).join('; ');
      adminCsrfToken = rotateRes.json?.csrfToken || adminCsrfToken;
      pass('Session Token-Version Revocation', 'Old HMAC cookies invalidated immediately across all LB workers');
    }

    // 11. Legitimate Traffic Compatibility + Payment Bypass & Webhook Signature Guards
    {
      const inqRes = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/inquiries',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Ananya Krishnan',
          email: 'ananya.valid@example.edu',
          organization: 'EASA College of Engineering and Technology',
          topic: 'General Query',
          message: 'Checking legitimate inquiry submission compatibility with WAF.',
        }),
      });
      assert.equal(inqRes.status, 201);

      // Direct unverified pass bypass MUST be rejected with 402
      const bypassRes = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/registrations',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          studentName: 'Bypass Attempt',
          collegeName: 'EASA College of Engineering and Technology',
          department: 'ECE',
          yearOfStudy: 'II Year',
          email: 'bypass@example.edu',
          mobile: '9840012345',
          eventId: 'solo-dance',
          acceptedGuidelines: true,
        }),
      });
      assert.equal(bypassRes.status, 402);

      // Forged webhook signature MUST be rejected with 401
      const forgedWebhook = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/payments/webhook',
        headers: {
          'Content-Type': 'application/json',
          'x-webhook-timestamp': String(Date.now()),
          'x-webhook-signature': 'invalid-hmac-signature',
        },
        body: JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: 'SARVAM27-ORDER-FAKE' } } }),
      });
      assert.equal(forgedWebhook.status, 401);

      pass(
        'Legitimate Traffic & Payment Guards',
        'Valid inquiry (201), blocked unverified bypass (402), rejected forged webhook (401)'
      );
    }

    // 12. Persistent Brute-Force Login Lockout (5 fails -> 429 ACCOUNT_LOCKED)
    // Use distinct loopback IP 127.0.0.3 so 127.0.0.2's WAF IP quarantine doesn't preempt login lockout check
    let bruteLocalIp = attackerLocalIp;
    try {
      const p3 = await rawHttpRequest({
        port: testPort,
        localAddress: '127.0.0.3',
        reqPath: '/api/health/live',
      });
      if (p3.status === 200) bruteLocalIp = '127.0.0.3';
    } catch {}

    {
      let lockedResp = null;
      for (let i = 0; i < 6; i++) {
        const res = await rawHttpRequest({
          port: testPort,
          localAddress: bruteLocalIp,
          method: 'POST',
          reqPath: '/api/admin/login',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: 'brute_target_user',
            password: `WrongPass_${i}`,
          }),
        });
        if (res.status === 429) {
          lockedResp = res;
          break;
        }
      }
      assert.ok(lockedResp, 'Expected 429 ACCOUNT_LOCKED after repeated login failures');
      assert.equal(lockedResp.json?.code, 'ACCOUNT_LOCKED');
      assert.ok(lockedResp.headers['retry-after']);
      pass('Persistent Brute-Force Lockout', `Locked login at 429 after 5 failed attempts (Retry-After=${lockedResp.headers['retry-after']}s)`);
    }

    // 13. Auto-IP Quarantine & Admin Unblock Flow
    if (attackerLocalIp) {
      // Attacker IP (127.0.0.2) already triggered 6+ high/critical events above and is quarantined!
      const quarantinedRes = await rawHttpRequest({
        port: testPort,
        localAddress: attackerLocalIp,
        reqPath: '/api/events',
      });
      assert.equal(quarantinedRes.status, 403);
      assert.equal(quarantinedRes.json?.code, 'IP_BLOCKED');

      // Admin on 127.0.0.1 inspects security status and unblocks 127.0.0.2 cleanly
      const secStatus = await rawHttpRequest({
        port: testPort,
        reqPath: '/api/admin/security-status',
        headers: { Cookie: adminCookiePair },
      });
      assert.equal(secStatus.status, 200);
      assert.ok(secStatus.json.blockedIps.some((b) => b.ipAddress === attackerLocalIp));
      assert.ok(secStatus.json.stats24h.totalThreats >= 6);

      const unblockRes = await rawHttpRequest({
        port: testPort,
        method: 'POST',
        reqPath: '/api/admin/security/unblock',
        headers: {
          'Content-Type': 'application/json',
          Cookie: adminCookiePair,
          'X-CSRF-Token': adminCsrfToken,
        },
        body: JSON.stringify({ ipAddress: attackerLocalIp }),
      });
      assert.equal(unblockRes.status, 200);
      assert.equal(unblockRes.json.unblocked, true);

      const afterUnblock = await rawHttpRequest({
        port: testPort,
        localAddress: attackerLocalIp,
        reqPath: '/api/events',
      });
      assert.equal(afterUnblock.status, 200);
      pass('Auto-IP Quarantine & Admin Unblock', `Quarantined ${attackerLocalIp} (403 IP_BLOCKED) and restored via admin console`);
    } else {
      // Verify /api/admin/security-status directly before triggering self-quarantine
      const secStatus = await rawHttpRequest({
        port: testPort,
        reqPath: '/api/admin/security-status',
        headers: { Cookie: adminCookiePair },
      });
      assert.equal(secStatus.status, 200);
      assert.ok(secStatus.json.stats24h.totalThreats >= 6);
      assert.ok(secStatus.json.blockedIps.length >= 1 || secStatus.json.lockedLogins.length >= 1);
      pass('Security Audit Telemetry & Quarantine', `Logged ${secStatus.json.stats24h.totalThreats} threats cleanly in persistent store`);
    }

    console.log(
      `\n[SARVAM-27 Security Check] COMPLETE: ${results.length}/${results.length} security controls PASSED on ${baseUrl}\n`
    );
  } finally {
    killTree(lbProc?.pid);
    await wait(300);
    try {
      if (fs.existsSync(tmpStore)) fs.unlinkSync(tmpStore);
    } catch {}
  }
}

main().catch((err) => {
  console.error('\n[SARVAM-27 Security Check] FAILED:', err);
  process.exit(1);
});
