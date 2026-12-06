'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Clock,
  Gavel,
  Heart,
  MessageSquare,
  ShoppingBag,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { apiRequest, createIdempotencyKey } from '../lib-client/api';
import { formatRemaining, formatTRY, formatTimeOnly, statusLabel } from '../lib-client/format';
import LiveVideoStage from './LiveVideoStage';

export default function LotRoomModal({
  lotId,
  liveLot,
  user,
  livekitEnabled,
  escapeDisabled = false,
  onClose,
  onRequireAuth,
  onLotMutated,
  onFavoriteChange,
  onOrderCreated,
}) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionFeedback, setActionFeedback] = useState(null);
  const [customBid, setCustomBid] = useState('');
  const [commentText, setCommentText] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteDirty, setNoteDirty] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);
  const [ownBidVersion, setOwnBidVersion] = useState(null);
  const [busyAction, setBusyAction] = useState('');
  const [duotone, setDuotone] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const closeBtnRef = useRef(null);
  const noteDirtyRef = useRef(false);
  const onCloseRef = useRef(onClose);
  const escapeDisabledRef = useRef(escapeDisabled);
  noteDirtyRef.current = noteDirty;
  onCloseRef.current = onClose;
  escapeDisabledRef.current = escapeDisabled;

  // Scoped 1-second timer only while lot room is open
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // Reset local per-lot note/bid tracking when switching lot or user
  useEffect(() => {
    setNoteDirty(false);
    noteDirtyRef.current = false;
    setOwnBidVersion(null);
    setActionFeedback(null);
  }, [lotId, user?.uid]);

  const loadDetail = useCallback(async () => {
    setError('');
    try {
      const res = await apiRequest(`/api/lots/${lotId}`);
      setDetail(res);
      if (!noteDirtyRef.current) {
        setNoteText(res.personal?.personalNote || '');
      }
      if (res.personal?.isHighestBidder && typeof res.lot?.version === 'number') {
        setOwnBidVersion(res.lot.version);
      }
    } catch (err) {
      setError(err?.message || 'Lot bilgileri yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [lotId, user?.uid]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  // Modal focus management, body scroll lock, Escape handling
  useEffect(() => {
    const previousFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKey = (e) => {
      if (e.key === 'Escape' && !escapeDisabledRef.current) {
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (previousFocus && typeof previousFocus.focus === 'function') {
        previousFocus.focus();
      }
    };
  }, []);

  const lot = useMemo(() => {
    if (!liveLot && !detail?.lot) return null;
    if (!detail?.lot) return liveLot;
    if (!liveLot) return detail.lot;
    return (liveLot.version || 0) >= (detail.lot.version || 0) ? liveLot : detail.lot;
  }, [liveLot, detail]);

  // Accurately reflects outbid state immediately when liveLot.version advances past user's bid
  const isHighestBidder = Boolean(
    user &&
      lot &&
      ((ownBidVersion !== null && lot.version === ownBidVersion) ||
        (detail?.personal?.isHighestBidder && lot.version === detail?.lot?.version)),
  );

  const remainingMs = lot?.endsAt ? Math.max(0, lot.endsAt - now) : 0;
  const isExpired = lot?.status === 'live' && remainingMs === 0;
  const minBid = lot
    ? lot.bidCount === 0
      ? lot.startPrice
      : lot.currentPrice + (lot.increment || 100)
    : 0;

  const quickAmounts = useMemo(() => {
    if (!lot || lot.mode !== 'auction') return [];
    const step = Math.max(10, lot.increment || 100);
    return [minBid, minBid + step, minBid + step * 3];
  }, [lot, minBid]);

  async function handleBid(amount) {
    if (!user) {
      onRequireAuth('login');
      return;
    }
    setActionFeedback(null);
    setBusyAction('bid');
    try {
      const res = await apiRequest(`/api/lots/${lot.id}/bid`, {
        method: 'POST',
        body: { amount: Math.round(amount), idempotencyKey: createIdempotencyKey() },
      });
      setCustomBid('');
      if (typeof res.lot?.version === 'number') {
        setOwnBidVersion(res.lot.version);
      }
      setActionFeedback({ tone: 'success', text: `Teklifiniz kaydedildi: ${formatTRY(amount)}` });
      if (onLotMutated && res.lot) onLotMutated(res.lot);
      loadDetail();
    } catch (err) {
      setActionFeedback({ tone: 'error', text: err?.message || 'Teklif kabul edilmedi.' });
    } finally {
      setBusyAction('');
    }
  }

  async function handleBuyNow() {
    if (!user) {
      onRequireAuth('login');
      return;
    }
    setActionFeedback(null);
    setBusyAction('buy');
    try {
      const res = await apiRequest(`/api/lots/${lot.id}/buy`, {
        method: 'POST',
        body: { idempotencyKey: createIdempotencyKey() },
      });
      setActionFeedback({
        tone: 'success',
        text: 'Siparişiniz oluşturuldu. Ödeme durumu Siparişler sekmesinde awaiting_payment olarak listelenir.',
      });
      if (onOrderCreated && res.order) onOrderCreated(res.order);
      loadDetail();
    } catch (err) {
      setActionFeedback({ tone: 'error', text: err?.message || 'Satın alma tamamlanamadı.' });
    } finally {
      setBusyAction('');
    }
  }

  async function handleCloseExpired() {
    if (!user) {
      onRequireAuth('login');
      return;
    }
    setActionFeedback(null);
    setBusyAction('close');
    try {
      await apiRequest(`/api/lots/${lot.id}/close`, { method: 'POST', body: {} });
      setActionFeedback({ tone: 'success', text: 'Mezat sunucu işlemiyle kesinleştirildi.' });
      if (onLotMutated) onLotMutated();
      loadDetail();
    } catch (err) {
      setActionFeedback({ tone: 'error', text: err?.message || 'Kapanış tamamlanamadı.' });
    } finally {
      setBusyAction('');
    }
  }

  async function handleToggleFavorite() {
    if (!user) {
      onRequireAuth('login');
      return;
    }
    try {
      const res = await apiRequest(`/api/lots/${lot.id}/favorite`, { method: 'POST', body: {} });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              lot: { ...prev.lot, favoriteCount: res.favoriteCount },
              personal: { ...prev.personal, isFavorite: res.isFavorite },
            }
          : prev,
      );
      if (onFavoriteChange) onFavoriteChange(lot.id, res.isFavorite);
      if (onLotMutated) onLotMutated();
    } catch (err) {
      setActionFeedback({ tone: 'error', text: err?.message || 'Favori güncellenemedi.' });
    }
  }

  async function handleToggleFollow() {
    if (!user) {
      onRequireAuth('login');
      return;
    }
    if (!detail?.seller?.id) return;
    try {
      const res = await apiRequest(`/api/sellers/${detail.seller.id}/follow`, {
        method: 'POST',
        body: {},
      });
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              seller: { ...prev.seller, followerCount: res.followerCount },
              personal: { ...prev.personal, isFollowingSeller: res.isFollowing },
            }
          : prev,
      );
    } catch (err) {
      setActionFeedback({ tone: 'error', text: err?.message || 'Takip işlemi tamamlanamadı.' });
    }
  }

  async function handleCommentSubmit(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth('login');
      return;
    }
    if (!commentText.trim()) return;
    setBusyAction('comment');
    try {
      const res = await apiRequest(`/api/lots/${lot.id}/comments`, {
        method: 'POST',
        body: { text: commentText.trim() },
      });
      setCommentText('');
      setDetail((prev) =>
        prev ? { ...prev, comments: [res.comment, ...(prev.comments || [])] } : prev,
      );
    } catch (err) {
      setActionFeedback({ tone: 'error', text: err?.message || 'Yorum gönderilemedi.' });
    } finally {
      setBusyAction('');
    }
  }

  async function handleSaveNote(e) {
    e.preventDefault();
    if (!user) {
      onRequireAuth('login');
      return;
    }
    setBusyAction('note');
    setNoteSaved(false);
    try {
      await apiRequest(`/api/lots/${lot.id}/note`, {
        method: 'PUT',
        body: { text: noteText },
      });
      setNoteDirty(false);
      noteDirtyRef.current = false;
      setNoteSaved(true);
    } catch (err) {
      setActionFeedback({ tone: 'error', text: err?.message || 'Kişisel not kaydedilemedi.' });
    } finally {
      setBusyAction('');
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lot-room-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !escapeDisabledRef.current) onCloseRef.current();
      }}
    >
      <div className="modal-panel modal-panel--wide">
        <div className="modal-panel__head">
          <div>
            <h2 id="lot-room-title">{lot ? lot.title : 'Lot yükleniyor…'}</h2>
            {lot && (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 'var(--space-sm)',
                  marginTop: 'var(--space-xs)',
                }}
              >
                <span
                  className={`status-tag ${
                    lot.status === 'live'
                      ? 'status-tag--live'
                      : lot.status === 'sold'
                        ? 'status-tag--sold'
                        : ''
                  }`}
                >
                  {statusLabel(lot.status)}
                </span>
                <span className="status-tag">{lot.category}</span>
                <span className="status-tag">
                  {lot.mode === 'auction' ? 'Açık artırma' : 'Hemen al'}
                </span>
              </div>
            )}
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={() => onCloseRef.current()}
            aria-label="Lot penceresini kapat"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {loading && !lot && <p>Lot detayları getiriliyor…</p>}
        {error && (
          <div className="inline-feedback inline-feedback--error" role="alert">
            {error}
          </div>
        )}

        {lot && (
          <div className="room-grid">
            <div className="room-stage">
              <LiveVideoStage
                lot={lot}
                livekitEnabled={livekitEnabled}
                canBroadcast={Boolean(detail?.personal?.canBroadcast)}
                duotone={duotone}
                onVideoStateChange={() => loadDetail()}
              />

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 'var(--space-xs)',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', gap: 'var(--space-xs)', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn--quiet btn--sm"
                    onClick={handleToggleFavorite}
                  >
                    <Heart size={16} aria-hidden="true" />
                    {detail?.personal?.isFavorite ? 'Favoride' : 'Favoriye ekle'} (
                    {detail?.lot?.favoriteCount ?? lot.favoriteCount ?? 0})
                  </button>
                  {detail?.seller && user?.uid !== detail.seller.id && (
                    <button
                      type="button"
                      className="btn btn--quiet btn--sm"
                      onClick={handleToggleFollow}
                    >
                      {detail.personal?.isFollowingSeller ? (
                        <UserCheck size={16} aria-hidden="true" />
                      ) : (
                        <UserPlus size={16} aria-hidden="true" />
                      )}
                      {detail.personal?.isFollowingSeller ? 'Takip ediliyor' : 'Satıcıyı takip et'} (
                      {detail.seller.followerCount || 0})
                    </button>
                  )}
                </div>

                {lot.image && (
                  <button
                    type="button"
                    className="btn btn--quiet btn--sm"
                    onClick={() => setDuotone((d) => !d)}
                  >
                    {duotone ? 'Doğal renkte incele' : 'Baskı tonunda incele'}
                  </button>
                )}
              </div>

              <div className="rule-hair" style={{ paddingTop: 'var(--space-md)' }}>
                <h3>Ürün bilgisi ve ekspertiz</h3>
                <p style={{ marginTop: 'var(--space-xs)' }}>{lot.description}</p>
                <dl className="particulars" style={{ marginTop: 'var(--space-md)' }}>
                  <div className="particulars__row">
                    <dt className="particulars__key">Satıcı</dt>
                    <dd className="particulars__val">
                      {detail?.seller?.name || lot.sellerName}
                      {detail?.seller?.city ? `, ${detail.seller.city}` : ''}
                    </dd>
                  </div>
                  {lot.conditionGrade && (
                    <div className="particulars__row">
                      <dt className="particulars__key">Kondisyon</dt>
                      <dd className="particulars__val">{lot.conditionGrade}</dd>
                    </div>
                  )}
                  {lot.period && (
                    <div className="particulars__row">
                      <dt className="particulars__key">Dönem</dt>
                      <dd className="particulars__val">{lot.period}</dd>
                    </div>
                  )}
                  {lot.origin && (
                    <div className="particulars__row">
                      <dt className="particulars__key">Menşei</dt>
                      <dd className="particulars__val">{lot.origin}</dd>
                    </div>
                  )}
                  {lot.mode === 'auction' && (
                    <div className="particulars__row">
                      <dt className="particulars__key">Son saniye kuralı</dt>
                      <dd className="particulars__val">
                        {lot.antiSnipeSeconds > 0
                          ? `Son ${lot.antiSnipeSeconds} saniyede gelen her teklif süreyi uzatır (üst sınır kayıtlı).`
                          : 'Uzatma kapalı.'}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              <div className="rule-hair" style={{ paddingTop: 'var(--space-md)' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                  <MessageSquare size={20} aria-hidden="true" />
                  Yorumlar ve sorular ({detail?.comments?.length || 0})
                </h3>
                <form
                  className="bid-custom"
                  onSubmit={handleCommentSubmit}
                  style={{ marginTop: 'var(--space-sm)' }}
                >
                  <input
                    type="text"
                    className="input"
                    aria-label="Yorum veya soru yazın"
                    placeholder={
                      user ? 'Satıcıya soru veya yorum yazın…' : 'Yorum yazmak için giriş yapın…'
                    }
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    maxLength={400}
                  />
                  <button
                    type="submit"
                    className="btn btn--quiet"
                    disabled={busyAction === 'comment'}
                  >
                    Gönder
                  </button>
                </form>

                <div className="comment-list" style={{ marginTop: 'var(--space-md)' }}>
                  {(!detail?.comments || detail.comments.length === 0) && (
                    <p className="field__help">Henüz yorum yapılmadı.</p>
                  )}
                  {detail?.comments?.map((c) => (
                    <article key={c.id} className="comment-item">
                      <div className="comment-item__head">
                        <strong>
                          {c.authorName}
                          {c.authorRole === 'seller' ? ' (Satıcı)' : ''}
                        </strong>
                        <time className="field__help">{formatTimeOnly(c.createdAt)}</time>
                      </div>
                      <p>{c.text}</p>
                    </article>
                  ))}
                </div>
              </div>
            </div>

            <div className="room-bidding">
              <div className="price-box">
                <div className="price-box__row">
                  <div>
                    <div className="field__help">
                      {lot.mode === 'auction'
                        ? lot.bidCount > 0
                          ? `Güncel teklif (${lot.bidCount} teklif)`
                          : 'Açılış fiyatı'
                        : `Sabit fiyat (${lot.stock} adet stok)`}
                    </div>
                    <div className="price-box__figure num">{formatTRY(lot.currentPrice)}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div
                      className="field__help"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-3xs)' }}
                    >
                      <Clock size={14} aria-hidden="true" />
                      {lot.status === 'live' ? 'Kalan süre' : 'Durum'}
                    </div>
                    <div className="price-box__clock num">
                      {lot.status === 'live' ? formatRemaining(remainingMs) : statusLabel(lot.status)}
                    </div>
                  </div>
                </div>

                {lot.mode === 'auction' && lot.hasBidder && (
                  <p className="field__help" style={{ marginTop: 'var(--space-xs)' }}>
                    {isHighestBidder
                      ? 'En yüksek teklif şu anda size ait.'
                      : `Güncel lider: ${lot.highestBidderLabel || 'Kayıtlı üye'}`}
                  </p>
                )}
              </div>

              {actionFeedback && (
                <div
                  className={`inline-feedback ${
                    actionFeedback.tone === 'error'
                      ? 'inline-feedback--error'
                      : 'inline-feedback--success'
                  }`}
                  role={actionFeedback.tone === 'error' ? 'alert' : 'status'}
                >
                  {actionFeedback.text}
                </div>
              )}

              {lot.status === 'live' && !isExpired && lot.mode === 'auction' && (
                <div className="form-stack">
                  <div className="quick-bids">
                    {quickAmounts.map((amt, idx) => (
                      <button
                        key={amt}
                        type="button"
                        className={`btn ${idx === 0 ? 'btn--accent' : 'btn--frame'}`}
                        disabled={
                          busyAction === 'bid' ||
                          detail?.personal?.isSeller ||
                          isHighestBidder
                        }
                        onClick={() => handleBid(amt)}
                      >
                        <Gavel size={15} aria-hidden="true" />
                        {formatTRY(amt)}
                      </button>
                    ))}
                  </div>

                  <form
                    className="bid-custom"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const val = Number(customBid);
                      if (Number.isFinite(val)) handleBid(val);
                    }}
                  >
                    <input
                      type="number"
                      inputMode="numeric"
                      className="input"
                      aria-label="Özel teklif tutarı (TL)"
                      min={minBid}
                      step={1}
                      placeholder={`En az ${formatTRY(minBid)}`}
                      value={customBid}
                      onChange={(e) => setCustomBid(e.target.value)}
                      disabled={detail?.personal?.isSeller || isHighestBidder}
                    />
                    <button
                      type="submit"
                      className="btn"
                      disabled={
                        busyAction === 'bid' ||
                        !customBid ||
                        detail?.personal?.isSeller ||
                        isHighestBidder
                      }
                    >
                      Teklif ver
                    </button>
                  </form>

                  <p className="field__help">
                    {detail?.personal?.isSeller
                      ? 'Kendi ürününüze teklif veremezsiniz.'
                      : `Minimum artış adımı ${formatTRY(lot.increment || 100)}. Tüm teklifler sunucu transaction kaydı ile işlenir.`}
                  </p>
                </div>
              )}

              {lot.status === 'live' && !isExpired && lot.mode === 'fixed' && (
                <div className="form-stack">
                  <button
                    type="button"
                    className="btn btn--accent"
                    disabled={busyAction === 'buy' || detail?.personal?.isSeller || lot.stock < 1}
                    onClick={handleBuyNow}
                  >
                    <ShoppingBag size={18} aria-hidden="true" />
                    {busyAction === 'buy' ? 'İşleniyor…' : `Hemen satın al (${formatTRY(lot.startPrice)})`}
                  </button>
                  <p className="field__help">
                    Satın alma işlemi sunucuda siparişi awaiting_payment durumunda oluşturur.
                  </p>
                </div>
              )}

              {isExpired && (
                <div className="inline-feedback">
                  <p style={{ marginBottom: 'var(--space-sm)' }}>
                    Mezat süresi doldu. Kapanış kaydı otomatik görev beklenmeden şimdi kesinleştirilebilir.
                  </p>
                  <button
                    type="button"
                    className="btn btn--sm"
                    disabled={busyAction === 'close'}
                    onClick={handleCloseExpired}
                  >
                    Mezatı sonuçlandır
                  </button>
                </div>
              )}

              {lot.mode === 'auction' && (
                <div>
                  <h3>Teklif geçmişi</h3>
                  <div className="bid-tape" style={{ marginTop: 'var(--space-xs)' }}>
                    {(!lot.recentBids || lot.recentBids.length === 0) && (
                      <p className="field__help" style={{ paddingBlock: 'var(--space-sm)' }}>
                        Henüz teklif verilmedi. İlk teklif açılış fiyatından başlar.
                      </p>
                    )}
                    {lot.recentBids?.map((b) => (
                      <div key={`${b.version}-${b.createdAt}`} className="bid-tape__row">
                        <span>{b.bidderLabel}</span>
                        <strong>{formatTRY(b.amount)}</strong>
                        <time className="field__help">{formatTimeOnly(b.createdAt)}</time>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="rule-hair" style={{ paddingTop: 'var(--space-md)' }}>
                <h3 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                  <Bookmark size={18} aria-hidden="true" />
                  Kişisel özel notum
                </h3>
                <p className="field__help" style={{ marginTop: 'var(--space-2xs)' }}>
                  Bu not yalnız hesabınıza görünür ve sunucu veritabanında saklanır.
                </p>
                <form className="form-stack" onSubmit={handleSaveNote} style={{ marginTop: 'var(--space-xs)' }}>
                  <textarea
                    className="textarea"
                    aria-label="Bu lot için kişisel notunuz"
                    placeholder={
                      user ? 'Örn. üst limitim veya satıcıya sorulacak detay…' : 'Not kaydetmek için giriş yapın…'
                    }
                    value={noteText}
                    onChange={(e) => {
                      setNoteText(e.target.value);
                      setNoteDirty(true);
                      noteDirtyRef.current = true;
                      setNoteSaved(false);
                    }}
                    disabled={!user}
                    maxLength={1000}
                  />
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 'var(--space-sm)',
                    }}
                  >
                    <span className="field__help">
                      {noteSaved && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2xs)' }}>
                          <Check size={14} aria-hidden="true" />
                          Notunuz kaydedildi.
                        </span>
                      )}
                    </span>
                    <button
                      type="submit"
                      className="btn btn--quiet btn--sm"
                      disabled={!user || busyAction === 'note'}
                    >
                      Notu kaydet
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
