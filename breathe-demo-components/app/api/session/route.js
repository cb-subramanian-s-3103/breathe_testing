import { handle, json } from '../../../lib/http.js';
import { publicSummary, requireSession } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const GET = handle(async (request) => {
  const sess = requireSession(request);
  return json(request, { ...publicSummary(sess), trace: sess.trace });
});
