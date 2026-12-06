import { firebase } from '@/lib/firebase.mjs';
import { Problem, validateDocId } from '@/lib/domain.mjs';
import { body, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { orderNoteSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'order_note', 30, 60_000);
    const { id } = await context.params;
    validateDocId(id, 'sipariş kimliği');
    const input = orderNoteSchema.parse(await body(req));
    const { db } = firebase();
    const ref = db.collection('orders').doc(id);

    const updated = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Problem(404, 'Sipariş bulunamadı.');
      const order = snap.data();
      const isBuyer = order.buyerId === u.uid;
      const isSeller = order.sellerId === u.uid;
      if (!isBuyer && !isSeller) {
        throw new Problem(403, 'Sipariş notunu yalnız işlemin alıcısı veya satıcısı güncelleyebilir.');
      }

      const patch = {
        ...(isBuyer ? { buyerNote: input.note } : { sellerNote: input.note }),
        updatedAt: Date.now(),
      };
      tx.update(ref, patch);
      return { ...order, ...patch };
    });

    return json({ order: updated });
  } catch (err) {
    return fail(err);
  }
}
