const API_BASE = (import.meta.env.VITE_API_BASE || '/api').replace(/\/+$/, '');
const STORAGE_KEY = 'smartstock_selfscan_session';

export class ApiError extends Error {
  constructor(message, status = 0, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export async function api(path, { method = 'GET', body, sessionToken } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (sessionToken) headers['x-session-token'] = sessionToken;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch (err) {
    throw new ApiError('Unable to reach the store server. Check your connection and try again.', 0);
  }

  const text = await response.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch (err) { data = null; }
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed (${response.status})`,
      response.status,
      data
    );
  }
  return data;
}

export function loadStoredSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (value && value.sessionToken && value.sessionId) return value;
    return null;
  } catch (err) {
    return null;
  }
}

export function saveStoredSession(value) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch (err) { /* ignore */ }
}

export function clearStoredSession() {
  try { localStorage.removeItem(STORAGE_KEY); } catch (err) { /* ignore */ }
}

export function newRequestId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch (err) { /* ignore */ }
  return `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatMoney(amount, currency = 'INR') {
  const value = Number(amount || 0);
  const match = String(currency || '').match(/[A-Z]{3}/);
  const code = match ? match[0] : 'INR';
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  } catch (err) {
    return `₹${value.toFixed(2)}`;
  }
}

export function formatDateTime(value) {
  if (!value) return '';
  const iso = String(value).includes('T') ? value : String(value).replace(' ', 'T') + 'Z';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const TERMINAL_STATUSES = ['COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED'];
