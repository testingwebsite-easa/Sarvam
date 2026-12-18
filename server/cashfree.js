import crypto from 'node:crypto';

const SANDBOX_BASE_URL = 'https://sandbox.cashfree.com/pg';
const PRODUCTION_BASE_URL = 'https://api.cashfree.com/pg';

export function getCashfreeConfig() {
  const appId = String(process.env.CASHFREE_APP_ID || '').trim();
  const secretKey = String(process.env.CASHFREE_SECRET_KEY || '').trim();
  const rawEnv = String(process.env.CASHFREE_ENV || 'SANDBOX')
    .trim()
    .toUpperCase();
  const env = rawEnv === 'PRODUCTION' ? 'PRODUCTION' : 'SANDBOX';
  const mode = env === 'PRODUCTION' ? 'production' : 'sandbox';
  const apiVersion = String(process.env.CASHFREE_API_VERSION || '2025-01-01').trim();
  const baseUrl = env === 'PRODUCTION' ? PRODUCTION_BASE_URL : SANDBOX_BASE_URL;

  const isPlaceholder =
    !appId ||
    !secretKey ||
    appId.includes('your_') ||
    secretKey.includes('your_') ||
    secretKey.includes('•');

  return {
    configured: !isPlaceholder,
    env,
    mode,
    apiVersion,
    baseUrl,
    appId,
    secretKey,
  };
}

function buildCashfreeHeaders(cfg, extra = {}) {
  return {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'x-api-version': cfg.apiVersion,
    'x-client-id': cfg.appId,
    'x-client-secret': cfg.secretKey,
    ...extra,
  };
}

async function parseCashfreeResponse(response) {
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, ok: response.ok, json, rawText: text };
}

export async function createCashfreeOrder({
  orderId,
  orderAmount,
  orderCurrency = 'INR',
  customerDetails,
  returnUrl,
  notifyUrl,
  orderNote,
  orderExpiryTime,
  orderTags,
}) {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    const err = new Error(
      'Cashfree gateway credentials are not configured on the server (CASHFREE_APP_ID / CASHFREE_SECRET_KEY).'
    );
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }

  const orderMeta = {
    return_url: returnUrl,
  };
  if (notifyUrl && notifyUrl.startsWith('https://')) {
    orderMeta.notify_url = notifyUrl;
  }

  const payload = {
    order_id: orderId,
    order_amount: Number(Number(orderAmount).toFixed(2)),
    order_currency: String(orderCurrency || 'INR').toUpperCase(),
    customer_details: {
      customer_id: customerDetails.customerId,
      customer_name: customerDetails.customerName,
      customer_email: customerDetails.customerEmail,
      customer_phone: customerDetails.customerPhone,
    },
    order_meta: orderMeta,
    ...(orderNote ? { order_note: String(orderNote).slice(0, 250) } : {}),
    ...(orderExpiryTime ? { order_expiry_time: orderExpiryTime } : {}),
    ...(orderTags ? { order_tags: orderTags } : {}),
  };

  const resp = await fetch(`${cfg.baseUrl}/orders`, {
    method: 'POST',
    headers: buildCashfreeHeaders(cfg, { 'x-idempotency-key': orderId }),
    body: JSON.stringify(payload),
  });

  const parsed = await parseCashfreeResponse(resp);
  if (!parsed.ok || !parsed.json?.payment_session_id) {
    const err = new Error(
      parsed.json?.message || `Cashfree order creation failed (HTTP ${parsed.status}).`
    );
    err.code = 'CASHFREE_ORDER_ERROR';
    err.status = parsed.status >= 500 ? 502 : 400;
    err.cashfreeCode = parsed.json?.code || parsed.json?.type;
    throw err;
  }

  return parsed.json;
}

export async function fetchCashfreeOrder(orderId) {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    const err = new Error('Cashfree gateway is not configured.');
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }

  const resp = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}`, {
    method: 'GET',
    headers: buildCashfreeHeaders(cfg),
  });
  const parsed = await parseCashfreeResponse(resp);
  if (!parsed.ok || !parsed.json) {
    const err = new Error(
      parsed.json?.message || `Unable to retrieve Cashfree order status (HTTP ${parsed.status}).`
    );
    err.code = 'CASHFREE_FETCH_ERROR';
    err.status = parsed.status === 404 ? 404 : 502;
    throw err;
  }
  return parsed.json;
}

export async function fetchCashfreeOrderPayments(orderId) {
  const cfg = getCashfreeConfig();
  if (!cfg.configured) {
    const err = new Error('Cashfree gateway is not configured.');
    err.code = 'CASHFREE_NOT_CONFIGURED';
    throw err;
  }

  const resp = await fetch(`${cfg.baseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
    method: 'GET',
    headers: buildCashfreeHeaders(cfg),
  });
  const parsed = await parseCashfreeResponse(resp);
  if (!parsed.ok) {
    const err = new Error(
      parsed.json?.message || `Unable to fetch Cashfree payment attempts (HTTP ${parsed.status}).`
    );
    err.code = 'CASHFREE_PAYMENTS_ERROR';
    err.status = 502;
    throw err;
  }
  return Array.isArray(parsed.json) ? parsed.json : [];
}

export function verifyCashfreeWebhookSignature({
  rawBody,
  timestamp,
  signature,
  maxAgeMs = 5 * 60 * 1000,
}) {
  const cfg = getCashfreeConfig();
  if (!cfg.configured || !cfg.secretKey) {
    return { valid: false, reason: 'CASHFREE_NOT_CONFIGURED' };
  }

  const tsStr = String(timestamp || '').trim();
  const sigStr = String(signature || '').trim();
  const bodyStr = typeof rawBody === 'string' ? rawBody : '';

  if (!tsStr || !sigStr || !bodyStr) {
    return { valid: false, reason: 'MISSING_SIGNATURE_HEADERS' };
  }

  const tsNum = Number(tsStr);
  if (!Number.isFinite(tsNum) || tsNum <= 0) {
    return { valid: false, reason: 'INVALID_TIMESTAMP' };
  }
  const tsMs = tsStr.length <= 10 ? tsNum * 1000 : tsNum;
  if (maxAgeMs > 0 && Math.abs(Date.now() - tsMs) > maxAgeMs) {
    return { valid: false, reason: 'TIMESTAMP_EXPIRED' };
  }

  const signedPayload = `${tsStr}${bodyStr}`;
  const expected = crypto
    .createHmac('sha256', cfg.secretKey)
    .update(signedPayload, 'utf8')
    .digest('base64');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(sigStr, 'utf8');
  if (
    expectedBuf.length !== providedBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, providedBuf)
  ) {
    return { valid: false, reason: 'SIGNATURE_MISMATCH' };
  }

  return { valid: true };
}

export function summarizeCashfreePaymentMethod(paymentObj) {
  if (!paymentObj) return 'Cashfree Online';
  const group = String(paymentObj.payment_group || '').trim();
  const methodObj = paymentObj.payment_method;
  if (methodObj && typeof methodObj === 'object') {
    if (methodObj.upi) {
      return `UPI (${methodObj.upi.channel || 'Intent/QR'})`;
    }
    if (methodObj.card) {
      const net = methodObj.card.card_network || '';
      const ctype = methodObj.card.card_type || 'Card';
      return [net, ctype].filter(Boolean).join(' ') || 'Card';
    }
    if (methodObj.netbanking) {
      return `NetBanking (${methodObj.netbanking.netbanking_bank_name || 'Bank'})`;
    }
    if (methodObj.app) {
      return `Wallet (${methodObj.app.provider || 'App'})`;
    }
  }
  if (group) {
    return group
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return 'Cashfree Online';
}
