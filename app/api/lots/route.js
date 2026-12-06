import crypto from 'node:crypto';
import { firebase } from '@/lib/firebase.mjs';
import { publicLot, sanitizeImageUrl } from '@/lib/domain.mjs';
import { body, fail, json, rate, sameOrigin, seller, user } from '@/lib/http.mjs';
import { createLotSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req) {
  try {
    const url = new URL(req.url);
    const mine = url.searchParams.get('mine') === '1';
    const statusFilter = url.searchParams.get('status') || '';
    const categoryFilter = url.searchParams.get('category') || '';
    const modeFilter = url.searchParams.get('mode') || '';
    const search = (url.searchParams.get('q') || '').trim().toLocaleLowerCase('tr-TR');

    const { db } = firebase();

    if (mine) {
      const u = await user(req, true);
      seller(u);
      const snap = await db
        .collection('lots')
        .where('sellerId', '==', u.uid)
        .orderBy('createdAt', 'desc')
        .limit(80)
        .get();
      return json({
        lots: snap.docs.map((d) => publicLot(d.data())),
      });
    }

    // Query live lots using composite index (status ASC, endsAt ASC) + recent history so active auctions are never evicted
    const [liveSnap, recentSnap] = await Promise.all([
      db
        .collection('publicLots')
        .where('status', '==', 'live')
        .orderBy('endsAt', 'asc')
        .limit(100)
        .get(),
      db
        .collection('publicLots')
        .orderBy('createdAt', 'desc')
        .limit(60)
        .get(),
    ]);

    const mergedMap = new Map();
    liveSnap.docs.forEach((d) => mergedMap.set(d.id, d.data()));
    recentSnap.docs.forEach((d) => {
      if (!mergedMap.has(d.id)) mergedMap.set(d.id, d.data());
    });

    let lots = Array.from(mergedMap.values());
    if (statusFilter && statusFilter !== 'all') {
      lots = lots.filter((l) => l.status === statusFilter);
    }
    if (categoryFilter && categoryFilter !== 'all') {
      lots = lots.filter((l) => l.category === categoryFilter);
    }
    if (modeFilter && modeFilter !== 'all') {
      lots = lots.filter((l) => l.mode === modeFilter);
    }
    if (search) {
      lots = lots.filter((l) =>
        `${l.title || ''} ${l.description || ''} ${l.sellerName || ''} ${l.category || ''}`
          .toLocaleLowerCase('tr-TR')
          .includes(search),
      );
    }

    lots.sort((a, b) => {
      if (a.status === 'live' && b.status !== 'live') return -1;
      if (b.status === 'live' && a.status !== 'live') return 1;
      if (a.status === 'live' && b.status === 'live') {
        return (a.endsAt || 0) - (b.endsAt || 0);
      }
      return (b.closedAt || b.createdAt || 0) - (a.closedAt || a.createdAt || 0);
    });

    return json({ lots });
  } catch (err) {
    return fail(err);
  }
}

export async function POST(req) {
  try {
    sameOrigin(req);
    const u = await user(req, true);
    seller(u);
    await rate(u.uid, 'create_lot', 20, 3_600_000);

    const raw = await body(req, 220_000);
    const input = createLotSchema.parse(raw);
    const cleanImage = sanitizeImageUrl(input.image);
    const now = Date.now();
    const id = `lot_${now.toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
    const roomId = `mezat-${id}`;

    let storedImageRef = cleanImage;
    let inlineImageDoc = null;
    if (cleanImage.startsWith('data:image/')) {
      const match = cleanImage.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (match) {
        inlineImageDoc = {
          lotId: id,
          sellerId: u.uid,
          contentType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
          base64: match[2],
          createdAt: now,
        };
        storedImageRef = `/api/lots/${id}/image`;
      }
    }

    const startsAt = input.publishNow ? now : null;
    const endsAt = input.publishNow ? now + input.duration * 1000 : null;
    const hardEndsAt = endsAt ? endsAt + 15 * 60 * 1000 : null;

    const lotDoc = {
      id,
      title: input.title,
      description: input.description,
      category: input.category,
      mode: input.mode,
      startPrice: input.startPrice,
      currentPrice: input.startPrice,
      increment: input.mode === 'auction' ? input.increment : 0,
      duration: input.duration,
      stock: input.mode === 'fixed' ? input.stock : 1,
      soldCount: 0,
      image: storedImageRef,
      conditionGrade: input.conditionGrade,
      period: input.period,
      origin: input.origin,
      antiSnipeSeconds: input.mode === 'auction' ? input.antiSnipeSeconds : 0,
      extensionCount: 0,
      sellerId: u.uid,
      sellerName: u.storeName || u.name || 'Onaylı Satıcı',
      roomId,
      videoActive: false,
      currency: 'TRY',
      status: input.publishNow ? 'live' : 'draft',
      bidCount: 0,
      highestBidderId: null,
      highestBidderLabel: '',
      highestBidderName: '',
      recentBids: [],
      favoriteCount: 0,
      commentCount: 0,
      startsAt,
      endsAt,
      hardEndsAt,
      createdAt: now,
      closedAt: null,
      version: 0,
    };

    const { db } = firebase();
    const batch = db.batch();
    batch.set(db.collection('lots').doc(id), lotDoc);
    if (inlineImageDoc) {
      batch.set(db.collection('lotImages').doc(id), inlineImageDoc);
    }
    if (input.publishNow) {
      batch.set(db.collection('publicLots').doc(id), publicLot(lotDoc));
    }
    await batch.commit();

    return json({ lot: publicLot(lotDoc) }, 201);
  } catch (err) {
    return fail(err);
  }
}
