'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Gavel,
  Grid2x2,
  Heart,
  LogOut,
  Menu,
  Radio,
  RefreshCw,
  ShoppingBag,
  Table2,
  X,
} from 'lucide-react';
import { CATEGORIES } from '@/lib/domain.mjs';
import { apiRequest } from '../lib-client/api';
import { subscribePublicLots } from '../lib-client/firestore';
import { formatTRY, statusLabel } from '../lib-client/format';
import AuthModal from './AuthModal';
import LotRoomModal from './LotRoomModal';
import StudioPanel from './StudioPanel';
import OrdersPanel from './OrdersPanel';
import AdminPanel from './AdminPanel';
import Countdown from './Countdown';

export default function MezatApp() {
  const [view, setView] = useState('vitrin');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [user, setUser] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [sellerApplication, setSellerApplication] = useState(null);
  const [config, setConfig] = useState({ livekitEnabled: false });

  const [lots, setLots] = useState([]);
  const [loadingLots, setLoadingLots] = useState(true);
  const [lotsError, setLotsError] = useState('');
  const [realtimeReady, setRealtimeReady] = useState(false);

  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modeFilter, setModeFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [displayMode, setDisplayMode] = useState('grid');

  const [authModalMode, setAuthModalMode] = useState(null);
  const [openLotId, setOpenLotId] = useState(null);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);

  // Register static-only PWA Service Worker
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiRequest('/api/auth/me');
      setUser(res.user || null);
      setFavorites(res.favorites || []);
      setSellerApplication(res.sellerApplication || null);
    } catch {
      setUser(null);
    }
  }, []);

  const refreshLotsFromApi = useCallback(async () => {
    try {
      const res = await apiRequest('/api/lots');
      setLots(res.lots || []);
      setLotsError('');
    } catch (err) {
      setLotsError(err?.message || 'Canlı vitrin verisi şu anda alınamadı.');
    } finally {
      setLoadingLots(false);
    }
  }, []);

  // Bootstrap config, session, initial lots, and live Firestore memory-cache subscription with clean unmount + error fallback
  useEffect(() => {
    let cancelled = false;
    let unsub = null;
    let pollId = null;

    const startPolling = () => {
      if (cancelled || pollId) return;
      pollId = window.setInterval(() => {
        if (!cancelled) refreshLotsFromApi();
      }, 15_000);
    };

    const stopPolling = () => {
      if (pollId) {
        window.clearInterval(pollId);
        pollId = null;
      }
    };

    async function boot() {
      refreshMe();
      refreshLotsFromApi();

      try {
        const cfg = await apiRequest('/api/config');
        if (cancelled) return;
        setConfig(cfg || { livekitEnabled: false });

        if (cfg?.apiKey && cfg?.appId && cfg?.projectId) {
          const maybeUnsub = subscribePublicLots(
            cfg,
            (liveItems) => {
              if (cancelled) return;
              stopPolling();
              setLots(liveItems);
              setLotsError('');
              setLoadingLots(false);
              setRealtimeReady(true);
            },
            () => {
              if (cancelled) return;
              setRealtimeReady(false);
              startPolling();
            },
          );

          if (cancelled) {
            if (maybeUnsub) maybeUnsub();
            return;
          }
          unsub = maybeUnsub;
        }
      } catch {
        // Ignore config errors and fall back to polling
      }

      if (!cancelled && !unsub) {
        startPolling();
      }
    }

    boot();

    return () => {
      cancelled = true;
      stopPolling();
      if (unsub) {
        unsub();
        unsub = null;
      }
    };
  }, [refreshMe, refreshLotsFromApi]);

  const closeAuthModal = useCallback(() => setAuthModalMode(null), []);
  const closeLotModal = useCallback(() => setOpenLotId(null), []);

  const handleFavoriteChange = useCallback((lotId, isFavorite) => {
    setFavorites((prev) =>
      isFavorite ? (prev.includes(lotId) ? prev : [...prev, lotId]) : prev.filter((x) => x !== lotId),
    );
  }, []);

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', body: {} });
    } catch {
      // Clear local UI state regardless
    }
    setUser(null);
    setFavorites([]);
    setSellerApplication(null);
    if (view === 'admin') setView('vitrin');
  }

  const liveLots = useMemo(() => lots.filter((l) => l.status === 'live'), [lots]);
  const spotlightLot = liveLots[0] || null;

  const filteredLots = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('tr-TR');
    return lots.filter((lot) => {
      if (statusFilter !== 'all' && lot.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && lot.category !== categoryFilter) return false;
      if (modeFilter !== 'all' && lot.mode !== modeFilter) return false;
      if (onlyFavorites && !favorites.includes(lot.id)) return false;
      if (q) {
        const hay = `${lot.title || ''} ${lot.description || ''} ${lot.sellerName || ''} ${lot.category || ''}`.toLocaleLowerCase('tr-TR');
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [lots, statusFilter, categoryFilter, modeFilter, onlyFavorites, favorites, searchQuery]);

  const activeLiveLot = useMemo(
    () => (openLotId ? lots.find((l) => l.id === openLotId) || null : null),
    [openLotId, lots],
  );

  function goView(nextView) {
    setView(nextView);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  return (
    <>
      <header className="masthead">
        <div className="container masthead__inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <button
              type="button"
              className="btn btn--quiet btn--icon masthead__menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Menüyü kapat' : 'Menüyü aç'}
            >
              {mobileMenuOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
            </button>

            <nav className="masthead__nav" aria-label="Ana gezinti">
              <button
                type="button"
                className="masthead__link"
                aria-current={view === 'vitrin' ? 'page' : undefined}
                onClick={() => goView('vitrin')}
              >
                Vitrin
              </button>
              <button
                type="button"
                className="masthead__link"
                aria-current={view === 'studio' ? 'page' : undefined}
                onClick={() => goView('studio')}
              >
                Stüdyo
              </button>
              <button
                type="button"
                className="masthead__link"
                aria-current={view === 'orders' ? 'page' : undefined}
                onClick={() => goView('orders')}
              >
                Siparişler
              </button>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  className="masthead__link"
                  aria-current={view === 'admin' ? 'page' : undefined}
                  onClick={() => goView('admin')}
                >
                  Yönetim
                </button>
              )}
            </nav>
          </div>

          <a
            href="#main"
            className="masthead__brand"
            aria-label="CanlıMezat ana sayfa"
            onClick={(e) => {
              e.preventDefault();
              goView('vitrin');
            }}
          >
            <span className="wordmark">CanlıMezat</span>
          </a>

          <div className="masthead__actions">
            {user ? (
              <>
                <span className="field__help masthead__user-name">{user.name}</span>
                <button
                  type="button"
                  className="btn btn--quiet btn--sm"
                  onClick={handleLogout}
                  aria-label="Oturumu kapat"
                >
                  <LogOut size={16} aria-hidden="true" />
                  Çıkış
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn btn--quiet btn--sm"
                onClick={() => setAuthModalMode('login')}
              >
                Giriş yap
              </button>
            )}
          </div>
        </div>

        {mobileMenuOpen && (
          <nav className="mobile-drawer" aria-label="Mobil gezinti">
            <div className="container mobile-drawer__list">
              <button
                type="button"
                className="masthead__link"
                aria-current={view === 'vitrin' ? 'page' : undefined}
                onClick={() => goView('vitrin')}
              >
                Vitrin
              </button>
              <button
                type="button"
                className="masthead__link"
                aria-current={view === 'studio' ? 'page' : undefined}
                onClick={() => goView('studio')}
              >
                Yayın stüdyosu
              </button>
              <button
                type="button"
                className="masthead__link"
                aria-current={view === 'orders' ? 'page' : undefined}
                onClick={() => goView('orders')}
              >
                Siparişlerim
              </button>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  className="masthead__link"
                  aria-current={view === 'admin' ? 'page' : undefined}
                  onClick={() => goView('admin')}
                >
                  Yönetici paneli
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      <main id="main">
        {view === 'vitrin' && (
          <>
            <section className="hero grained">
              <div className="container hero__grid">
                <div className="hero__copy">
                  <h1 className="hero__title">
                    Canlı mezat
                    <br />
                    açık artırma
                  </h1>
                  <p className="hero__lead">
                    Onaylı satıcılar, sunucu doğrulamalı teklif defteri ve son saniye uzatma kuralı.
                  </p>
                  <div className="hero__actions">
                    {spotlightLot ? (
                      <button
                        type="button"
                        className="btn"
                        onClick={() => setOpenLotId(spotlightLot.id)}
                      >
                        <Gavel size={18} aria-hidden="true" />
                        Canlı lota katıl
                      </button>
                    ) : (
                      <a className="btn" href="#katalog">
                        Vitrini incele
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn btn--frame"
                      onClick={() => (user ? goView('studio') : setAuthModalMode('signup'))}
                    >
                      {user ? 'Yayın stüdyosu' : 'Üye ol ve teklif ver'}
                    </button>
                  </div>
                </div>

                <div className="hero__stage">
                  {spotlightLot ? (
                    <div className="frame--photo">
                      <figure
                        className="hero__plate"
                        data-slot="hero"
                        data-alt={spotlightLot.title}
                        style={{ margin: 0 }}
                      >
                        <img
                          src={spotlightLot.image || '/images/plate-horology.jpg'}
                          alt={spotlightLot.title}
                          width={1280}
                          height={960}
                          referrerPolicy="no-referrer"
                          fetchPriority="high"
                        />
                      </figure>
                      <div className="hero__live-strip">
                        <div>
                          <div style={{ display: 'flex', gap: 'var(--space-xs)', marginBottom: 'var(--space-2xs)' }}>
                            <span className="status-tag status-tag--live">Canlı</span>
                            <span className="field__help">{spotlightLot.category}</span>
                          </div>
                          <strong>{spotlightLot.title}</strong>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div className="hero__live-price">
                            {formatTRY(spotlightLot.currentPrice)}
                          </div>
                          <div className="field__help">
                            <Countdown endsAt={spotlightLot.endsAt} prefix="Kalan " />
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="frame--photo">
                      <figure
                        className="hero__plate"
                        data-slot="hero"
                        data-alt="Açık arka kapağından mekanizması görünen antika Longines cep saati"
                        style={{ margin: 0 }}
                      >
                        <img
                          src="/images/plate-horology.jpg"
                          alt="Açık arka kapağından pirinç mekanizması görünen antika Longines cep saati"
                          width={1280}
                          height={1280}
                          fetchPriority="high"
                        />
                      </figure>
                      <div className="hero__caption">
                        <span>
                          {realtimeReady
                            ? 'Canlı veri akışı bağlı. Yeni mezat açıldığında burada belirir.'
                            : 'Gerçek kullanıcı verisi ile çalışır; sahte ilan veya demo satış içermez.'}
                        </span>
                        <span className="num">
                          {liveLots.length > 0 ? `${liveLots.length} aktif lot` : 'Kürsü hazır'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>

            <section id="katalog" className="section">
              <div className="container">
                <div className="section__head rule-bar">
                  <h2>Canlı vitrin</h2>
                  <p className="section__sub">
                    Açık artırma ve hemen al ürünleri anlık güncellenir.
                  </p>
                </div>

                <div className="toolbar" role="search" aria-label="Vitrin filtreleri">
                  <div className="field">
                    <label className="field__label" htmlFor="filter-q">
                      Arama
                    </label>
                    <input
                      id="filter-q"
                      type="search"
                      className="input"
                      placeholder="Başlık, kategori veya satıcı…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="filter-status">
                      Durum
                    </label>
                    <select
                      id="filter-status"
                      className="select"
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                    >
                      <option value="all">Tümü ({lots.length})</option>
                      <option value="live">Canlı ({liveLots.length})</option>
                      <option value="sold">Satılanlar</option>
                      <option value="completed">Tamamlananlar</option>
                      <option value="unsold">Satılmayanlar</option>
                    </select>
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="filter-cat">
                      Kategori
                    </label>
                    <select
                      id="filter-cat"
                      className="select"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                    >
                      <option value="all">Tüm kategoriler</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="field">
                    <label className="field__label" htmlFor="filter-mode">
                      Satış biçimi
                    </label>
                    <select
                      id="filter-mode"
                      className="select"
                      value={modeFilter}
                      onChange={(e) => setModeFilter(e.target.value)}
                    >
                      <option value="all">Açık artırma ve hemen al</option>
                      <option value="auction">Yalnız açık artırma</option>
                      <option value="fixed">Yalnız hemen al</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', gap: 'var(--space-xs)', alignItems: 'center' }}>
                    {user && (
                      <button
                        type="button"
                        className={`btn btn--quiet ${onlyFavorites ? 'btn--accent' : ''}`}
                        aria-pressed={onlyFavorites}
                        onClick={() => setOnlyFavorites((v) => !v)}
                        aria-label="Yalnız favorilerimi göster"
                      >
                        <Heart size={16} aria-hidden="true" />
                        Favori
                      </button>
                    )}
                    <div className="seg" role="group" aria-label="Görünüm biçimi">
                      <button
                        type="button"
                        className="seg__btn"
                        aria-pressed={displayMode === 'grid'}
                        onClick={() => setDisplayMode('grid')}
                        aria-label="Katalog kart görünümü"
                      >
                        <Grid2x2 size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="seg__btn"
                        aria-pressed={displayMode === 'table'}
                        onClick={() => setDisplayMode('table')}
                        aria-label="Müzayede cetveli görünümü"
                      >
                        <Table2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>

                {loadingLots ? (
                  <p role="status" aria-busy="true">
                    Canlı vitrin yükleniyor…
                  </p>
                ) : lotsError && lots.length === 0 ? (
                  <div className="empty-well" role="alert">
                    <div>
                      <h3>Canlı vitrin bağlantısı kurulamadı</h3>
                      <p style={{ marginTop: 'var(--space-xs)' }}>{lotsError}</p>
                      <div className="empty-well__actions">
                        <button
                          type="button"
                          className="btn"
                          onClick={() => {
                            setLoadingLots(true);
                            refreshLotsFromApi();
                          }}
                        >
                          <RefreshCw size={16} aria-hidden="true" />
                          Yeniden dene
                        </button>
                      </div>
                    </div>
                  </div>
                ) : filteredLots.length === 0 ? (
                  <div className="empty-well">
                    <div>
                      <h3>
                        {lots.length === 0
                          ? 'Şu anda yayında aktif mezat bulunmuyor'
                          : 'Seçilen filtrelere uygun ürün bulunamadı'}
                      </h3>
                      <p style={{ marginTop: 'var(--space-xs)' }}>
                        {lots.length === 0
                          ? 'Platformda sahte ilan veya demo satış tutulmaz. Onaylı satıcılar Yayın Stüdyosu üzerinden ilk canlı mezatı başlattığında tüm ziyaretçilere anlık olarak yansır.'
                          : 'Arama sözcüğünü veya kategori filtresini temizleyerek diğer kayıtları görüntüleyebilirsiniz.'}
                      </p>
                      <div className="empty-well__actions">
                        {lots.length === 0 ? (
                          <button
                            type="button"
                            className="btn"
                            onClick={() => (user ? goView('studio') : setAuthModalMode('signup'))}
                          >
                            {user ? 'Yayın stüdyosuna git' : 'Hesap oluştur'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn--quiet"
                            onClick={() => {
                              setStatusFilter('all');
                              setCategoryFilter('all');
                              setModeFilter('all');
                              setSearchQuery('');
                              setOnlyFavorites(false);
                            }}
                          >
                            Filtreleri temizle
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ) : displayMode === 'grid' ? (
                  <div className="lot-grid">
                    {filteredLots.map((lot) => {
                      const isLive = lot.status === 'live';
                      return (
                        <article key={lot.id} className="lot-item">
                          <div className="lot-item__media">
                            {lot.image ? (
                              <img
                                src={lot.image}
                                alt={lot.title}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="lot-item__placeholder">{lot.category}</div>
                            )}
                          </div>

                          <div className="lot-item__meta">
                            <span>{lot.category}</span>
                            <span
                              className={`status-tag ${
                                isLive ? 'status-tag--live' : lot.status === 'sold' ? 'status-tag--sold' : ''
                              }`}
                            >
                              {lot.videoActive && isLive && <Radio size={12} aria-hidden="true" />}
                              {statusLabel(lot.status)}
                            </span>
                          </div>

                          <h3 className="lot-item__title">{lot.title}</h3>
                          <p className="lot-item__desc">{lot.description}</p>

                          <div className="lot-item__figures">
                            <div>
                              <div className="field__help">
                                {lot.mode === 'auction' ? `${lot.bidCount} teklif` : `Stok ${lot.stock}`}
                              </div>
                              <div className={`lot-item__price ${isLive ? 'lot-item__price--live' : ''}`}>
                                {formatTRY(lot.currentPrice)}
                              </div>
                            </div>
                            <div className="lot-item__timer">
                              <div className="field__help">{isLive ? 'Kalan' : 'Satıcı'}</div>
                              <div>
                                {isLive ? <Countdown endsAt={lot.endsAt} /> : lot.sellerName}
                              </div>
                            </div>
                          </div>

                          <div className="lot-item__foot">
                            <span className="field__help">{lot.sellerName}</span>
                            <button
                              type="button"
                              className={`btn btn--sm ${isLive ? '' : 'btn--quiet'}`}
                              onClick={() => setOpenLotId(lot.id)}
                            >
                              {lot.mode === 'auction' ? (
                                <Gavel size={15} aria-hidden="true" />
                              ) : (
                                <ShoppingBag size={15} aria-hidden="true" />
                              )}
                              {isLive
                                ? lot.mode === 'auction'
                                  ? 'Teklif ver'
                                  : 'Hemen al'
                                : 'İncele'}
                            </button>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table className="ledger">
                      <thead>
                        <tr>
                          <th>Ürün</th>
                          <th>Kategori</th>
                          <th>Durum</th>
                          <th className="num">Tutar</th>
                          <th className="num">Teklif / Stok</th>
                          <th className="num">Kalan</th>
                          <th>İşlem</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredLots.map((lot) => (
                          <tr key={lot.id}>
                            <td>
                              <strong>{lot.title}</strong>
                              <div className="field__help">{lot.sellerName}</div>
                            </td>
                            <td>{lot.category}</td>
                            <td>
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
                            </td>
                            <td className="num">
                              <strong>{formatTRY(lot.currentPrice)}</strong>
                            </td>
                            <td className="num">
                              {lot.mode === 'auction' ? `${lot.bidCount} teklif` : `${lot.stock} adet`}
                            </td>
                            <td className="num">
                              {lot.status === 'live' ? <Countdown endsAt={lot.endsAt} /> : '-'}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="btn btn--quiet btn--sm"
                                onClick={() => setOpenLotId(lot.id)}
                              >
                                Aç
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>

            <section className="section section--band grained">
              <div className="container">
                <div className="section__head rule-bar">
                  <h2>Müzayede işleyişi</h2>
                  <p className="section__sub">
                    Açık artırma ve hemen al işlemlerinin tamamı sunucu transaction kurallarıyla yürütülür.
                  </p>
                </div>

                <div className="bill-cols">
                  <div className="bill-col">
                    <div className="bill-col__giant">Açık artırma</div>
                    <div className="bill-col__sub">Son saniye koruma kuralı</div>
                    <p>
                      İlk teklif açılış tutarından başlar. Satıcı kendi ürününe teklif veremez, en yüksek teklif sahibi kendi üstüne yazamaz ve son saniyelerde gelen teklif süreyi üst sınıra kadar uzatır.
                    </p>
                  </div>
                  <div className="bill-col">
                    <div className="bill-col__giant">Canlı yayın</div>
                    <div className="bill-col__sub">Fotoğraf ve video destekli</div>
                    <p>
                      Onaylı satıcılar yüksek çözünürlüklü ürün fotoğrafı veya LiveKit kamera akışı ile mezat yönetir. Süre sayacı video bağlantısından bağımsız olarak sunucuda işler.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            <section className="section">
              <div className="container">
                <div className="section__head rule-bar">
                  <h2>Kürsü kuralları</h2>
                  <p className="section__sub">Veri güvenliği ve sipariş işleyişi.</p>
                </div>

                <dl className="particulars">
                  <div className="particulars__row">
                    <dt className="particulars__key">Oturum güvenliği</dt>
                    <dd className="particulars__val">
                      HttpOnly oturum çerezi, SameSite koruması ve Origin doğrulaması; tarayıcı depolamasında özel veri tutulmaz.
                    </dd>
                  </div>
                  <div className="particulars__row">
                    <dt className="particulars__key">Teklif kesinliği</dt>
                    <dd className="particulars__val">
                      Her teklif benzersiz işlem anahtarı ile Firestore transaction içinde doğrulanır; çift kayıt oluşmaz.
                    </dd>
                  </div>
                  <div className="particulars__row">
                    <dt className="particulars__key">Sipariş durumu</dt>
                    <dd className="particulars__val">
                      Kapanan mezat ve hemen al siparişleri ödeme sağlayıcı entegrasyonuna kadar awaiting_payment kaydıyla oluşur.
                    </dd>
                  </div>
                  <div className="particulars__row">
                    <dt className="particulars__key">Satıcı onayı</dt>
                    <dd className="particulars__val">
                      Her üye satıcı başvurusunda bulunabilir; yayın yetkisi yönetici incelemesinin ardından tanımlanır.
                    </dd>
                  </div>
                </dl>
              </div>
            </section>
          </>
        )}

        {view === 'studio' && (
          <StudioPanel
            user={user}
            sellerApplication={sellerApplication}
            onRequireAuth={(m) => setAuthModalMode(m)}
            onRefreshMe={refreshMe}
            onOpenLot={(id) => setOpenLotId(id)}
            onLotMutated={() => refreshLotsFromApi()}
          />
        )}

        {view === 'orders' && (
          <OrdersPanel user={user} onRequireAuth={(m) => setAuthModalMode(m)} />
        )}

        {view === 'admin' && (
          <AdminPanel user={user} onLotMutated={() => refreshLotsFromApi()} />
        )}
      </main>

      <footer className="site-footer grained">
        <div className="container">
          <div className="site-footer__statement">
            Şeffaf teklif defteri, onaylı satıcılar, gerçek zamanlı mezat.
          </div>

          <div className="site-footer__bar">
            <div className="site-footer__links">
              <button type="button" className="masthead__link" onClick={() => goView('vitrin')}>
                Canlı vitrin
              </button>
              <button type="button" className="masthead__link" onClick={() => goView('studio')}>
                Yayın stüdyosu
              </button>
              <button type="button" className="masthead__link" onClick={() => goView('orders')}>
                Siparişler
              </button>
            </div>
            <span>CanlıMezat, İstanbul</span>
          </div>

          <p className="site-footer__credits" data-credits="true">
            Fotoğraflar:{' '}
            <a
              href="https://commons.wikimedia.org/wiki/File:Longines_4_Grand_Prix_pocket_watch_-_clockwork_visible_-_enhanced_resolution_DSF3402-PSMS.jpg"
              target="_blank"
              rel="noreferrer"
            >
              Franz van Duns
            </a>{' '}
            (CC BY-SA 4.0, Wikimedia Commons).
          </p>
        </div>
      </footer>

      {openLotId && (
        <LotRoomModal
          lotId={openLotId}
          liveLot={activeLiveLot}
          user={user}
          livekitEnabled={Boolean(config?.livekitEnabled)}
          escapeDisabled={Boolean(authModalMode)}
          onClose={closeLotModal}
          onRequireAuth={(m) => setAuthModalMode(m)}
          onLotMutated={() => refreshLotsFromApi()}
          onFavoriteChange={handleFavoriteChange}
          onOrderCreated={() => refreshLotsFromApi()}
        />
      )}

      {/* Mounted AFTER LotRoomModal with higher z-index so auth prompts always appear cleanly on top */}
      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          onClose={closeAuthModal}
          onAuthenticated={(u) => {
            setUser(u);
            refreshMe();
          }}
        />
      )}
    </>
  );
}
