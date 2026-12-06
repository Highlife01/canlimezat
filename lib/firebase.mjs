import { applicationDefault, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

function resolveNamedDatabaseId() {
  const databaseId = (process.env.FIRESTORE_DATABASE_ID || 'canlimezat').trim();
  if (!databaseId || databaseId === '(default)') {
    throw new Error('FIRESTORE_DATABASE_ID must be a dedicated named database, never (default).');
  }
  return databaseId;
}

export function firebase() {
  const projectId = process.env.FIREBASE_PROJECT_ID || 'karacateknik-b202f';
  const databaseId = resolveNamedDatabaseId();
  const app = getApps()[0] || initializeApp({ credential: applicationDefault(), projectId });
  return {
    db: getFirestore(app, databaseId),
    auth: getAuth(app),
    projectId,
    databaseId,
  };
}

export function publicFirebaseConfig() {
  const projectId = process.env.FIREBASE_PROJECT_ID || 'karacateknik-b202f';
  const firestoreDatabaseId = resolveNamedDatabaseId();
  const apiKey = process.env.FIREBASE_WEB_API_KEY || '';
  const appId = process.env.FIREBASE_WEB_APP_ID || '';
  const authDomain = process.env.FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`;
  const livekitUrl = process.env.LIVEKIT_URL || '';
  const livekitEnabled = Boolean(
    livekitUrl && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET,
  );

  return {
    projectId,
    firestoreDatabaseId,
    apiKey,
    appId,
    authDomain,
    livekitUrl: livekitEnabled ? livekitUrl : '',
    livekitEnabled,
  };
}
