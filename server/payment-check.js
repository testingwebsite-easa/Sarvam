import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const storeFile = path.join(os.tmpdir(), `sarvam-payment-test-${process.pid}.json`);
process.env.SARVAM_TEST_STORE_FILE = storeFile;
process.env.SARVAM_NO_LISTEN = '1';
process.env.CASHFREE_APP_ID = 'TEST_APP_ID';
process.env.CASHFREE_SECRET_KEY = 'test_cashfree_secret_key_for_hmac_verification';
process.env.CASHFREE_ENV = 'SANDBOX';
process.env.ADMIN_USERNAME = 'admin';
process.env.ADMIN_PASSWORD = 'sarvam2027admin';

// Mock Cashfree PG HTTP endpoints in-process so all payment states run deterministically
const mockCashfreeOrders = new Map();
const realFetch = globalThis.fetch;

globalThis.fetch = async (url, init = {}) => {
  const urlStr = String(url);
  if (!urlStr.startsWith('https://sandbox.cashfree.com/pg')) {
    return realFetch(url, init);
  }

  const headers = init.headers || {};
  assert.equal(headers['x-client-id'], process.env.CASHFREE_APP_ID);
  assert.equal(headers['x-client-secret'], process.env.CASHFREE_SECRET_KEY);

  if (urlStr === 'https://sandbox.cashfree.com/pg/orders' && init.method === 'POST') {
    const body = JSON.parse(init.body);
    const sessionId = `session_test_${body.order_id}`;
    const orderRecord = {
      cf_order_id: `CF_${Date.now()}`,
      order_id: body.order_id,
      order_amount: body.order_amount,
      order_currency: body.order_currency,
      order_status: 'ACTIVE',
      payment_session_id: sessionId,
      payments: [],
    };
    mockCashfreeOrders.set(body.order_id, orderRecord);
    return new Response(JSON.stringify(orderRecord), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const paymentsMatch = urlStr.match(/\/pg\/orders\/([^/]+)\/payments$/);
  if (paymentsMatch) {
    const orderId = decodeURIComponent(paymentsMatch[1]);
    const rec = mockCashfreeOrders.get(orderId);
    if (!rec) return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 });
    return new Response(JSON.stringify(rec.payments), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const orderMatch = urlStr.match(/\/pg\/orders\/([^/]+)$/);
  if (orderMatch) {
    const orderId = decodeURIComponent(orderMatch[1]);
    const rec = mockCashfreeOrders.get(orderId);
    if (!rec) return new Response(JSON.stringify({ message: 'Not found' }), { status: 404 });
    return new Response(JSON.stringify(rec), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  return new Response('Unhandled mock path', { status: 404 });
};

const { default: app, ensureServerBootstrapped } = await import('./index.js');
await ensureServerBootstrapped();

const server = app.listen(0, '127.0.0.1');
await new Promise((resolve) => server.once('listening', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

function signWebhook(bodyStr, timestamp) {
  return crypto
    .createHmac('sha256', process.env.CASHFREE_SECRET_KEY)
    .update(`${timestamp}${bodyStr}`, 'utf8')
    .digest('base64');
}

function pass(label, detail) {
  console.log(`  ✓ [PASS] ${label} — ${detail}`);
}

try {
  // 1. Safe Gateway Config Endpoint (no secrets exposed)
  const cfg = await fetch(`${baseUrl}/api/payments/config`).then((r) => r.json());
  assert.equal(cfg.ok, true);
  assert.equal(cfg.mode, 'sandbox');
  assert.equal(cfg.appId, undefined);
  assert.equal(cfg.secretKey, undefined);
  pass('Payment Config Safe Exposure', 'Returns sandbox mode without exposing keys');

  // 2. Price Manipulation Defense + Multi-event Sum Calculation + Idempotency
  const eventsRes = await fetch(`${baseUrl}/api/events`).then((r) => r.json());
  const soloDance = eventsRes.events.find((e) => e.id === 'solo-dance'); // Rs 200
  const soloSinging = eventsRes.events.find((e) => e.id === 'solo-singing'); // Rs 200
  const photo = eventsRes.events.find((e) => e.id === 'photography'); // Rs 150
  const expectedSum = Number(soloDance.feeAmount) + Number(soloSinging.feeAmount) + Number(photo.feeAmount);

  const idemp = 'idemp-multi-test-001';
  const order1Res = await fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentName: 'Kavya Nair',
      collegeName: 'EASA College of Engineering and Technology',
      department: 'CSE',
      yearOfStudy: 'III Year',
      email: 'kavya.nair@example.edu',
      mobile: '9876500112',
      // Attempt tampered amount from frontend — backend MUST ignore it!
      totalAmount: 1,
      amount: 1,
      events: [
        { eventId: soloDance.id },
        { eventId: soloSinging.id },
        { eventId: photo.id },
      ],
      acceptedGuidelines: true,
      idempotencyKey: idemp,
    }),
  });
  const order1 = await order1Res.json();
  assert.equal(order1Res.status, 201);
  assert.equal(order1.amount, expectedSum);
  assert.ok(order1.orderId.startsWith('SARVAM27-ORDER-'));
  assert.ok(order1.paymentSessionId);

  // Duplicate button click with same idempotencyKey returns SAME order without creating another
  const order1Dup = await fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentName: 'Kavya Nair',
      collegeName: 'EASA College of Engineering and Technology',
      department: 'CSE',
      yearOfStudy: 'III Year',
      email: 'kavya.nair@example.edu',
      mobile: '9876500112',
      events: [
        { eventId: soloDance.id },
        { eventId: soloSinging.id },
        { eventId: photo.id },
      ],
      acceptedGuidelines: true,
      idempotencyKey: idemp,
    }),
  }).then((r) => r.json());
  assert.equal(order1Dup.reused, true);
  assert.equal(order1Dup.orderId, order1.orderId);
  pass(
    'Multi-Event Order & Idempotency',
    `Ignored tampered ₹1, calculated ₹${expectedSum}, reused order ${order1.orderId} on double-click`
  );

  // 3. Pending Status Cannot Expose Confirmation Passes
  const pendingStatus = await fetch(`${baseUrl}/api/payments/status/${order1.orderId}`).then((r) =>
    r.json()
  );
  assert.equal(pendingStatus.verified, false);
  assert.equal(pendingStatus.paymentStatus, 'PENDING');
  assert.equal(pendingStatus.passes, undefined);
  pass('Confirmation Access Gate', 'Pending order blocks passes & receipt before PAID confirmation');

  // 4. Failed Payment + Retry Flow Preserves Availability & Lets User Retry
  mockCashfreeOrders.get(order1.orderId).payments.push({
    cf_payment_id: 'CF_FAIL_001',
    payment_status: 'FAILED',
    payment_amount: expectedSum,
    payment_currency: 'INR',
    payment_message: 'Bank declined transaction',
    payment_time: new Date().toISOString(),
  });
  const failVerify = await fetch(`${baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: order1.orderId }),
  }).then((r) => r.json());
  assert.equal(failVerify.verified, false);
  assert.equal(failVerify.paymentStatus, 'FAILED');

  // Cancelled & Expired tests
  const orderCancel = await fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentName: 'Rohan S',
      collegeName: 'PSG Tech',
      department: 'ECE',
      yearOfStudy: 'II Year',
      email: 'rohan.s@example.edu',
      mobile: '9876500113',
      events: [{ eventId: soloDance.id }],
      acceptedGuidelines: true,
      idempotencyKey: 'idemp-cancel-test',
    }),
  }).then((r) => r.json());
  mockCashfreeOrders.get(orderCancel.orderId).payments.push({
    cf_payment_id: 'CF_DROP_001',
    payment_status: 'USER_DROPPED',
    payment_amount: soloDance.feeAmount,
    payment_currency: 'INR',
    payment_time: new Date().toISOString(),
  });
  const cancelVerify = await fetch(`${baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: orderCancel.orderId }),
  }).then((r) => r.json());
  assert.equal(cancelVerify.paymentStatus, 'CANCELLED');

  mockCashfreeOrders.get(orderCancel.orderId).order_status = 'EXPIRED';
  mockCashfreeOrders.get(orderCancel.orderId).payments = [];
  const orderExpire = await fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentName: 'Deepa K',
      collegeName: 'CIT Coimbatore',
      department: 'IT',
      yearOfStudy: 'I Year',
      email: 'deepa.k@example.edu',
      mobile: '9876500114',
      events: [{ eventId: photo.id }],
      acceptedGuidelines: true,
      idempotencyKey: 'idemp-expire-test',
    }),
  }).then((r) => r.json());
  mockCashfreeOrders.get(orderExpire.orderId).order_status = 'EXPIRED';
  const expireVerify = await fetch(`${baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: orderExpire.orderId }),
  }).then((r) => r.json());
  assert.equal(expireVerify.paymentStatus, 'EXPIRED');
  pass('Failed, Cancelled & Expired Orders', 'Handled FAILED, CANCELLED, and EXPIRED safely without confirmation');

  // 5. Retry Payment -> Cashfree Verified PAID + Webhook Signature + Duplicate Webhook Idempotency
  const retryOrder = await fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentName: 'Kavya Nair',
      collegeName: 'EASA College of Engineering and Technology',
      department: 'CSE',
      yearOfStudy: 'III Year',
      email: 'kavya.nair@example.edu',
      mobile: '9876500112',
      events: [
        { eventId: soloDance.id },
        { eventId: soloSinging.id },
        { eventId: photo.id },
      ],
      acceptedGuidelines: true,
      idempotencyKey: 'idemp-retry-paid-002',
    }),
  }).then((r) => r.json());

  const retryMock = mockCashfreeOrders.get(retryOrder.orderId);
  retryMock.order_status = 'PAID';
  retryMock.payments.push({
    cf_payment_id: 'CF_PAY_990011',
    payment_status: 'SUCCESS',
    payment_amount: expectedSum,
    payment_currency: 'INR',
    payment_group: 'upi',
    payment_method: { upi: { channel: 'qrcode' } },
    bank_reference: 'UTR4199001122',
    payment_message: '00::Transaction success',
    payment_time: new Date().toISOString(),
  });

  // Deliver signed Cashfree webhook TWICE to prove idempotency
  const webhookPayload = JSON.stringify({
    type: 'PAYMENT_SUCCESS_WEBHOOK',
    event_time: new Date().toISOString(),
    data: {
      order: {
        order_id: retryOrder.orderId,
        order_amount: expectedSum,
        order_currency: 'INR',
      },
      payment: retryMock.payments[0],
    },
  });
  const ts = String(Date.now());
  const sig = signWebhook(webhookPayload, ts);

  const wh1 = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-timestamp': ts,
      'x-webhook-signature': sig,
    },
    body: webhookPayload,
  });
  assert.equal(wh1.status, 200);

  const wh2 = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-webhook-timestamp': ts,
      'x-webhook-signature': sig,
    },
    body: webhookPayload,
  });
  assert.equal(wh2.status, 200);

  // Also call /verify as return redirect would -> idempotent PAID + 3 separate passes + receipt!
  const verifyPaid = await fetch(`${baseUrl}/api/payments/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ orderId: retryOrder.orderId }),
  }).then((r) => r.json());
  assert.equal(verifyPaid.verified, true);
  assert.equal(verifyPaid.paymentStatus, 'PAID');
  assert.equal(verifyPaid.registrationStatus, 'CONFIRMED');
  assert.equal(verifyPaid.passes.length, 3);
  assert.equal(verifyPaid.receipt.cashfreePaymentId, 'CF_PAY_990011');
  pass(
    'Verified PAID Webhook + Return Verify + Idempotency',
    `Confirmed 3 passes (${verifyPaid.passes.map((p) => p.registrationCode).join(', ')}) with zero duplicates`
  );

  // 6. Admin Payments Dashboard + Dynamic Event Price Update Isolation
  const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'sarvam2027admin' }),
  });
  const loginJson = await loginRes.json();
  const cookieHeader = (loginRes.headers.getSetCookie?.() || [loginRes.headers.get('set-cookie')])
    .filter(Boolean)
    .map((c) => c.split(';')[0])
    .join('; ');

  const adminPay = await fetch(`${baseUrl}/api/admin/payments`, {
    headers: { Cookie: cookieHeader },
  }).then((r) => r.json());
  assert.equal(adminPay.metrics.totalRevenue, expectedSum);
  assert.equal(adminPay.metrics.paidOrders, 1);

  // Admin updates Solo Dance fee from 200 -> 350; old order total must remain untouched!
  const updatedSolo = { ...soloDance, feeAmount: 350, feeDisplay: '₹350', paymentRequired: true };
  delete updatedSolo.id;
  delete updatedSolo.slug;
  delete updatedSolo.confirmedCount;
  delete updatedSolo.slotsRemaining;
  const updRes = await fetch(`${baseUrl}/api/admin/events/solo-dance`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-CSRF-Token': loginJson.csrfToken,
    },
    body: JSON.stringify(updatedSolo),
  });
  assert.equal(updRes.status, 200);

  const oldOrderAfterPriceEdit = await fetch(`${baseUrl}/api/payments/status/${retryOrder.orderId}`).then((r) =>
    r.json()
  );
  assert.equal(oldOrderAfterPriceEdit.amount, expectedSum);
  pass(
    'Admin Revenue Report & Price Snapshot Isolation',
    `Revenue ₹${adminPay.metrics.totalRevenue} matched; post-order price edit left existing order intact`
  );

  // 7. Capacity Limit & Admin Event Disable Enforcement
  const capRes = await fetch(`${baseUrl}/api/admin/events/solo-dance`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-CSRF-Token': loginJson.csrfToken,
    },
    body: JSON.stringify({ ...updatedSolo, capacity: 1, isActive: true }),
  });
  assert.equal(capRes.status, 200);

  const fullAttempt = await fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentName: 'Capacity Tester',
      collegeName: 'EASA College of Engineering and Technology',
      department: 'CSE',
      yearOfStudy: 'II Year',
      email: 'cap.tester@example.edu',
      mobile: '9876500199',
      events: [{ eventId: soloDance.id }],
      acceptedGuidelines: true,
    }),
  });
  assert.equal(fullAttempt.status, 409);

  const disableRes = await fetch(`${baseUrl}/api/admin/events/solo-singing`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Cookie: cookieHeader,
      'X-CSRF-Token': loginJson.csrfToken,
    },
    body: JSON.stringify({
      ...soloSinging,
      capacity: 50,
      isActive: false,
      paymentRequired: true,
    }),
  });
  assert.equal(disableRes.status, 200);

  const closedAttempt = await fetch(`${baseUrl}/api/payments/create-order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      studentName: 'Closed Event Tester',
      collegeName: 'EASA College of Engineering and Technology',
      department: 'CSE',
      yearOfStudy: 'II Year',
      email: 'closed.tester@example.edu',
      mobile: '9876500198',
      events: [{ eventId: soloSinging.id }],
      acceptedGuidelines: true,
    }),
  });
  assert.equal(closedAttempt.status, 400);
  pass('Capacity Limit & Active Toggle Guard', 'Blocked full capacity (409) and disabled event (400)');

  console.log('\n[SARVAM-27 Payment Check] COMPLETE: All Cashfree integration checks PASSED.\n');
} finally {
  server.close();
  try {
    if (fs.existsSync(storeFile)) fs.unlinkSync(storeFile);
  } catch {}
}
