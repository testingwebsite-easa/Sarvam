const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

let csrfTokenCache = '';

function readBrowserCookie(name) {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const prefix = `${name}=`;
  for (const part of document.cookie.split(';')) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      try {
        return decodeURIComponent(trimmed.slice(prefix.length));
      } catch {
        return trimmed.slice(prefix.length);
      }
    }
  }
  return '';
}

async function requestJson(url, options = {}) {
  const method = String(options.method || 'GET').toUpperCase();
  const extraHeaders = { ...(options.headers || {}) };

  extraHeaders['X-Requested-With'] = 'sarvam-web';
  if (method === 'POST' || method === 'PUT' || method === 'DELETE') {
    const csrfToken = csrfTokenCache || readBrowserCookie('sarvam_csrf');
    if (csrfToken) {
      extraHeaders['X-CSRF-Token'] = csrfToken;
    }
  }

  const response = await fetch(`${API_BASE}${url}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (payload?.csrfToken) {
    csrfTokenCache = payload.csrfToken;
  }

  if (!response.ok) {
    const err = new Error(payload?.message || `Request failed (${response.status})`);
    err.status = response.status;
    err.code = payload?.code;
    err.field = payload?.field;
    err.fieldErrors = payload?.fieldErrors;
    throw err;
  }

  return payload;
}

// Public API
export function fetchLiveEvents() {
  return requestJson('/api/events', { method: 'GET' });
}

export function fetchLiveSchedule() {
  return requestJson('/api/schedule', { method: 'GET' });
}

export function checkRegistrationDuplicate({ eventId, eventIds, email, mobile }) {
  const params = new URLSearchParams();
  if (Array.isArray(eventIds) && eventIds.length > 0) {
    params.set('eventIds', eventIds.join(','));
  } else if (eventId) {
    params.set('eventId', eventId);
  }
  if (email) params.set('email', email);
  if (mobile) params.set('mobile', mobile);
  return requestJson(`/api/registrations/check?${params.toString()}`, {
    method: 'GET',
  });
}

export function submitRegistration(payload) {
  return requestJson('/api/registrations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function submitInquiry(payload) {
  return requestJson('/api/inquiries', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchRegistrationStats() {
  return requestJson('/api/registrations/stats', { method: 'GET' });
}

// Protected Admin API
export function adminLogin(credentials) {
  return requestJson('/api/admin/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  });
}

export function adminLogout() {
  csrfTokenCache = '';
  return requestJson('/api/admin/logout', { method: 'POST' });
}

export function adminGetMe() {
  return requestJson('/api/admin/me', { method: 'GET' });
}

export function adminChangePassword(payload) {
  return requestJson('/api/admin/change-password', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function adminGetRegistrations({ eventId = 'all', q = '' } = {}) {
  const params = new URLSearchParams();
  if (eventId) params.set('eventId', eventId);
  if (q) params.set('q', q);
  return requestJson(`/api/admin/registrations?${params.toString()}`, { method: 'GET' });
}

export function adminDeleteRegistration(id) {
  return requestJson(`/api/admin/registrations/${id}`, { method: 'DELETE' });
}

export function adminVerifyPass(code) {
  return requestJson(`/api/admin/passes/verify/${encodeURIComponent(code)}`, { method: 'GET' });
}

export function adminCheckInPass(registrationCode) {
  return requestJson('/api/admin/passes/check-in', {
    method: 'POST',
    body: JSON.stringify({ registrationCode }),
  });
}

export function adminGetInquiries() {
  return requestJson('/api/admin/inquiries', { method: 'GET' });
}

export function adminGetLoadBalancerStatus() {
  return requestJson('/api/admin/lb-status', { method: 'GET' });
}

export function adminGetSecurityStatus() {
  return requestJson('/api/admin/security-status', { method: 'GET' });
}

export function adminUnblockIp(ipAddress) {
  return requestJson('/api/admin/security/unblock', {
    method: 'POST',
    body: JSON.stringify({ ipAddress }),
  });
}

export function adminRevokeOtherSessions() {
  return requestJson('/api/admin/security/revoke-sessions', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function adminCreateEvent(payload) {
  return requestJson('/api/admin/events', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function adminUpdateEvent(eventId, payload) {
  return requestJson(`/api/admin/events/${encodeURIComponent(eventId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function adminDeleteEvent(eventId) {
  return requestJson(`/api/admin/events/${encodeURIComponent(eventId)}`, {
    method: 'DELETE',
  });
}

export function adminUpdateSchedule(payload) {
  return requestJson('/api/admin/schedule', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}
