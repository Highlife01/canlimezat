'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus, Play, Plus, Radio, Trash2, Video } from 'lucide-react';
import { CATEGORIES } from '@/lib/domain.mjs';
import { apiRequest } from '../lib-client/api';
import { compressImageFile, formatTRY, statusLabel } from '../lib-client/format';
import Countdown from './Countdown';

export default function StudioPanel({
  user,
  sellerApplication,
  onRequireAuth,
  onRefreshMe,
  onOpenLot,
  onLotMutated,
}) {
  const [storeName, setStoreName] = useState(sellerApplication?.storeName || '');
  const [city, setCity] = useState(sellerApplication?.city || '');
  const [categoryFocus, setCategoryFocus] = useState(
    sellerApplication?.categoryFocus || CATEGORIES[0],
  );
  const [bio, setBio] = useState(sellerApplication?.bio || '');

  useEffect(() => {
    if (!sellerApplication) return;
    setStoreName((prev) => prev || sellerApplication.storeName || '');
    setCity((prev) => prev || sellerApplication.city || '');
    setCategoryFocus((prev) => sellerApplication.categoryFocus || prev);
    setBio((prev) => prev || sellerApplication.bio || '');
  }, [sellerApplication]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [mode, setMode] = useState('auction');
  const [startPrice, setStartPrice] = useState('5000');
  const [increment, setIncrement] = useState('500');
  const [duration, setDuration] = useState('600');
  const [stock, setStock] = useState('1');
  const [antiSnipeSeconds, setAntiSnipeSeconds] = useState('20');
  const [conditionGrade, setConditionGrade] = useState('');
  const [period, setPeriod] = useState('');
  const [origin, setOrigin] = useState('');
  const [image, setImage] = useState('');
  const [publishNow, setPublishNow] = useState(true);

  const [myLots, setMyLots] = useState([]);
  const [loadingLots, setLoadingLots] = useState(false);
  const [busy, setBusy] = useState(false);
  const [busyLotId, setBusyLotId] = useState('');
  const [confirmCancelId, setConfirmCancelId] = useState('');
  const [feedback, setFeedback] = useState(null);
  const fileInputRef = useRef(null);

  const isApprovedSeller = user && (user.role === 'seller' || user.role === 'admin');

  const loadMyLots = useCallback(async () => {
    if (!isApprovedSeller) return;
    setLoadingLots(true);
    try {
      const res = await apiRequest('/api/lots?mine=1');
      setMyLots(res.lots || []);
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Ürünleriniz yüklenemedi.' });
    } finally {
      setLoadingLots(false);
    }
  }, [isApprovedSeller]);

  useEffect(() => {
    loadMyLots();
  }, [loadMyLots]);

  async function handleSellerApply(e) {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest('/api/seller/apply', {
        method: 'POST',
        body: { storeName: storeName.trim(), city: city.trim(), categoryFocus, bio: bio.trim() },
      });
      setFeedback({
        tone: 'success',
        text: 'Satıcı başvurunuz kaydedildi. Yönetici onayından sonra Yayın Stüdyosu açılacaktır.',
      });
      if (onRefreshMe) onRefreshMe();
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Başvuru gönderilemedi.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleImagePick(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    try {
      const compressed = await compressImageFile(file);
      setImage(compressed);
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Görsel hazırlanamadı.' });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function handleCreateLot(e) {
    e.preventDefault();
    setFeedback(null);
    const parsedPrice = Number.parseInt(startPrice, 10);
    const parsedInc = Number.parseInt(increment, 10);
    const parsedStock = Number.parseInt(stock, 10);

    if (!Number.isSafeInteger(parsedPrice) || parsedPrice < 10) {
      setFeedback({ tone: 'error', text: 'Başlangıç tutarı en az 10 TL tam sayı olmalıdır.' });
      return;
    }

    setBusy(true);
    try {
      const payload = {
        title: title.trim(),
        description: description.trim(),
        category,
        mode,
        startPrice: parsedPrice,
        increment: mode === 'auction' ? (Number.isSafeInteger(parsedInc) ? parsedInc : 100) : 10,
        duration: Number.parseInt(duration, 10) || 600,
        stock: mode === 'fixed' ? (Number.isSafeInteger(parsedStock) ? parsedStock : 1) : 1,
        antiSnipeSeconds: mode === 'auction' ? Number.parseInt(antiSnipeSeconds, 10) || 0 : 0,
        conditionGrade: conditionGrade.trim(),
        period: period.trim(),
        origin: origin.trim(),
        image: image.trim(),
        publishNow,
      };
      const res = await apiRequest('/api/lots', { method: 'POST', body: payload });
      setTitle('');
      setDescription('');
      setConditionGrade('');
      setPeriod('');
      setOrigin('');
      setImage('');
      if (fileInputRef.current) fileInputRef.current.value = '';
      setFeedback({
        tone: 'success',
        text: publishNow
          ? 'Ürününüz canlı mezat vitrininde yayına alındı.'
          : 'Ürün taslağı kaydedildi. Dilediğiniz anda yayına alabilirsiniz.',
      });
      if (onLotMutated && res.lot) onLotMutated(res.lot);
      loadMyLots();
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Ürün oluşturulamadı.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleLotAction(lotId, action) {
    if (busyLotId) return;
    setFeedback(null);
    setBusyLotId(lotId);
    try {
      const res = await apiRequest(`/api/lots/${lotId}`, {
        method: 'PATCH',
        body: { action },
      });
      setConfirmCancelId('');
      if (onLotMutated && res.lot) onLotMutated(res.lot);
      loadMyLots();
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'İşlem tamamlanamadı.' });
    } finally {
      setBusyLotId('');
    }
  }

  if (!user) {
    return (
      <div className="container">
        <div className="empty-card">
          <div className="empty-card__icon" aria-hidden="true">
            <Video size={26} />
          </div>
          <h1 className="empty-card__title">Yayın stüdyosu</h1>
          <p className="empty-card__desc">
            Ürün listelemek, canlı mezat başlatmak veya satıcı başvurusu yapmak için hesabınızla giriş yapın.
          </p>
          <div className="empty-card__actions">
            <button type="button" className="btn" onClick={() => onRequireAuth('login')}>
              Giriş yap
            </button>
            <button type="button" className="btn btn--secondary" onClick={() => onRequireAuth('signup')}>
              Yeni hesap oluştur
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!isApprovedSeller) {
    return (
      <div className="container">
        <div className="panel-head">
          <div>
            <h1 className="panel-head__title">Satıcı başvurusu</h1>
            <p className="panel-head__sub">
              Onaylı satıcılar açık artırma veya hemen al ürünleri oluşturur ve canlı yayın açar.
            </p>
          </div>
        </div>

        {user.sellerStatus === 'pending' && (
          <div className="inline-feedback" style={{ marginBottom: 16 }}>
            Başvurunuz incelemede. Yönetici onayından sonra bu ekranda ürün oluşturma ve yayın araçları açılır.
          </div>
        )}

        {user.sellerStatus === 'rejected' && (
          <div className="inline-feedback inline-feedback--error" style={{ marginBottom: 16 }}>
            Önceki başvurunuz onaylanmadı. Bilgilerinizi güncelleyerek yeniden başvurabilirsiniz.
          </div>
        )}

        {feedback && (
          <div
            className={`inline-feedback ${
              feedback.tone === 'error' ? 'inline-feedback--error' : 'inline-feedback--success'
            }`}
            role={feedback.tone === 'error' ? 'alert' : 'status'}
            style={{ marginBottom: 16 }}
          >
            {feedback.text}
          </div>
        )}

        <div className="studio-grid">
          <div className="surface-card">
            <h2 style={{ fontSize: '1.15rem', marginBottom: 14 }}>Başvuru koşulları</h2>
            <dl className="meta-list">
              <div className="meta-list__row">
                <dt>Doğrulama</dt>
                <dd>Yönetici onayı ile yetkilendirme</dd>
              </div>
              <div className="meta-list__row">
                <dt>Yayın</dt>
                <dd>Fotoğraf veya LiveKit canlı video</dd>
              </div>
              <div className="meta-list__row">
                <dt>Siparişler</dt>
                <dd>Transaction doğrulamalı kapanış</dd>
              </div>
            </dl>
          </div>

          <form className="form-stack surface-card" onSubmit={handleSellerApply}>
            <div className="form-row-2">
              <div className="field">
                <label className="field__label" htmlFor="apply-store">
                  Mağaza veya koleksiyon adı
                </label>
                <input
                  id="apply-store"
                  className="input"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field__label" htmlFor="apply-city">
                  Şehir
                </label>
                <input
                  id="apply-city"
                  className="input"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="apply-cat">
                Ana kategori
              </label>
              <select
                id="apply-cat"
                className="select"
                value={categoryFocus}
                onChange={(e) => setCategoryFocus(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="apply-bio">
                Kısa tanıtım ve sunacağınız ürünler
              </label>
              <textarea
                id="apply-bio"
                className="textarea"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                required
                minLength={12}
              />
            </div>

            <button type="submit" className="btn" disabled={busy || user.sellerStatus === 'pending'}>
              {busy ? 'Gönderiliyor…' : 'Satıcı başvurusunu gönder'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const isUploadedData = image.startsWith('data:image/');

  return (
    <div className="container">
      <div className="panel-head">
        <div>
          <h1 className="panel-head__title">Yayın stüdyosu</h1>
          <p className="panel-head__sub">
            Yeni açık artırma veya hemen al lotu oluşturun, taslakları başlatın ve süresi dolanları kapatın.
          </p>
        </div>
      </div>

      {feedback && (
        <div
          className={`inline-feedback ${
            feedback.tone === 'error' ? 'inline-feedback--error' : 'inline-feedback--success'
          }`}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          style={{ marginBottom: 18 }}
        >
          {feedback.text}
        </div>
      )}

      <div className="studio-grid">
        <form className="form-stack surface-card" onSubmit={handleCreateLot}>
          <h2 style={{ fontSize: '1.2rem' }}>Yeni ürün ekle</h2>

          <div className="field">
            <label className="field__label" htmlFor="lot-title">
              Ürün başlığı
            </label>
            <input
              id="lot-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Örn. 1950'ler kurmalı mekanik cep saati"
              required
              minLength={3}
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label className="field__label" htmlFor="lot-cat">
                Kategori
              </label>
              <select
                id="lot-cat"
                className="select"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="lot-mode">
                Satış tipi
              </label>
              <select
                id="lot-mode"
                className="select"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="auction">Canlı açık artırma</option>
                <option value="fixed">Sabit fiyat (Hemen al)</option>
              </select>
            </div>
          </div>

          <div className="form-row-3">
            <div className="field">
              <label className="field__label" htmlFor="lot-price">
                {mode === 'auction' ? 'Açılış (₺)' : 'Satış fiyatı (₺)'}
              </label>
              <input
                id="lot-price"
                type="number"
                inputMode="numeric"
                className="input"
                min={10}
                step={1}
                value={startPrice}
                onChange={(e) => setStartPrice(e.target.value)}
                required
              />
            </div>
            {mode === 'auction' ? (
              <div className="field">
                <label className="field__label" htmlFor="lot-inc">
                  Artış adımı (₺)
                </label>
                <input
                  id="lot-inc"
                  type="number"
                  inputMode="numeric"
                  className="input"
                  min={10}
                  step={1}
                  value={increment}
                  onChange={(e) => setIncrement(e.target.value)}
                  required
                />
              </div>
            ) : (
              <div className="field">
                <label className="field__label" htmlFor="lot-stock">
                  Stok adedi
                </label>
                <input
                  id="lot-stock"
                  type="number"
                  inputMode="numeric"
                  className="input"
                  min={1}
                  max={500}
                  step={1}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  required
                />
              </div>
            )}
            <div className="field">
              <label className="field__label" htmlFor="lot-dur">
                Süre
              </label>
              <select
                id="lot-dur"
                className="select"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              >
                <option value="180">3 dakika</option>
                <option value="300">5 dakika</option>
                <option value="600">10 dakika</option>
                <option value="1800">30 dakika</option>
                <option value="3600">1 saat</option>
                <option value="86400">24 saat</option>
              </select>
            </div>
          </div>

          {mode === 'auction' && (
            <div className="field">
              <label className="field__label" htmlFor="lot-snipe">
                Son saniye uzatma kuralı
              </label>
              <select
                id="lot-snipe"
                className="select"
                value={antiSnipeSeconds}
                onChange={(e) => setAntiSnipeSeconds(e.target.value)}
              >
                <option value="0">Kapalı</option>
                <option value="15">Son 15 saniyede +15 sn</option>
                <option value="20">Son 20 saniyede +20 sn</option>
                <option value="30">Son 30 saniyede +30 sn</option>
              </select>
            </div>
          )}

          <div className="form-row-3">
            <div className="field">
              <label className="field__label" htmlFor="lot-cond">
                Kondisyon
              </label>
              <input
                id="lot-cond"
                className="input"
                value={conditionGrade}
                onChange={(e) => setConditionGrade(e.target.value)}
                placeholder="Çalışır durumda"
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="lot-period">
                Dönem
              </label>
              <input
                id="lot-period"
                className="input"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="1960'lar"
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="lot-origin">
                Menşei
              </label>
              <input
                id="lot-origin"
                className="input"
                value={origin}
                onChange={(e) => setOrigin(e.target.value)}
                placeholder="İsviçre"
              />
            </div>
          </div>

          <div className="field">
            <label className="field__label" htmlFor="lot-desc">
              Açıklama ve ekspertiz notu
            </label>
            <textarea
              id="lot-desc"
              className="textarea"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              required
              minLength={10}
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="lot-img">
              Ürün görseli (HTTPS bağlantı veya cihazdan fotoğraf)
            </label>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <input
                id="lot-img"
                className="input"
                style={{ flex: 1 }}
                value={isUploadedData ? 'Cihazdan fotoğraf eklendi' : image}
                readOnly={isUploadedData}
                onChange={(e) => setImage(e.target.value)}
                placeholder="https://…"
              />
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="visually-hidden"
                tabIndex={-1}
                onChange={handleImagePick}
              />
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus size={17} aria-hidden="true" />
                Fotoğraf seç
              </button>
            </div>
            {image && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 8 }}>
                <img
                  src={image}
                  alt="Yüklenen önizleme"
                  referrerPolicy="no-referrer"
                  style={{ width: 88, height: 66, objectFit: 'cover', borderRadius: 10, border: '1px solid var(--border-strong)' }}
                />
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => {
                    setImage('');
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                >
                  Görseli kaldır
                </button>
              </div>
            )}
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: 'var(--ink-2)' }}>
            <input
              type="checkbox"
              checked={publishNow}
              onChange={(e) => setPublishNow(e.target.checked)}
            />
            <span>Kaydederken hemen canlı yayına al</span>
          </label>

          <button type="submit" className="btn" disabled={busy} aria-busy={busy}>
            <Plus size={17} aria-hidden="true" />
            {busy ? 'Kaydediliyor…' : publishNow ? 'Ürünü canlı başlat' : 'Taslak olarak kaydet'}
          </button>
        </form>

        <div>
          <h2 style={{ fontSize: '1.2rem', marginBottom: 14 }}>Ürünleriniz ({myLots.length})</h2>
          {loadingLots ? (
            <p className="field__help">Yükleniyor…</p>
          ) : myLots.length === 0 ? (
            <div className="empty-card" style={{ padding: '36px 20px' }}>
              <p className="field__help">
                Henüz oluşturduğunuz bir lot bulunmuyor. Soldaki formdan ilk ürününüzü ekleyebilirsiniz.
              </p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="ledger">
                <thead>
                  <tr>
                    <th>Ürün</th>
                    <th>Durum</th>
                    <th className="num">Tutar</th>
                    <th className="num">Süre</th>
                    <th>İşlem</th>
                  </tr>
                </thead>
                <tbody>
                  {myLots.map((lot) => {
                    const isLive = lot.status === 'live';
                    const canCancel =
                      lot.status === 'draft' ||
                      (isLive && (lot.bidCount || 0) === 0 && (lot.soldCount || 0) === 0);
                    const rowBusy = busyLotId === lot.id;
                    return (
                      <tr key={lot.id}>
                        <td>
                          <strong>{lot.title}</strong>
                          <div className="field__help">
                            {lot.category}{' '}
                            {lot.mode === 'auction' ? `(${lot.bidCount} teklif)` : `(Stok: ${lot.stock})`}
                          </div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              isLive ? 'badge--live' : lot.status === 'sold' ? 'badge--sold' : ''
                            }`}
                          >
                            {statusLabel(lot.status)}
                          </span>
                        </td>
                        <td className="num" style={{ color: 'var(--gold)', fontWeight: 700 }}>
                          {formatTRY(lot.currentPrice)}
                        </td>
                        <td className="num">
                          {isLive ? <Countdown endsAt={lot.endsAt} /> : '-'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {lot.status === 'draft' && (
                              <button
                                type="button"
                                className="btn btn--sm"
                                disabled={rowBusy}
                                onClick={() => handleLotAction(lot.id, 'publish')}
                              >
                                <Play size={14} aria-hidden="true" />
                                Başlat
                              </button>
                            )}
                            {isLive && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn--secondary btn--sm"
                                  onClick={() => onOpenLot(lot.id)}
                                >
                                  <Radio size={14} aria-hidden="true" />
                                  Oda
                                </button>
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  disabled={rowBusy}
                                  onClick={() => handleLotAction(lot.id, 'close')}
                                >
                                  Kapat
                                </button>
                              </>
                            )}
                            {canCancel &&
                              (confirmCancelId === lot.id ? (
                                <button
                                  type="button"
                                  className="btn btn--danger btn--sm"
                                  disabled={rowBusy}
                                  onClick={() => handleLotAction(lot.id, 'cancel')}
                                >
                                  Onayla
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn--ghost btn--sm"
                                  disabled={rowBusy}
                                  onClick={() => setConfirmCancelId(lot.id)}
                                  aria-label={`${lot.title} lotunu iptal et`}
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                </button>
                              ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
