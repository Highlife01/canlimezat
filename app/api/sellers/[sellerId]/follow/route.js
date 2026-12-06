import { firebase } from '@/lib/firebase.mjs';
import { Problem, validateDocId } from '@/lib/domain.mjs';
import { fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'follow', 45, 60_000);
    const { sellerId } = await context.params;
    validateDocId(sellerId, 'satıcı kimliği');
    if (sellerId === u.uid) {
      throw new Problem(400, 'Kendinizi takip edemezsiniz.');
    }

    const { db } = firebase();
    const sellerRef = db.collection('users').doc(sellerId);
    const followRef = db.collection('users').doc(u.uid).collection('following').doc(sellerId);

    const result = await db.runTransaction(async (tx) => {
      const [sellerSnap, followSnap] = await Promise.all([tx.get(sellerRef), tx.get(followRef)]);
      if (!sellerSnap.exists) throw new Problem(404, 'Satıcı bulunamadı.');
      const sellerData = sellerSnap.data();
      if (sellerData.disabled || !['seller', 'admin'].includes(sellerData.role)) {
        throw new Problem(404, 'Satıcı bulunamadı.');
      }
      const nextFollow = !followSnap.exists;
      const nextCount = Math.max(0, (sellerData.followerCount || 0) + (nextFollow ? 1 : -1));

      if (nextFollow) {
        tx.set(followRef, { sellerId, createdAt: Date.now() });
      } else {
        tx.delete(followRef);
      }
      tx.update(sellerRef, { followerCount: nextCount });
      return { isFollowing: nextFollow, followerCount: nextCount };
    });

    return json(result);
  } catch (err) {
    return fail(err);
  }
}
