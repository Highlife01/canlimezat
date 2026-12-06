import { firebase } from '@/lib/firebase.mjs';
import { fail, json, verifyCronOrAdmin } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  const url = new URL(req.url);
  const probeDb = url.searchParams.get('probe') === 'db';
  const base = {
    ok: true,
    service: 'canlimezat-web',
    timestamp: Date.now(),
  };
  if (!probeDb) return json(base);
  try {
    await verifyCronOrAdmin(req);
    const { db } = firebase();
    await db.collection('publicLots').limit(1).get();
    return json({ ...base, firestore: 'connected' });
  } catch (err) {
    return fail(err);
  }
}
