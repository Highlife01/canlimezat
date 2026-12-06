import { getApps, initializeApp } from 'firebase/app';
import {
  collection,
  getFirestore,
  initializeFirestore,
  limit,
  memoryLocalCache,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';

let cachedDb = null;

function getMemoryFirestore(config) {
  if (cachedDb) return cachedDb;
  if (!config?.apiKey || !config?.projectId || !config?.appId) {
    return null;
  }
  const databaseId = config.firestoreDatabaseId || 'canlimezat';
  const app =
    getApps()[0] ||
    initializeApp({
      apiKey: config.apiKey,
      projectId: config.projectId,
      appId: config.appId,
      authDomain: config.authDomain || `${config.projectId}.firebaseapp.com`,
    });

  try {
    // Strict memory-only cache: zero browser storage persistence
    cachedDb = initializeFirestore(app, { localCache: memoryLocalCache() }, databaseId);
  } catch {
    // During Fast Refresh/HMR, reuse already-initialized Firestore instance
    cachedDb = getFirestore(app, databaseId);
  }
  return cachedDb;
}

function mergeAndSort(liveDocs, recentDocs) {
  const map = new Map();
  liveDocs.forEach((item) => map.set(item.id, item));
  recentDocs.forEach((item) => {
    if (!map.has(item.id)) map.set(item.id, item);
  });
  const items = Array.from(map.values());
  items.sort((a, b) => {
    if (a.status === 'live' && b.status !== 'live') return -1;
    if (b.status === 'live' && a.status !== 'live') return 1;
    if (a.status === 'live' && b.status === 'live') {
      return (a.endsAt || 0) - (b.endsAt || 0);
    }
    return (b.closedAt || b.createdAt || 0) - (a.closedAt || a.createdAt || 0);
  });
  return items;
}

export function subscribePublicLots(config, onLots, onError) {
  const db = getMemoryFirestore(config);
  if (!db) return null;

  let liveItems = [];
  let recentItems = [];
  let hasLive = false;
  let hasRecent = false;
  let closed = false;

  const emit = () => {
    if (closed) return;
    if (hasLive || hasRecent) {
      onLots(mergeAndSort(liveItems, recentItems));
    }
  };

  try {
    const liveQuery = query(
      collection(db, 'publicLots'),
      where('status', '==', 'live'),
      orderBy('endsAt', 'asc'),
      limit(100),
    );
    const recentQuery = query(
      collection(db, 'publicLots'),
      orderBy('createdAt', 'desc'),
      limit(60),
    );

    const unsubLive = onSnapshot(
      liveQuery,
      (snapshot) => {
        liveItems = snapshot.docs.map((d) => d.data());
        hasLive = true;
        emit();
      },
      (err) => {
        if (!closed && onError) onError(err);
      },
    );

    const unsubRecent = onSnapshot(
      recentQuery,
      (snapshot) => {
        recentItems = snapshot.docs.map((d) => d.data());
        hasRecent = true;
        emit();
      },
      (err) => {
        if (!closed && onError) onError(err);
      },
    );

    return () => {
      closed = true;
      unsubLive();
      unsubRecent();
    };
  } catch (err) {
    if (onError) onError(err);
    return null;
  }
}
