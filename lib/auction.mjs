import { firebase } from './firebase.mjs';
import {
  Problem,
  validateBid,
  validateDocId,
  validateIdempotencyKey,
  closeOutcome,
  publicLot,
  maskBidderName,
} from './domain.mjs';

export async function placeBid(id, u, amount, key) {
  validateDocId(id, 'lot kimliği');
  validateIdempotencyKey(key);
  const { db } = firebase();
  const lotRef = db.collection('lots').doc(id);
  const bidRef = lotRef.collection('bids').doc(`${u.uid}_${key}`);

  return db.runTransaction(async (tx) => {
    const [snap, old] = await Promise.all([tx.get(lotRef), tx.get(bidRef)]);
    if (!snap.exists) throw new Problem(404, 'Mezat bulunamadı.');

    if (old.exists) {
      if (old.data().amount !== amount) {
        throw new Problem(409, 'İşlem anahtarı farklı bir tutarla daha önce kullanıldı.');
      }
      return { accepted: true, duplicate: true, lot: publicLot(snap.data()) };
    }

    const lot = snap.data();
    const now = Date.now();
    const update = validateBid(lot, u.uid, amount, now);
    const bidderLabel = maskBidderName(u.name);
    const prevRecent = Array.isArray(lot.recentBids) ? lot.recentBids : [];
    const recentBids = [
      { amount, bidderLabel, createdAt: now, version: update.version },
      ...prevRecent,
    ].slice(0, 12);

    const enrichedUpdate = {
      ...update,
      highestBidderLabel: bidderLabel,
      highestBidderName: u.name || 'Üye',
      recentBids,
    };

    tx.update(lotRef, enrichedUpdate);
    tx.set(db.collection('publicLots').doc(id), publicLot({ ...lot, ...enrichedUpdate }));
    tx.create(bidRef, {
      amount,
      buyerId: u.uid,
      bidderLabel,
      createdAt: now,
      version: update.version,
    });

    return { accepted: true, lot: publicLot({ ...lot, ...enrichedUpdate }) };
  });
}

export async function finalize(id) {
  validateDocId(id, 'lot kimliği');
  const { db } = firebase();
  const ref = db.collection('lots').doc(id);

  return db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) return null;
    const lot = s.data();
    const now = Date.now();
    const outcome = closeOutcome(lot, now);
    if (!outcome) return null;

    if (outcome.orderId) {
      const order = db.collection('orders').doc(outcome.orderId);
      tx.create(order, {
        id: order.id,
        lotId: id,
        title: lot.title,
        category: lot.category || 'Diğer',
        image: lot.image || '',
        buyerId: lot.highestBidderId,
        buyerName: lot.highestBidderName || lot.highestBidderLabel || 'Alıcı',
        sellerId: lot.sellerId,
        sellerName: lot.sellerName || 'Satıcı',
        amount: lot.currentPrice,
        currency: 'TRY',
        status: 'awaiting_payment',
        buyerNote: '',
        sellerNote: '',
        createdAt: now,
        updatedAt: now,
      });
    }

    const update = { ...outcome, closedAt: now, videoActive: false, version: lot.version + 1 };
    tx.update(ref, update);
    tx.set(db.collection('publicLots').doc(id), publicLot({ ...lot, ...update }));
    return outcome;
  });
}

export async function sweep() {
  const { db } = firebase();
  const q = await db
    .collection('lots')
    .where('status', '==', 'live')
    .where('endsAt', '<=', Date.now())
    .orderBy('endsAt')
    .limit(100)
    .get();
  const results = [];
  const batchSize = 15;
  for (let i = 0; i < q.docs.length; i += batchSize) {
    const chunk = q.docs.slice(i, i + batchSize);
    const settled = await Promise.allSettled(chunk.map((d) => finalize(d.id)));
    results.push(...settled);
  }
  return results;
}

export async function buyNow(id, u, key) {
  validateDocId(id, 'lot kimliği');
  validateIdempotencyKey(key);
  const { db } = firebase();
  const ref = db.collection('lots').doc(id);
  const order = db.collection('orders').doc(`buy_${u.uid}_${key}`);

  return db.runTransaction(async (tx) => {
    const [s, o] = await Promise.all([tx.get(ref), tx.get(order)]);
    if (o.exists) {
      if (o.data().lotId !== id) {
        throw new Problem(409, 'İşlem anahtarı başka bir üründe kullanılmış.');
      }
      return o.data();
    }
    if (!s.exists) throw new Problem(404, 'Ürün bulunamadı.');
    const l = s.data();
    const now = Date.now();
    if (
      l.mode !== 'fixed' ||
      l.status !== 'live' ||
      typeof l.endsAt !== 'number' ||
      (typeof l.startsAt === 'number' && now < l.startsAt) ||
      now >= l.endsAt ||
      l.stock < 1
    ) {
      throw new Problem(409, 'Ürün artık satışta değil.');
    }
    if (l.sellerId === u.uid) {
      throw new Problem(403, 'Kendi ürününüzü satın alamazsınız.');
    }

    const data = {
      id: order.id,
      lotId: id,
      title: l.title,
      category: l.category || 'Diğer',
      image: l.image || '',
      buyerId: u.uid,
      buyerName: u.name || 'Alıcı',
      sellerId: l.sellerId,
      sellerName: l.sellerName || 'Satıcı',
      amount: l.startPrice,
      currency: 'TRY',
      status: 'awaiting_payment',
      buyerNote: '',
      sellerNote: '',
      createdAt: now,
      updatedAt: now,
    };

    tx.create(order, data);
    const remainingStock = l.stock - 1;
    const update = {
      stock: remainingStock,
      soldCount: (l.soldCount || 0) + 1,
      status: remainingStock === 0 ? 'sold' : 'live',
      ...(remainingStock === 0 ? { closedAt: now, videoActive: false } : {}),
      version: l.version + 1,
    };
    tx.update(ref, update);
    tx.set(db.collection('publicLots').doc(id), publicLot({ ...l, ...update }));
    return data;
  });
}
