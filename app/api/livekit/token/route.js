import crypto from 'node:crypto';
import { AccessToken } from 'livekit-server-sdk';
import { firebase } from '@/lib/firebase.mjs';
import { Problem, validateDocId } from '@/lib/domain.mjs';
import { body, clientRateKey, fail, json, rate, sameOrigin, user } from '@/lib/http.mjs';
import { livekitTokenSchema } from '@/lib/validators.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  try {
    sameOrigin(req);
    const url = process.env.LIVEKIT_URL || '';
    const apiKey = process.env.LIVEKIT_API_KEY || '';
    const apiSecret = process.env.LIVEKIT_API_SECRET || '';

    if (!url || !apiKey || !apiSecret) {
      return json({
        configured: false,
        reason: 'LiveKit video sırları yapılandırılmadığı için ürün görseli gösteriliyor.',
      });
    }

    const input = livekitTokenSchema.parse(await body(req));
    validateDocId(input.lotId, 'lot kimliği');

    const u = await user(req, input.role === 'publisher');
    await rate(u ? u.uid : clientRateKey(req), 'livekit', 20, 60_000);

    const { db } = firebase();
    const snap = await db.collection('lots').doc(input.lotId).get();
    const now = Date.now();
    if (!snap.exists) {
      throw new Problem(404, 'Aktif canlı yayın lotu bulunamadı.');
    }
    const lot = snap.data();
    if (lot.status !== 'live' || (typeof lot.endsAt === 'number' && now >= lot.endsAt)) {
      throw new Problem(409, 'Bu lot için canlı yayın süresi sona erdi.');
    }

    const activeSeller = Boolean(u && ['seller', 'admin'].includes(u.role));
    const canPublish =
      input.role === 'publisher' &&
      activeSeller &&
      Boolean(u && (u.uid === lot.sellerId || u.role === 'admin'));

    if (input.role === 'publisher' && !canPublish) {
      throw new Problem(403, 'Yalnız onaylı lot sahibi satıcı kamera yayını başlatabilir.');
    }

    if (input.role === 'viewer' && !lot.videoActive) {
      return json({
        configured: false,
        reason: 'Satıcı henüz kamera yayını başlatmadı; ürün görseli gösteriliyor.',
      });
    }

    const suffix = crypto.randomBytes(4).toString('hex');
    const identity = u ? `${input.role}_${u.uid}_${suffix}` : `viewer_${suffix}`;
    const name = u ? u.name || 'Üye' : 'İzleyici';
    const roomName = lot.roomId || `mezat-${lot.id}`;
    const remainingSec =
      typeof lot.endsAt === 'number' ? Math.max(60, Math.ceil((lot.endsAt - now) / 1000) + 300) : 3600;
    const ttlSeconds = Math.min(7200, remainingSec);

    const token = new AccessToken(apiKey, apiSecret, {
      identity,
      name,
      ttl: `${ttlSeconds}s`,
    });
    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish,
      canSubscribe: true,
      canPublishData: false,
    });

    return json({
      configured: true,
      url,
      room: roomName,
      token: await token.toJwt(),
      canPublish,
    });
  } catch (err) {
    return fail(err);
  }
}
