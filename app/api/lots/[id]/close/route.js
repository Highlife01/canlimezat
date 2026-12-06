import { finalize } from '@/lib/auction.mjs';
import { Problem, validateDocId } from '@/lib/domain.mjs';
import { fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'lot_close', 20, 60_000);
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');
    const outcome = await finalize(id);
    if (!outcome) {
      throw new Problem(409, 'Mezat süresi henüz dolmadı veya zaten sonuçlandı.');
    }
    return json({ outcome });
  } catch (err) {
    return fail(err);
  }
}
