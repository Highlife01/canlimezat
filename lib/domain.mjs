export const CATEGORIES = [
  'Saat & Horoloji',
  'Antika & Obje',
  'Nümismatik',
  'Sanat & Hat',
  'Mücevher',
  'Elektronik & Optik',
  'Plak & Efemera',
  'Tasarım & Mobilya',
  'Diğer',
];

export class Problem extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function money(n) {
  return Number.isSafeInteger(n) && n >= 0 && n <= 1_000_000_000_000;
}

export function minimum(lot) {
  return lot.bidCount === 0 ? lot.startPrice : lot.currentPrice + lot.increment;
}

export function validateDocId(id, label = 'kayıt kimliği') {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(id)) {
    throw new Problem(400, `Geçersiz ${label}.`);
  }
  return id;
}

export function validateIdempotencyKey(key) {
  if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{6,64}$/.test(key)) {
    throw new Problem(400, 'Geçersiz işlem anahtarı.');
  }
  return key;
}

export function maskBidderName(name) {
  const clean = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (!clean) return 'Üye';
  const parts = clean.split(' ');
  const first = parts[0] || 'Üye';
  const maskedFirst = first.slice(0, 1).toLocaleUpperCase('tr-TR') + '***';
  if (parts.length > 1 && parts[1]) {
    return `${maskedFirst} ${parts[1].slice(0, 1).toLocaleUpperCase('tr-TR')}.`;
  }
  return maskedFirst;
}

export function publicUserProfile(uid, data = {}, emailFallback = '') {
  return {
    uid,
    name: data.name || 'Mezat üyesi',
    email: data.email || emailFallback || '',
    role: data.role || 'buyer',
    sellerStatus: data.sellerStatus || 'none',
    storeName: data.storeName || '',
    city: data.city || '',
    bio: data.bio || '',
    followerCount: data.followerCount || 0,
    createdAt: data.createdAt || null,
  };
}

function isBlockedHostname(hostname) {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === '::1' ||
    h === '0.0.0.0' ||
    h.startsWith('fc') ||
    h.startsWith('fd') ||
    h.startsWith('fe80:')
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  return false;
}

export function sanitizeImageUrl(url) {
  if (!url) return '';
  if (typeof url !== 'string') throw new Problem(400, 'Geçersiz görsel adresi.');
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) {
    if (!/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
      throw new Problem(400, 'Yalnız JPEG, PNG veya WebP görsel desteklenir.');
    }
    if (trimmed.length > 150_000) {
      throw new Problem(413, 'Görsel boyutu çok büyük. Lütfen daha küçük bir görsel seçin.');
    }
    return trimmed;
  }
  if (trimmed.startsWith('/images/')) {
    if (trimmed.includes('..') || !/^\/images\/[a-zA-Z0-9._/-]+$/.test(trimmed)) {
      throw new Problem(400, 'Geçersiz yerel görsel yolu.');
    }
    return trimmed;
  }
  if (trimmed.length > 2048) {
    throw new Problem(400, 'Görsel bağlantısı çok uzun.');
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Problem(400, 'Geçersiz görsel bağlantısı.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Problem(400, 'Görsel bağlantısı HTTPS olmalıdır.');
  }
  if (parsed.username || parsed.password) {
    throw new Problem(400, 'Görsel bağlantısı kimlik bilgisi içeremez.');
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Problem(400, 'Yerel veya özel ağ görsel adresleri kullanılamaz.');
  }
  return parsed.toString();
}

export function validateBid(lot, uid, amount, now) {
  if (
    lot.mode !== 'auction' ||
    lot.status !== 'live' ||
    typeof lot.endsAt !== 'number' ||
    (typeof lot.startsAt === 'number' && now < lot.startsAt) ||
    now >= lot.endsAt
  ) {
    throw new Problem(409, 'Mezat sona ermiş veya açık değil.');
  }
  if (lot.sellerId === uid) {
    throw new Problem(403, 'Kendi ürününüze teklif veremezsiniz.');
  }
  if (lot.highestBidderId === uid) {
    throw new Problem(409, 'Zaten en yüksek teklif sizde.');
  }
  const minRequired = minimum(lot);
  if (!money(amount) || amount < minRequired) {
    throw new Problem(409, 'Teklif güncel minimum tutarın altında.');
  }
  const stepFloor = Math.max(lot.increment || 0, 1000);
  const maxAllowed = Math.min(
    1_000_000_000_000,
    Math.max(minRequired + stepFloor * 50, Math.round(minRequired * 5)),
  );
  if (amount > maxAllowed) {
    throw new Problem(409, 'Teklif tutarı tek seferlik üst artış sınırını aşıyor.');
  }
  const extend = (lot.antiSnipeSeconds || 0) * 1000;
  const hardCap = typeof lot.hardEndsAt === 'number' ? lot.hardEndsAt : lot.endsAt;
  const endsAt =
    extend && lot.endsAt - now <= extend
      ? Math.min(hardCap, Math.max(lot.endsAt, now + extend))
      : lot.endsAt;
  const extended = endsAt > lot.endsAt;
  return {
    currentPrice: amount,
    highestBidderId: uid,
    bidCount: lot.bidCount + 1,
    endsAt,
    version: lot.version + 1,
    ...(extended ? { extensionCount: (lot.extensionCount || 0) + 1 } : {}),
  };
}

export function closeOutcome(lot, now) {
  if (lot.status !== 'live' || typeof lot.endsAt !== 'number' || now < lot.endsAt) return null;
  if (lot.mode === 'fixed') return { status: 'completed', orderId: null };
  return lot.highestBidderId
    ? { status: 'sold', orderId: `auction_${lot.id}` }
    : { status: 'unsold', orderId: null };
}

export function publicLot(lot) {
  const fields = [
    'id',
    'title',
    'description',
    'category',
    'mode',
    'startPrice',
    'increment',
    'duration',
    'stock',
    'soldCount',
    'image',
    'conditionGrade',
    'period',
    'origin',
    'antiSnipeSeconds',
    'extensionCount',
    'sellerId',
    'sellerName',
    'roomId',
    'videoActive',
    'currency',
    'status',
    'bidCount',
    'currentPrice',
    'highestBidderLabel',
    'favoriteCount',
    'commentCount',
    'startsAt',
    'endsAt',
    'hardEndsAt',
    'createdAt',
    'version',
    'closedAt',
  ];
  const safe = Object.fromEntries(
    fields.filter((k) => lot[k] !== undefined).map((k) => [k, lot[k]]),
  );
  if (Array.isArray(lot.recentBids)) {
    safe.recentBids = lot.recentBids.slice(0, 12).map((b) => ({
      amount: b.amount,
      bidderLabel: b.bidderLabel || 'Üye',
      createdAt: b.createdAt,
      version: b.version,
    }));
  }
  return { ...safe, hasBidder: !!lot.highestBidderId };
}
