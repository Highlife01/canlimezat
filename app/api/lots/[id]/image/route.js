import { firebase } from '@/lib/firebase.mjs';
import { Problem, validateDocId } from '@/lib/domain.mjs';
import { fail, user } from '@/lib/http.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req, context) {
  try {
    const { id } = await context.params;
    validateDocId(id, 'lot kimliği');

    const { db } = firebase();
    const [lotSnap, imgSnap] = await Promise.all([
      db.collection('lots').doc(id).get(),
      db.collection('lotImages').doc(id).get(),
    ]);

    if (!lotSnap.exists || !imgSnap.exists) {
      throw new Problem(404, 'Görsel bulunamadı.');
    }

    const lot = lotSnap.data();
    if (lot.status === 'draft' || lot.status === 'cancelled') {
      const u = await user(req, false);
      if (!u || (u.uid !== lot.sellerId && u.role !== 'admin')) {
        throw new Problem(404, 'Görsel bulunamadı.');
      }
    }

    const imgData = imgSnap.data();
    const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
    const contentType = allowedTypes.has(imgData.contentType) ? imgData.contentType : 'image/jpeg';
    const buffer = Buffer.from(imgData.base64 || '', 'base64');

    return new Response(buffer, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control':
          lot.status === 'draft' || lot.status === 'cancelled'
            ? 'private, no-store'
            : 'public, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    return fail(err);
  }
}
