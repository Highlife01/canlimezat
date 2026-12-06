import { firebase } from '@/lib/firebase.mjs';
import { Problem, publicLot, validateDocId } from '@/lib/domain.mjs';
import { body, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { commentSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req, context) {
  try {
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');
    const { db } = firebase();
    const lotSnap = await db.collection('lots').doc(id).get();
    if (!lotSnap.exists) throw new Problem(404, 'Lot bulunamadı.');
    const lot = lotSnap.data();

    if (lot.status === 'draft' || lot.status === 'cancelled') {
      const u = await user(req, false);
      if (!u || (u.uid !== lot.sellerId && u.role !== 'admin')) {
        throw new Problem(404, 'Lot bulunamadı.');
      }
    }

    const snap = await db
      .collection('lots')
      .doc(id)
      .collection('comments')
      .orderBy('createdAt', 'desc')
      .limit(60)
      .get();

    const comments = snap.docs.map((d) => {
      const c = d.data();
      return {
        id: d.id,
        authorName: c.authorName || 'Üye',
        authorRole: c.authorRole || 'buyer',
        text: c.text || '',
        createdAt: c.createdAt || 0,
      };
    });
    return json({ comments });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req, context) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    await rate(u.uid, 'comment', 20, 60_000);
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');
    const input = commentSchema.parse(await body(req));
    const now = Date.now();
    const { db } = firebase();
    const lotRef = db.collection('lots').doc(id);

    const created = await db.runTransaction(async (tx) => {
      const snap = await tx.get(lotRef);
      if (!snap.exists || snap.data().status === 'draft' || snap.data().status === 'cancelled') {
        throw new Problem(404, 'Lot bulunamadı.');
      }
      const lot = snap.data();
      const commentRef = lotRef.collection('comments').doc();
      const docData = {
        authorId: u.uid,
        authorName: lot.sellerId === u.uid ? lot.sellerName || u.name : u.name || 'Üye',
        authorRole: lot.sellerId === u.uid ? 'seller' : u.role === 'admin' ? 'admin' : 'buyer',
        text: input.text,
        createdAt: now,
      };
      tx.create(commentRef, docData);
      const nextCount = (lot.commentCount || 0) + 1;
      tx.update(lotRef, { commentCount: nextCount });
      tx.set(
        db.collection('publicLots').doc(id),
        publicLot({ ...lot, commentCount: nextCount }),
      );
      return {
        id: commentRef.id,
        authorName: docData.authorName,
        authorRole: docData.authorRole,
        text: docData.text,
        createdAt: docData.createdAt,
      };
    });

    return json({ comment: created }, 201);
  } catch (err) {
    return fail(err);
  }
}
