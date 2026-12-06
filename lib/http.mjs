import crypto from 'node:crypto';
import { firebase } from './firebase.mjs';
import { Problem } from './domain.mjs';

export const COOKIE = '__session';
export const SESSION_MS = 5 * 24 * 60 * 60 * 1000;

export const json = (data, status = 200, headers = {}) =>
  Response.json(data, {
    status,
    headers: { 'Cache-Control': 'no-store', ...headers },
  });

export function fail(error) {
  if (error instanceof Problem) {
    return json({ error: error.message }, error.status);
  }
  if (error?.name === 'ZodError') {
    const firstIssue = error.issues?.[0]?.message;
    return json({ error: firstIssue || 'Geçersiz form alanları.' }, 400);
  }
  console.error('Request failed', error?.code || error?.name || 'UnknownError');
  return json(
    { error: 'Sunucu işlemi tamamlayamadı. Lütfen birkaç saniye sonra tekrar deneyin.' },
    500,
  );
}

export function sameOrigin(req) {
  const rawExpected =
    process.env.APP_ORIGIN ||
    (process.env.NODE_ENV !== 'production' ? 'http://localhost:3000' : '');
  let expected = '';
  try {
    expected = rawExpected ? new URL(rawExpected).origin : '';
  } catch {
    expected = '';
  }
  const origin = req.headers.get('origin');
  if (!expected || !origin || origin !== expected) {
    throw new Problem(403, 'İstek kaynağı doğrulanamadı.');
  }
}

export async function body(req, maxBytes = 24_000) {
  if (!req.headers.get('content-type')?.includes('application/json')) {
    throw new Problem(415, 'JSON gerekli.');
  }
  const declaredLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    throw new Problem(413, 'İstek boyutu sınırı aşıldı.');
  }
  const reader = req.body?.getReader?.();
  let raw = '';
  if (reader) {
    const chunks = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Ignore cancel error
        }
        throw new Problem(413, 'İstek boyutu sınırı aşıldı.');
      }
      chunks.push(value);
    }
    raw = Buffer.concat(chunks).toString('utf8');
  } else {
    raw = await req.text();
    if (Buffer.byteLength(raw, 'utf8') > maxBytes) {
      throw new Problem(413, 'İstek boyutu sınırı aşıldı.');
    }
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Problem(400, 'Geçersiz JSON.');
  }
}

export function sessionCookie(value, age = SESSION_MS / 1000) {
  const secure =
    process.env.APP_ORIGIN?.startsWith('https://') || process.env.NODE_ENV === 'production'
      ? '; Secure'
      : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure}`;
}

export function clientRateKey(req) {
  const forwarded = req.headers.get('x-forwarded-for') || '';
  const parts = forwarded
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const ip = parts[parts.length - 1] || req.headers.get('x-real-ip') || 'unknown';
  const salt = process.env.FIREBASE_PROJECT_ID || 'canlimezat';
  return crypto.createHash('sha256').update(`${salt}:${ip}`).digest('hex').slice(0, 24);
}

export async function user(req, required = true) {
  const token = req.headers
    .get('cookie')
    ?.split(';')
    .map((s) => s.trim())
    .find((s) => s.startsWith(COOKIE + '='))
    ?.slice(COOKIE.length + 1);
  if (!token) {
    if (required) throw new Problem(401, 'Önce giriş yapın.');
    return null;
  }
  const { auth, db } = firebase();
  let decoded;
  try {
    decoded = await auth.verifySessionCookie(token, true);
  } catch {
    if (required) throw new Problem(401, 'Oturum geçersiz veya süresi dolmuş.');
    return null;
  }
  const snap = await db.collection('users').doc(decoded.uid).get();
  if (!snap.exists || snap.data()?.disabled) {
    if (required) throw new Problem(403, 'Hesap etkin değil.');
    return null;
  }
  const data = snap.data();
  // CanlıMezat-scoped logout revocation check (without disrupting sibling apps on shared Auth)
  const authTimeMs = typeof decoded.auth_time === 'number' ? decoded.auth_time * 1000 : 0;
  if (typeof data.revokedBefore === 'number' && authTimeMs < data.revokedBefore) {
    if (required) throw new Problem(401, 'Oturum sonlandırılmış. Lütfen yeniden giriş yapın.');
    return null;
  }
  return { ...data, uid: decoded.uid, email: decoded.email || data.email || '' };
}

export function seller(u) {
  if (!['seller', 'admin'].includes(u.role)) {
    throw new Problem(403, 'Onaylı satıcı hesabı gerekli.');
  }
}

export function admin(u) {
  if (u.role !== 'admin') {
    throw new Problem(403, 'Yönetici yetkisi gerekli.');
  }
}

export async function verifyCronOrAdmin(req) {
  const secret = process.env.CRON_SECRET || '';
  const authHeader = req.headers.get('authorization') || '';
  if (secret.length >= 24 && authHeader.startsWith('Bearer ')) {
    const provided = authHeader.slice(7);
    const a = crypto.createHash('sha256').update(provided).digest();
    const b = crypto.createHash('sha256').update(secret).digest();
    if (crypto.timingSafeEqual(a, b)) {
      return { mode: 'cron' };
    }
  }
  sameOrigin(req);
  const u = await user(req, true);
  admin(u);
  return { mode: 'admin', uid: u.uid };
}

export async function rate(subjectKey, scope, max, windowMs) {
  const safeSubject = String(subjectKey || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const safeScope = String(scope || 'op').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  const { db } = firebase();
  const now = Date.now();
  const bucket = Math.floor(now / windowMs);
  const ref = db.collection('rateLimits').doc(`${safeScope}_${safeSubject}_${bucket}`);
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    const count = s.exists ? s.data().count : 0;
    if (count >= max) {
      throw new Problem(429, 'Çok fazla işlem. Biraz sonra yeniden deneyin.');
    }
    tx.set(ref, {
      count: count + 1,
      expiresAt: new Date((bucket + 2) * windowMs),
    });
  });
}
