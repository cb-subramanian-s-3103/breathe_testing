import { getConfig } from './config.js';
import { HttpError } from './http.js';
import { getIdentity } from '../cursor/identity.js';

// Routes that create real Chargebee records are limited to the people the host lets in (private/team apps send a
// verified viewer), refuse cross-site callers, and are rate limited per viewer plus an overall cap.
// Counters live in memory, so the limits are per server instance: they bound abuse, they are not exact.
const hits = new Map();

function allow(key, limit, windowMs) {
  const now = Date.now();
  const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
  if (recent.length >= limit) {
    hits.set(key, recent);
    return false;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5000) {
    for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  }
  return true;
}

export async function guardCreate(request, name, { perViewer: liveLimit = 10 } = {}) {
  const config = getConfig();
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') throw new HttpError(403, 'Cross-site requests are not allowed.');

  let who = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local';
  if (!config.mock) {
    const identity = await getIdentity(request);
    if (!identity.verified) throw new HttpError(401, 'Sign in to use the live demo.');
    who = identity.sub;
  }
  const perViewer = config.mock ? 30 : liveLimit;
  if (!allow(`${name}:viewer:${who}`, perViewer, 10 * 60_000) || !allow(`${name}:all`, 100, 60 * 60_000)) {
    throw new HttpError(429, 'Too many requests right now. Please wait a few minutes and try again.');
  }
  return who;
}
