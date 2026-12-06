import { fail, json, sameOrigin, sessionCookie, user } from '@/lib/http.mjs';
import { revokeCanliMezatSessions } from '@/lib/identity.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    sameOrigin(req);
    const u = await user(req, false);
    if (u?.uid) {
      await revokeCanliMezatSessions(u.uid);
    }
    return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) });
  } catch (err) {
    return fail(err);
  }
}
