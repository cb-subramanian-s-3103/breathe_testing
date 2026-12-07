import { sessionCookie } from './session.js';
import { getConfig } from './config.js';

export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

const NO_STORE = { 'cache-control': 'private, no-store' };

export function json(request, body, { status = 200, sess = null, headers = {} } = {}) {
  const res = new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...NO_STORE, ...headers },
  });
  if (sess) res.headers.append('set-cookie', sessionCookie(request, sess));
  return res;
}

export function redirect(request, location, sess = null) {
  const res = new Response(null, { status: 302, headers: { location, ...NO_STORE } });
  if (sess) res.headers.append('set-cookie', sessionCookie(request, sess));
  return res;
}

export async function readJson(request) {
  if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'Expected a JSON request body');
  }
  if (Number(request.headers.get('content-length') || 0) > 50_000) throw new HttpError(413, 'Request body too large');
  const text = await request.text();
  if (text.length > 50_000) throw new HttpError(413, 'Request body too large');
  try {
    return JSON.parse(text || '{}') || {};
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
}

export function handle(fn) {
  return async (request, context) => {
    try {
      return await fn(request, context);
    } catch (err) {
      if (err instanceof HttpError) return json(request, { error: err.message, fields: err.fields }, { status: err.status });
      const cbError = err && err.api_error_code ? err : null;
      console.error('[error]', cbError ? `${cbError.api_error_code}: ${cbError.message}` : err && err.message);
      const status = cbError && cbError.http_status_code >= 400 && cbError.http_status_code < 500 ? 502 : 500;
      return json(request, {
        error: cbError ? `Chargebee: ${cbError.message}` : 'Something went wrong. Please try again.',
        code: cbError && cbError.api_error_code,
      }, { status });
    }
  };
}

export const requireMock = () => {
  if (!getConfig().mock) throw new HttpError(404, 'Not found');
};
