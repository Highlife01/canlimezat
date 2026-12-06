import { firebase } from '@/lib/firebase.mjs';
import { Problem, publicLot, validateDocId } from '@/lib/domain.mjs';
import { fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'favorite', 45, 60_000);
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');
    const { db } = firebase();
    const lotRef = db.collection('lots').doc(id);
    const favRef = db.collection('users').doc(u.uid).collection('favorites').doc(id);

    const result = await db.runTransaction(async (tx) => {
      const [lotSnap, favSnap] = await Promise.all([tx.get(lotRef), tx.get(favRef)]);
      if (
        !lotSnap.exists ||
        lotSnap.data().status === 'draft' ||
        lotSnap.data().status === 'cancelled'
      ) {
        throw new Problem(404, 'Lot bulunamadı.');
      }
      const lot = lotSnap.data();
      const nextFavorite = !favSnap.exists;
      const nextCount = Math.max(0, (lot.favoriteCount || 0) + (nextFavorite ? 1 : -1));

      if (nextFavorite) {
        tx.set(favRef, { lotId: id, createdAt: Date.now() });
      } else {
        tx.delete(favRef);
      }
      tx.update(lotRef, { favoriteCount: nextCount });
      tx.set(
        db.collection('publicLots').doc(id),
        publicLot({ ...lot, favoriteCount: nextCount }),
      );
      return { isFavorite: nextFavorite, favoriteCount: nextCount };
    });

    return json(result);
  } catch (err) {
    return fail(err);
  }
}
