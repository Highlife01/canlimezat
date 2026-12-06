import { firebase } from '@/lib/firebase.mjs';
import { publicUserProfile } from '@/lib/domain.mjs';
import { fail, json, user } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const u = await user(req, false);
    if (!u) return json({ user: null, favorites: [], following: [] });

    const { db } = firebase();
    const [favSnap, followSnap, appSnap] = await Promise.all([
      db.collection('users').doc(u.uid).collection('favorites').limit(500).get(),
      db.collection('users').doc(u.uid).collection('following').limit(500).get(),
      db.collection('sellerApplications').doc(u.uid).get(),
    ]);

    return json({
      user: publicUserProfile(u.uid, u, u.email),
      favorites: favSnap.docs.map((d) => d.id),
      following: followSnap.docs.map((d) => d.id),
      sellerApplication: appSnap.exists ? appSnap.data() : null,
    });
  } catch (err) {
    return fail(err);
  }
}
