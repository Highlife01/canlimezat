import { firebase } from '@/lib/firebase.mjs';
import { publicLot } from '@/lib/domain.mjs';
import { admin, fail, json, user } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const u = await user(req, true);
    admin(u);
    const { db } = firebase();

    const [appsSnap, lotsSnap, ordersSnap] = await Promise.all([
      db.collection('sellerApplications').orderBy('createdAt', 'desc').limit(50).get(),
      db.collection('lots').orderBy('createdAt', 'desc').limit(50).get(),
      db.collection('orders').orderBy('createdAt', 'desc').limit(40).get(),
    ]);

    return json({
      applications: appsSnap.docs.map((d) => d.data()),
      lots: lotsSnap.docs.map((d) => publicLot(d.data())),
      orders: ordersSnap.docs.map((d) => d.data()),
    });
  } catch (err) {
    return fail(err);
  }
}
