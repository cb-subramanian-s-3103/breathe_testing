import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { getConfig } from './config.js';

// Stateless sessions: the whole session is deflated, base64url-encoded and signed with HMAC-SHA256 into one cookie,
// so any invocation can read what an earlier one wrote. Contents are demo sign-up data the visitor typed themselves.
const COOKIE = 'bdc_demo_session';
const MAX_TRACE = 14;
const MAX_COOKIE_VALUE = 3800;

// The signing key comes from SESSION_SECRET or the API key. Live mode always has an API key (config refuses to start
// without one). In mock mode with neither, a random key is made per server process: sessions then only last as long
// as that process, which is fine for local mock use, and there is never a key written in the code.
let processKey;

function secretKey() {
  const config = getConfig();
  const base = config.sessionSecret || config.apiKey;
  if (base) return crypto.createHmac('sha256', 'demo-hr-components-session-v1').update(base).digest();
  if (!config.mock) throw new Error('Live mode needs SESSION_SECRET or an API key to sign sessions.');
  processKey ||= crypto.randomBytes(32);
  return processKey;
}

const sign = (payload) => crypto.createHmac('sha256', secretKey()).update(payload).digest('base64url');

export function encodeSession(sess) {
  const payload = zlib.deflateSync(Buffer.from(JSON.stringify(sess))).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function decodeSession(value) {
  if (!value) return null;
  const dot = value.lastIndexOf('.');
  if (dot < 1) return null;
  const payload = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(payload));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    return JSON.parse(zlib.inflateSync(Buffer.from(payload, 'base64url'), { maxOutputLength: 200000 }).toString('utf8'));
  } catch {
    return null;
  }
}

function readCookie(request, name) {
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export function getSession(request, { create = false } = {}) {
  const sess = decodeSession(readCookie(request, COOKIE));
  if (sess) return sess;
  return create ? { trace: [] } : null;
}

export function sessionCookie(request, sess) {
  sess.trace = (sess.trace || []).slice(-MAX_TRACE);
  let value = encodeSession(sess);
  while (value.length > MAX_COOKIE_VALUE && sess.trace.length) {
    sess.trace.shift();
    value = encodeSession(sess);
  }
  const secure = isHttps(request) ? '; Secure' : '';
  return `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400${secure}`;
}

export function publicOrigin(request) {
  const config = getConfig();
  if (config.publicBaseUrl) return config.publicBaseUrl;
  let host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || '').split(',')[0].trim();
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{1,5})?$/i.test(host)) host = new URL(request.url).host;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const forwarded = (request.headers.get('x-forwarded-proto') || '').split(',')[0].trim();
  const proto = local ? (forwarded || 'http') : 'https';
  return `${proto}://${host}`;
}

function isHttps(request) {
  return publicOrigin(request).startsWith('https://');
}
