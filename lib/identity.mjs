import { firebase } from './firebase.mjs';
import { Problem, publicUserProfile } from './domain.mjs';
import { SESSION_MS } from './http.mjs';

export async function login({ email, password, name }, signup) {
  const key = process.env.FIREBASE_AUTH_API_KEY || process.env.FIREBASE_WEB_API_KEY;
  if (!key) throw new Error('FIREBASE_WEB_API_KEY missing');
  const endpoint = signup ? 'signUp' : 'signInWithPassword';
  const r = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:${endpoint}?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
      cache: 'no-store',
    },
  );
  const data = await r.json();
  if (!r.ok) {
    const code = data?.error?.message || '';
    if (r.status === 429 || code.includes('TOO_MANY_ATTEMPTS')) {
      throw new Problem(429, 'Çok fazla deneme yapıldı. Lütfen biraz bekleyin.');
    }
    throw new Problem(
      400,
      signup
        ? 'Kayıt yapılamadı. Bilgilerinizi kontrol edin veya mevcut hesabınızla giriş yapın.'
        : 'E-posta veya şifre hatalı.',
    );
  }

  const { auth, db } = firebase();
  const decoded = await auth.verifyIdToken(data.idToken);
  const ref = db.collection('users').doc(decoded.uid);
  const cleanEmail = (decoded.email || email || '').trim().toLowerCase();

  let profile = null;
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) {
      const next = {
        name: (name || '').trim() || cleanEmail.split('@')[0] || 'Mezat üyesi',
        email: cleanEmail,
        role: 'buyer',
        sellerStatus: 'none',
        storeName: '',
        city: '',
        bio: '',
        followerCount: 0,
        createdAt: Date.now(),
        disabled: false,
      };
      tx.create(ref, next);
      profile = publicUserProfile(decoded.uid, next, cleanEmail);
    } else {
      const existing = s.data();
      if (existing.disabled) {
        throw new Problem(403, 'Hesap kapatılmış.');
      }
      profile = publicUserProfile(decoded.uid, existing, cleanEmail);
    }
  });

  const token = await auth.createSessionCookie(data.idToken, { expiresIn: SESSION_MS });
  return { token, profile };
}

/**
 * Invalidates CanlıMezat sessions for this user inside the dedicated named DB
 * without revoking refresh tokens for sibling apps sharing the Firebase Auth project.
 */
export async function revokeCanliMezatSessions(uid) {
  try {
    const { db } = firebase();
    await db.collection('users').doc(uid).set({ revokedBefore: Date.now() }, { merge: true });
  } catch {
    // Best-effort revocation
  }
}
