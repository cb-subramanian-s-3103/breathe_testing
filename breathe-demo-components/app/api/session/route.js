import { handle, json } from '../../../lib/http.js';
import { publicSummary, requireOwnedSession } from '../../../lib/demo.js';

export const dynamic = 'force-dynamic';

export const GET = handle(async (request) => {
  const sess = await requireOwnedSession(request);
  return json(request, { ...publicSummary(sess), trace: sess.trace });
});
