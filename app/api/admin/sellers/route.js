import { firebase } from '@/lib/firebase.mjs';
import { Problem, validateDocId } from '@/lib/domain.mjs';
import { admin, body, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { adminSellerReviewSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    admin(u);
    await rate(u.uid, 'admin_seller', 60, 60_000);
    const input = adminSellerReviewSchema.parse(await body(req));
    validateDocId(input.uid, 'kullanıcı kimliği');
    const { db } = firebase();
    const userRef = db.collection('users').doc(input.uid);
    const appRef = db.collection('sellerApplications').doc(input.uid);
    const now = Date.now();

    const result = await db.runTransaction(async (tx) => {
      const [userSnap, appSnap] = await Promise.all([tx.get(userRef), tx.get(appRef)]);
      if (!userSnap.exists) throw new Problem(404, 'Kullanıcı bulunamadı.');
      const existingUser = userSnap.data();
      if (existingUser.disabled) {
        throw new Problem(409, 'Devre dışı bırakılmış kullanıcı onaylanamaz.');
      }
      const approve = input.decision === 'approve';
      if (approve && (!appSnap.exists || appSnap.data().status !== 'pending')) {
        throw new Problem(409, 'Onaylanacak bekleyen satıcı başvurusu bulunamadı.');
      }

      const nextRole =
        existingUser.role === 'admin' ? 'admin' : approve ? 'seller' : 'buyer';
      const nextStatus = approve ? 'approved' : 'rejected';

      tx.update(userRef, {
        role: nextRole,
        sellerStatus: nextStatus,
        ...(appSnap.exists && approve
          ? { storeName: appSnap.data().storeName || existingUser.storeName || '' }
          : {}),
      });

      if (appSnap.exists) {
        tx.update(appRef, {
          status: nextStatus,
          reviewedAt: now,
          reviewedBy: u.uid,
        });
      }

      return { uid: input.uid, role: nextRole, sellerStatus: nextStatus };
    });

    return json(result);
  } catch (err) {
    return fail(err);
  }
}
