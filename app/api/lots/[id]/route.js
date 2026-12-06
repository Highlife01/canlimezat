import { firebase } from '@/lib/firebase.mjs';
import { finalize } from '@/lib/auction.mjs';
import { Problem, publicLot, validateDocId } from '@/lib/domain.mjs';
import { body, fail, json, rate, sameOrigin, seller, user } from '@/lib/http.mjs';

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
    const u = await user(req, false);

    if (
      (lot.status === 'draft' || lot.status === 'cancelled') &&
      (!u || (u.uid !== lot.sellerId && u.role !== 'admin'))
    ) {
      throw new Problem(404, 'Lot bulunamadı.');
    }

    const [commentsSnap, sellerSnap] = await Promise.all([
      db
        .collection('lots')
        .doc(id)
        .collection('comments')
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get(),
      db.collection('users').doc(lot.sellerId).get(),
    ]);

    const comments = commentsSnap.docs.map((d) => {
      const c = d.data();
      return {
        id: d.id,
        authorName: c.authorName || 'Üye',
        authorRole: c.authorRole || 'buyer',
        text: c.text || '',
        createdAt: c.createdAt || 0,
      };
    });

    const sellerInfo = sellerSnap.exists
      ? {
          id: lot.sellerId,
          name: sellerSnap.data().storeName || sellerSnap.data().name || lot.sellerName,
          city: sellerSnap.data().city || '',
          bio: sellerSnap.data().bio || '',
          followerCount: sellerSnap.data().followerCount || 0,
        }
      : {
          id: lot.sellerId,
          name: lot.sellerName || 'Satıcı',
          city: '',
          bio: '',
          followerCount: 0,
        };

    let personal = {
      isFavorite: false,
      isFollowingSeller: false,
      isHighestBidder: false,
      isSeller: false,
      canBroadcast: false,
      personalNote: '',
    };

    if (u) {
      const [favSnap, followSnap, noteSnap] = await Promise.all([
        db.collection('users').doc(u.uid).collection('favorites').doc(id).get(),
        db.collection('users').doc(u.uid).collection('following').doc(lot.sellerId).get(),
        db.collection('users').doc(u.uid).collection('notes').doc(id).get(),
      ]);
      const activeSellerRole = u.role === 'seller' || u.role === 'admin';
      const ownsLot = lot.sellerId === u.uid;
      personal = {
        isFavorite: favSnap.exists,
        isFollowingSeller: followSnap.exists,
        isHighestBidder: lot.highestBidderId === u.uid,
        isSeller: ownsLot,
        canBroadcast: (ownsLot && activeSellerRole) || u.role === 'admin',
        personalNote: noteSnap.exists ? noteSnap.data().text || '' : '',
      };
    }

    return json({
      lot: publicLot(lot),
      comments,
      seller: sellerInfo,
      personal,
    });
  } catch (err) {
    return fail(err);
  }
}

export async function PATCH(req, context) {
  try {
    sameOrigin(req);
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');
    const u = await user(req, true);
    await rate(u.uid, 'lot_manage', 40, 60_000);
    const input = await body(req);
    const { db } = firebase();
    const ref = db.collection('lots').doc(id);

    if (input?.action === 'close') {
      const snap = await ref.get();
      if (!snap.exists) throw new Problem(404, 'Lot bulunamadı.');
      const lot = snap.data();
      if (lot.sellerId !== u.uid && u.role !== 'admin') {
        throw new Problem(403, 'Bu işlemi yalnız satıcı veya yönetici yapabilir.');
      }
      const outcome = await finalize(id);
      if (!outcome) {
        throw new Problem(409, 'Lot henüz kapanış süresine ulaşmadı veya zaten kapalı.');
      }
      const updated = await ref.get();
      return json({ outcome, lot: publicLot(updated.data()) });
    }

    const updatedLot = await db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) throw new Problem(404, 'Lot bulunamadı.');
      const lot = snap.data();
      if (lot.sellerId !== u.uid && u.role !== 'admin') {
        throw new Problem(403, 'Bu ürünü yönetme yetkiniz yok.');
      }

      if (input?.action === 'publish') {
        seller(u);
        if (lot.status !== 'draft') {
          throw new Problem(409, 'Yalnız taslak durumundaki ürünler yayına alınabilir.');
        }
        const now = Date.now();
        const endsAt = now + (lot.duration || 300) * 1000;
        const hardEndsAt = endsAt + 15 * 60 * 1000;
        const update = {
          status: 'live',
          startsAt: now,
          endsAt,
          hardEndsAt,
          version: (lot.version || 0) + 1,
        };
        tx.update(ref, update);
        tx.set(db.collection('publicLots').doc(id), publicLot({ ...lot, ...update }));
        return publicLot({ ...lot, ...update });
      }

      if (input?.action === 'video') {
        seller(u);
        const now = Date.now();
        if (lot.status !== 'live' || (typeof lot.endsAt === 'number' && now >= lot.endsAt)) {
          throw new Problem(409, 'Video durumu yalnız süresi dolmamış canlı lotlarda değiştirilebilir.');
        }
        const videoActive = Boolean(input.videoActive);
        const update = { videoActive, version: (lot.version || 0) + 1 };
        tx.update(ref, update);
        tx.set(db.collection('publicLots').doc(id), publicLot({ ...lot, ...update }));
        return publicLot({ ...lot, ...update });
      }

      if (input?.action === 'cancel') {
        const now = Date.now();
        if (lot.status !== 'draft' && lot.status !== 'live') {
          throw new Problem(409, 'Yalnız taslak veya aktif lotlar iptal edilebilir.');
        }
        if (lot.status === 'live' && typeof lot.endsAt === 'number' && now >= lot.endsAt) {
          throw new Problem(409, 'Süresi dolmuş lot iptal edilemez, sonuçlandırılmalıdır.');
        }
        if ((lot.bidCount || 0) > 0 || (lot.soldCount || 0) > 0) {
          throw new Problem(409, 'Teklif veya satış almış ürün iptal edilemez.');
        }
        const update = {
          status: 'cancelled',
          videoActive: false,
          closedAt: now,
          version: (lot.version || 0) + 1,
        };
        tx.update(ref, update);
        tx.delete(db.collection('publicLots').doc(id));
        return publicLot({ ...lot, ...update });
      }

      throw new Problem(400, 'Desteklenmeyen işlem.');
    });

    return json({ lot: updatedLot });
  } catch (err) {
    return fail(err);
  }
}
