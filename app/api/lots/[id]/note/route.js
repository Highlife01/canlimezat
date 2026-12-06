import { firebase } from '@/lib/firebase.mjs';
import { Problem, validateDocId } from '@/lib/domain.mjs';
import { body, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { noteSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req, context) {
  try {
    const u = await user(req, true);
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');
    const { db } = firebase();
    const snap = await db.collection('users').doc(u.uid).collection('notes').doc(id).get();
    return json({ text: snap.exists ? snap.data().text || '' : '' });
  } catch (err) {
    return fail(err);
  }
}

export async function PUT(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'note', 30, 60_000);
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');
    const input = noteSchema.parse(await body(req));
    const { db } = firebase();

    const lotSnap = await db.collection('lots').doc(id).get();
    if (!lotSnap.exists) throw new Problem(404, 'Lot bulunamadı.');
    const lot = lotSnap.data();
    if (
      (lot.status === 'draft' || lot.status === 'cancelled') &&
      lot.sellerId !== u.uid &&
      u.role !== 'admin'
    ) {
      throw new Problem(404, 'Lot bulunamadı.');
    }

    const ref = db.collection('users').doc(u.uid).collection('notes').doc(id);
    if (!input.text) {
      await ref.delete();
      return json({ text: '' });
    }

    await ref.set({ lotId: id, text: input.text, updatedAt: Date.now() });
    return json({ text: input.text });
  } catch (err) {
    return fail(err);
  }
}
