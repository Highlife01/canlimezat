import { firebase } from '@/lib/firebase.mjs';
import { fail, json, user } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const u = await user(req, true);
    const { db } = firebase();

    const [buyingSnap, sellingSnap] = await Promise.all([
      db
        .collection('orders')
        .where('buyerId', '==', u.uid)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get(),
      db
        .collection('orders')
        .where('sellerId', '==', u.uid)
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get(),
    ]);

    return json({
      buying: buyingSnap.docs.map((d) => d.data()),
      selling: sellingSnap.docs.map((d) => d.data()),
    });
  } catch (err) {
    return fail(err);
  }
}
