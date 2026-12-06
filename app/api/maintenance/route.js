import { sweep } from '@/lib/auction.mjs';
import { fail, json, verifyCronOrAdmin } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    await verifyCronOrAdmin(req);
    const results = await sweep();
    const settled = results.filter((r) => r.status === 'fulfilled' && r.value).length;
    const failed = results.filter((r) => r.status === 'rejected').length;
    return json({ swept: results.length, settled, failed, timestamp: Date.now() });
  } catch (err) {
    return fail(err);
  }
}
