import { firebase } from '@/lib/firebase.mjs';
import { Problem } from '@/lib/domain.mjs';
import { body, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { sellerApplySchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'seller_apply', 5, 3_600_000);
    const input = sellerApplySchema.parse(await body(req));
    const now = Date.now();
    const { db } = firebase();

    const application = await db.runTransaction(async (tx) => {
      const userRef = db.collection('users').doc(u.uid);
      const appRef = db.collection('sellerApplications').doc(u.uid);
      const [userSnap, appSnap] = await Promise.all([tx.get(userRef), tx.get(appRef)]);

      if (!userSnap.exists || userSnap.data().disabled) {
        throw new Problem(403, 'Hesap etkin değil.');
      }
      const userData = userSnap.data();
      if (userData.role === 'seller' || userData.role === 'admin') {
        throw new Problem(409, 'Hesabınız zaten satıcı yetkisine sahip.');
      }
      if (userData.sellerStatus === 'pending' && appSnap.exists && appSnap.data().status === 'pending') {
        throw new Problem(409, 'İncelemede olan bir satıcı başvurunuz zaten mevcut.');
      }

      const nextApp = {
        uid: u.uid,
        applicantName: userData.name || 'Üye',
        applicantEmail: userData.email || u.email || '',
        storeName: input.storeName,
        city: input.city,
        categoryFocus: input.categoryFocus,
        bio: input.bio,
        status: 'pending',
        createdAt: appSnap.exists ? appSnap.data().createdAt || now : now,
        updatedAt: now,
      };

      tx.set(appRef, nextApp);
      tx.update(userRef, {
        sellerStatus: 'pending',
        storeName: input.storeName,
        city: input.city,
        bio: input.bio,
      });
      return nextApp;
    });

    return json({ application }, 201);
  } catch (err) {
    return fail(err);
  }
}
