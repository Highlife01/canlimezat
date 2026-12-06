import test from 'node:test';
import assert from 'node:assert/strict';
import {
  closeOutcome,
  maskBidderName,
  publicLot,
  publicUserProfile,
  sanitizeImageUrl,
  validateBid,
  validateDocId,
  validateIdempotencyKey,
} from '../lib/domain.mjs';
import { sameOrigin } from '../lib/http.mjs';
import {
  adminSellerReviewSchema,
  bidSchema,
  commentSchema,
  createLotSchema,
  livekitTokenSchema,
  sellerApplySchema,
  signupSchema,
} from '../lib/validators.mjs';

test('validateDocId blocks path traversal and nested Firestore subcollection paths', () => {
  assert.equal(validateDocId('lot_123-abc_XYZ'), 'lot_123-abc_XYZ');
  assert.throws(() => validateDocId(''));
  assert.throws(() => validateDocId('uid/notes/secret'));
  assert.throws(() => validateDocId('../users/admin'));
  assert.throws(() => validateDocId('lot with spaces'));
});

test('idempotency key validator blocks traversal and malformed keys', () => {
  assert.equal(validateIdempotencyKey('abc123_XYZ-99'), 'abc123_XYZ-99');
  assert.throws(() => validateIdempotencyKey(''));
  assert.throws(() => validateIdempotencyKey('short'));
  assert.throws(() => validateIdempotencyKey('../escape'));
  assert.throws(() => validateIdempotencyKey('a/b/c/d/e/f'));
});

test('bidder name masking protects identity while preserving Turkish readability', () => {
  assert.equal(maskBidderName('İbrahim Kaya'), 'İ*** K.');
  assert.equal(maskBidderName('şule'), 'Ş***');
  assert.equal(maskBidderName('   '), 'Üye');
});

test('publicUserProfile strips internal fields like disabled and revokedBefore', () => {
  const safe = publicUserProfile('uid1', {
    name: 'Deniz',
    email: 'deniz@example.com',
    role: 'buyer',
    disabled: false,
    revokedBefore: 12345,
    secretFlag: true,
  });
  assert.equal(safe.uid, 'uid1');
  assert.equal('disabled' in safe, false);
  assert.equal('revokedBefore' in safe, false);
  assert.equal('secretFlag' in safe, false);
});

test('image URL sanitizer blocks XSS, non-HTTPS, credentials, private IPs, SVG, and oversized payloads', () => {
  assert.equal(sanitizeImageUrl(''), '');
  assert.equal(sanitizeImageUrl('/images/plate-horology.jpg'), '/images/plate-horology.jpg');
  assert.equal(sanitizeImageUrl('https://example.com/photo.jpg'), 'https://example.com/photo.jpg');
  assert.equal(
    sanitizeImageUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='),
    'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
  );

  assert.throws(() => sanitizeImageUrl('javascript:alert(1)'));
  assert.throws(() => sanitizeImageUrl('http://insecure.example.com/a.jpg'));
  assert.throws(() => sanitizeImageUrl('https://user:pass@example.com/a.jpg'));
  assert.throws(() => sanitizeImageUrl('https://127.0.0.1/internal.jpg'));
  assert.throws(() => sanitizeImageUrl('https://169.254.169.254/latest/meta-data/'));
  assert.throws(() => sanitizeImageUrl('https://localhost/a.jpg'));
  assert.throws(() => sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='));
  assert.throws(() => sanitizeImageUrl('/images/../secrets.txt'));
  assert.throws(() => sanitizeImageUrl(`data:image/jpeg;base64,${'A'.repeat(160_000)}`));
});

test('validateBid rejects before startsAt, blocks auction lockout jump, and handles missing hardEndsAt', () => {
  const lot = {
    id: 'lot_2',
    mode: 'auction',
    status: 'live',
    sellerId: 'seller1',
    startPrice: 5000,
    currentPrice: 5000,
    increment: 500,
    bidCount: 0,
    highestBidderId: null,
    startsAt: 200_000,
    endsAt: 300_000,
    hardEndsAt: 360_000,
    antiSnipeSeconds: 20,
    extensionCount: 0,
    version: 0,
  };

  assert.throws(() => validateBid(lot, 'buyer1', 5000, 150_000));
  assert.throws(() => validateBid(lot, 'buyer1', 1_000_000_000_000, 250_000));
  const res = validateBid(lot, 'buyer1', 5000, 290_000);
  assert.equal(res.endsAt, 310_000);
  assert.equal(res.extensionCount, 1);

  const noHardCap = validateBid({ ...lot, hardEndsAt: null }, 'buyer1', 5000, 295_000);
  assert.equal(noHardCap.endsAt, 300_000);
});

test('closeOutcome handles fixed-price completion cleanly', () => {
  const fixed = { id: 'f1', mode: 'fixed', status: 'live', endsAt: 1000 };
  assert.equal(closeOutcome(fixed, 999), null);
  assert.deepEqual(closeOutcome(fixed, 1000), { status: 'completed', orderId: null });
});

test('publicLot strips private bidder identifiers from root and recentBids', () => {
  const pub = publicLot({
    id: 'lot_safe',
    title: 'Saat',
    status: 'live',
    highestBidderId: 'secret-uid-123',
    highestBidderName: 'Gizli İsim',
    highestBidderLabel: 'G*** İ.',
    recentBids: [
      { amount: 5000, buyerId: 'secret-uid-123', bidderLabel: 'G*** İ.', createdAt: 1000, version: 1 },
    ],
  });

  assert.equal('highestBidderId' in pub, false);
  assert.equal('highestBidderName' in pub, false);
  assert.equal(pub.hasBidder, true);
  assert.equal('buyerId' in pub.recentBids[0], false);
  assert.equal(pub.recentBids[0].bidderLabel, 'G*** İ.');
});

test('sameOrigin normalizes trailing slash in APP_ORIGIN and blocks foreign origins', () => {
  const prev = process.env.APP_ORIGIN;
  try {
    process.env.APP_ORIGIN = 'https://canlimezat.web.app/';
    const okReq = new Request('https://canlimezat.web.app/api/lots', {
      method: 'POST',
      headers: { origin: 'https://canlimezat.web.app' },
    });
    assert.doesNotThrow(() => sameOrigin(okReq));

    const badReq = new Request('https://canlimezat.web.app/api/lots', {
      method: 'POST',
      headers: { origin: 'https://evil.example' },
    });
    assert.throws(() => sameOrigin(badReq));
  } finally {
    if (prev === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = prev;
  }
});

test('Zod request validators accept clean Turkish inputs and reject invalid shapes or traversal IDs', () => {
  assert.ok(signupSchema.parse({ name: 'Çağlar Şen', email: 'test@example.com', password: 'secret12' }));
  assert.throws(() => signupSchema.parse({ name: 'A', email: 'not-an-email', password: '123' }));

  assert.ok(
    sellerApplySchema.parse({
      storeName: 'Galata Horoloji',
      city: 'İstanbul',
      categoryFocus: 'Saat & Horoloji',
      bio: 'Koleksiyonluk mekanik saatler ve antika cep saatleri.',
    }),
  );

  assert.ok(
    createLotSchema.parse({
      title: '1960 Kurmalı Cep Saati',
      description: 'Çalışır durumda, temiz kadranlı mekanik saat.',
      category: 'Saat & Horoloji',
      mode: 'auction',
      startPrice: 12000,
      increment: 500,
      duration: 600,
      publishNow: true,
    }),
  );

  assert.ok(bidSchema.parse({ amount: 12500, idempotencyKey: 'bid_key_123456' }));
  assert.ok(commentSchema.parse({ text: 'Mekanizma bakım tarihi nedir?' }));
  assert.ok(adminSellerReviewSchema.parse({ uid: 'uid_abc123', decision: 'approve' }));
  assert.throws(() => adminSellerReviewSchema.parse({ uid: 'uid/nested/doc', decision: 'approve' }));
  assert.throws(() => livekitTokenSchema.parse({ lotId: 'lot/sub/doc', role: 'viewer' }));
});
