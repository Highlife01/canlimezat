'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Flame,
  Gavel,
  Grid2x2,
  Heart,
  LogIn,
  LogOut,
  Package,
  Radio,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Table2,
  Video,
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

function initialsOf(name) {
  const clean = (name || 'Ü').trim();
  const parts = clean.split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toLocaleUpperCase('tr-TR');
  }
  return clean.slice(0, 2).toLocaleUpperCase('tr-TR');
}

export default function MezatApp() {
  const [view, setView] = useState('vitrin');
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
        // Fallback polling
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
      // Clear local UI state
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
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  const hasFilters =
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    modeFilter !== 'all' ||
    Boolean(searchQuery.trim()) ||
    onlyFavorites;

  return (
    <>
      <header className="topbar">
        <div className="container topbar__inner">
          <a
            href="#main"
            className="brand"
            aria-label="CanlıMezat ana sayfa"
            onClick={(e) => {
              e.preventDefault();
              goView('vitrin');
            }}
          >
            <span className="brand__mark" aria-hidden="true">
              <Gavel size={18} strokeWidth={2.4} />
            </span>
            <span className="brand__name">
              Canlı<span>Mezat</span>
            </span>
          </a>

          <div className="topbar__search" role="search">
            <Search size={16} className="topbar__search-icon" aria-hidden="true" />
            <input
              type="search"
              className="topbar__search-input"
              aria-label="Ürün, kategori veya satıcı ara"
              placeholder="Saat, antika, kategori veya satıcı ara…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (view !== 'vitrin') setView('vitrin');
              }}
            />
          </div>

          <div className="topbar__right">
            <nav className="desktop-nav" aria-label="Ana gezinti">
              <button
                type="button"
                className="desktop-nav__btn"
                aria-current={view === 'vitrin' ? 'page' : undefined}
                onClick={() => goView('vitrin')}
              >
                <Flame size={15} aria-hidden="true" />
                Vitrin
              </button>
              <button
                type="button"
                className="desktop-nav__btn"
                aria-current={view === 'studio' ? 'page' : undefined}
                onClick={() => goView('studio')}
              >
                <Video size={15} aria-hidden="true" />
                Stüdyo
              </button>
              <button
                type="button"
                className="desktop-nav__btn"
                aria-current={view === 'orders' ? 'page' : undefined}
                onClick={() => goView('orders')}
              >
                <Package size={15} aria-hidden="true" />
                Siparişler
              </button>
              {user?.role === 'admin' && (
                <button
                  type="button"
                  className="desktop-nav__btn"
                  aria-current={view === 'admin' ? 'page' : undefined}
                  onClick={() => goView('admin')}
                >
                  <ShieldCheck size={15} aria-hidden="true" />
                  Yönetim
                </button>
              )}
            </nav>

            {user ? (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div className="user-pill">
                  <span className="user-pill__avatar" aria-hidden="true">
                    {initialsOf(user.name)}
                  </span>
                  <span className="user-pill__name">{user.name}</span>
                </div>
                <button
                  type="button"
                  className="btn btn--ghost btn--icon"
                  onClick={handleLogout}
                  aria-label="Oturumu kapat"
                  title="Oturumu kapat"
                >
                  <LogOut size={17} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn--sm btn--pill"
                onClick={() => setAuthModalMode('login')}
              >
                <LogIn size={15} aria-hidden="true" />
                Giriş yap
              </button>
            )}
          </div>
        </div>
      </header>

      {view === 'vitrin' && (
        <div className="catbar" role="region" aria-label="Kategori ve canlı filtreler">
          <div className="container catbar__inner">
            <div className="catbar__scroll">
              <button
                type="button"
                className="chip"
                aria-pressed={categoryFilter === 'all' && statusFilter === 'all'}
                onClick={() => {
                  setCategoryFilter('all');
                  setStatusFilter('all');
                }}
              >
                Tümü
              </button>
              <button
                type="button"
                className="chip chip--live"
                aria-pressed={statusFilter === 'live'}
                onClick={() => setStatusFilter((s) => (s === 'live' ? 'all' : 'live'))}
              >
                <Radio size={14} aria-hidden="true" />
                Canlı ({liveLots.length})
              </button>
              {CATEGORIES.map((c) => (
                <button
                  key={c}
                  type="button"
                  className="chip"
                  aria-pressed={categoryFilter === c}
                  onClick={() => setCategoryFilter((prev) => (prev === c ? 'all' : c))}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="catbar__tools">
              {user && (
                <button
                  type="button"
                  className="chip"
                  aria-pressed={onlyFavorites}
                  onClick={() => setOnlyFavorites((v) => !v)}
                >
                  <Heart size={14} aria-hidden="true" />
                  Favoriler
                </button>
              )}
              <div className="seg" role="group" aria-label="Görünüm biçimi">
                <button
                  type="button"
                  className="seg__btn"
                  aria-pressed={displayMode === 'grid'}
                  onClick={() => setDisplayMode('grid')}
                  aria-label="Kart görünümü"
                >
                  <Grid2x2 size={15} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="seg__btn"
                  aria-pressed={displayMode === 'table'}
                  onClick={() => setDisplayMode('table')}
                  aria-label="Liste görünümü"
                >
                  <Table2 size={15} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <main id="main" className="app-main">
        {view === 'vitrin' && (
          <div className="container">
            <div className="feed-header">
              <div className="feed-header__left">
                <h1 className="feed-header__title">Canlı mezatlar</h1>
                <span className={`stream-badge ${realtimeReady ? 'stream-badge--online' : ''}`}>
                  <Radio size={13} aria-hidden="true" />
                  {realtimeReady ? 'Canlı akış bağlı' : 'Sunucu bağlı'}
                </span>
              </div>

              <div className="feed-filters">
                <select
                  aria-label="Durum filtresi"
                  className="select-compact"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                >
                  <option value="all">Tüm durumlar ({lots.length})</option>
                  <option value="live">Canlı ({liveLots.length})</option>
                  <option value="sold">Satılanlar</option>
                  <option value="completed">Tamamlananlar</option>
                  <option value="unsold">Satılmayanlar</option>
                </select>

                <select
                  aria-label="Satış biçimi filtresi"
                  className="select-compact"
                  value={modeFilter}
                  onChange={(e) => setModeFilter(e.target.value)}
                >
                  <option value="all">Tüm satışlar</option>
                  <option value="auction">Açık artırma</option>
                  <option value="fixed">Hemen al</option>
                </select>
              </div>
            </div>

            {/* Compact Live Spotlight Card — shown ONLY when a real live lot exists */}
            {spotlightLot && !hasFilters && (
              <section className="spotlight" aria-label="Öne çıkan canlı mezat">
                <div className="spotlight__media">
                  {spotlightLot.image ? (
                    <img
                      src={spotlightLot.image}
                      alt={spotlightLot.title}
                      referrerPolicy="no-referrer"
                      fetchPriority="high"
                    />
                  ) : (
                    <div className="lot-card__placeholder">
                      <Gavel size={28} aria-hidden="true" />
                      <span>{spotlightLot.category}</span>
                    </div>
                  )}
                  <div className="lot-card__badges">
                    <span className="badge badge--live">
                      <Radio size={12} aria-hidden="true" />
                      CANLI
                    </span>
                    <span className="timer-pill">
                      <Clock size={12} aria-hidden="true" />
                      <Countdown endsAt={spotlightLot.endsAt} />
                    </span>
                  </div>
                </div>

                <div className="spotlight__body">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <span className="badge badge--gold">{spotlightLot.category}</span>
                    <span className="badge">
                      {spotlightLot.mode === 'auction' ? 'Açık artırma' : 'Hemen al'}
                    </span>
                    {spotlightLot.videoActive && (
                      <span className="badge badge--live">Canlı video</span>
                    )}
                  </div>

                  <h2 className="spotlight__title">{spotlightLot.title}</h2>
                  <p className="spotlight__desc">{spotlightLot.description}</p>

                  <div className="spotlight__price-row">
                    <div>
                      <div className="lot-card__label">
                        {spotlightLot.mode === 'auction'
                          ? `${spotlightLot.bidCount} teklif`
                          : `Stok ${spotlightLot.stock} adet`}
                      </div>
                      <div className="spotlight__price num">
                        {formatTRY(spotlightLot.currentPrice)}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn"
                      onClick={() => setOpenLotId(spotlightLot.id)}
                    >
                      {spotlightLot.mode === 'auction' ? (
                        <Gavel size={17} aria-hidden="true" />
                      ) : (
                        <ShoppingBag size={17} aria-hidden="true" />
                      )}
                      {spotlightLot.mode === 'auction' ? 'Odaya gir ve teklif ver' : 'Hemen satın al'}
                    </button>
                  </div>
                </div>
              </section>
            )}

            {loadingLots ? (
              <div className="empty-card" role="status" aria-busy="true">
                <p>Canlı vitrin yükleniyor…</p>
              </div>
            ) : lotsError && lots.length === 0 ? (
              <div className="empty-card" role="alert">
                <div className="empty-card__icon" aria-hidden="true">
                  <RefreshCw size={24} />
                </div>
                <h2 className="empty-card__title">Vitrin bağlantısı kurulamadı</h2>
                <p className="empty-card__desc">{lotsError}</p>
                <div className="empty-card__actions">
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
            ) : filteredLots.length === 0 ? (
              <div className="empty-card">
                <div className="empty-card__icon" aria-hidden="true">
                  <Gavel size={26} />
                </div>
                <h2 className="empty-card__title">
                  {lots.length === 0
                    ? 'Şu anda yayında aktif mezat yok'
                    : 'Filtrelere uygun ürün bulunamadı'}
                </h2>
                <p className="empty-card__desc">
                  {lots.length === 0
                    ? 'CanlıMezat sahte ilan veya demo satış göstermez. Onaylı satıcılar Yayın Stüdyosu’ndan ilk mezatı başlattığında tüm izleyicilere anlık olarak düşer.'
                    : 'Arama sözcüğünü veya kategori filtresini temizleyerek tüm kayıtları görebilirsiniz.'}
                </p>
                <div className="empty-card__actions">
                  {lots.length === 0 ? (
                    <>
                      <button
                        type="button"
                        className="btn"
                        onClick={() => (user ? goView('studio') : setAuthModalMode('signup'))}
                      >
                        <Sparkles size={16} aria-hidden="true" />
                        {user ? 'Yayın stüdyosunu aç' : 'Ücretsiz hesap aç'}
                      </button>
                      {!user && (
                        <button
                          type="button"
                          className="btn btn--secondary"
                          onClick={() => setAuthModalMode('login')}
                        >
                          Giriş yap
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      className="btn btn--secondary"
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
            ) : displayMode === 'grid' ? (
              <div className="lot-grid">
                {filteredLots.map((lot) => {
                  const isLive = lot.status === 'live';
                  const isFav = favorites.includes(lot.id);
                  return (
                    <article key={lot.id} className="lot-card">
                      <div
                        className="lot-card__media"
                        onClick={() => setOpenLotId(lot.id)}
                      >
                        {lot.image ? (
                          <img
                            src={lot.image}
                            alt={lot.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        ) : (
                          <div className="lot-card__placeholder">
                            <Gavel size={24} aria-hidden="true" />
                            <span>{lot.category}</span>
                          </div>
                        )}
                        <div className="lot-card__badges">
                          <span
                            className={`badge ${
                              isLive
                                ? 'badge--live'
                                : lot.status === 'sold'
                                  ? 'badge--sold'
                                  : ''
                            }`}
                          >
                            {isLive && <Radio size={11} aria-hidden="true" />}
                            {statusLabel(lot.status)}
                          </span>
                          {isLive ? (
                            <span className="timer-pill">
                              <Clock size={11} aria-hidden="true" />
                              <Countdown endsAt={lot.endsAt} />
                            </span>
                          ) : (
                            <span className="badge">{lot.category}</span>
                          )}
                        </div>
                      </div>

                      <div className="lot-card__body">
                        <div className="lot-card__seller">
                          <span className="lot-card__seller-name">
                            <span className="seller-dot" aria-hidden="true">
                              {initialsOf(lot.sellerName)}
                            </span>
                            {lot.sellerName}
                          </span>
                          {isFav && (
                            <Heart
                              size={14}
                              aria-label="Favori"
                              style={{ color: 'var(--gold)', fill: 'var(--gold)' }}
                            />
                          )}
                        </div>

                        <h3 className="lot-card__title" onClick={() => setOpenLotId(lot.id)}>
                          {lot.title}
                        </h3>

                        <div className="lot-card__footer">
                          <div>
                            <div className="lot-card__label">
                              {lot.mode === 'auction'
                                ? `${lot.bidCount} teklif`
                                : `Stok ${lot.stock}`}
                            </div>
                            <div className="lot-card__price num">
                              {formatTRY(lot.currentPrice)}
                            </div>
                          </div>

                          <button
                            type="button"
                            className={`btn btn--sm ${isLive ? '' : 'btn--secondary'}`}
                            onClick={() => setOpenLotId(lot.id)}
                          >
                            {isLive
                              ? lot.mode === 'auction'
                                ? 'Teklif ver'
                                : 'Hemen al'
                              : 'İncele'}
                          </button>
                        </div>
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
                            className={`badge ${
                              lot.status === 'live'
                                ? 'badge--live'
                                : lot.status === 'sold'
                                  ? 'badge--sold'
                                  : ''
                            }`}
                          >
                            {statusLabel(lot.status)}
                          </span>
                        </td>
                        <td className="num">
                          <strong style={{ color: 'var(--gold)' }}>{formatTRY(lot.currentPrice)}</strong>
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
                            className="btn btn--secondary btn--sm"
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

            {/* Compact 3-pillar trust strip */}
            <section className="trust-strip" aria-label="Platform güvenceleri">
              <div className="trust-item">
                <span className="trust-item__icon" aria-hidden="true">
                  <Gavel size={18} />
                </span>
                <div>
                  <div className="trust-item__title">Sunucu doğrulamalı teklif</div>
                  <p className="trust-item__desc">
                    Her teklif transaction kilidi ve son saniye uzatma kuralıyla işlenir; çift kayıt oluşmaz.
                  </p>
                </div>
              </div>
              <div className="trust-item">
                <span className="trust-item__icon" aria-hidden="true">
                  <Video size={18} />
                </span>
                <div>
                  <div className="trust-item__title">Canlı video veya görsel yayın</div>
                  <p className="trust-item__desc">
                    Onaylı satıcılar fotoğraf veya LiveKit kamerası ile yayın açar; mezat saati sunucudan yönetilir.
                  </p>
                </div>
              </div>
              <div className="trust-item">
                <span className="trust-item__icon" aria-hidden="true">
                  <ShieldCheck size={18} />
                </span>
                <div>
                  <div className="trust-item__title">HttpOnly oturum & gizlilik</div>
                  <p className="trust-item__desc">
                    Tarayıcıda özel veri depolanmaz; siparişler ve kişisel notlar sunucuda korunur.
                  </p>
                </div>
              </div>
            </section>
          </div>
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

      <footer className="site-footer">
        <div className="container site-footer__inner">
          <span>CanlıMezat · Türkiye Canlı Açık Artırma Platformu</span>
          <div className="site-footer__links">
            <button type="button" className="site-footer__link" onClick={() => goView('vitrin')}>
              Vitrin
            </button>
            <button type="button" className="site-footer__link" onClick={() => goView('studio')}>
              Yayın stüdyosu
            </button>
            <button type="button" className="site-footer__link" onClick={() => goView('orders')}>
              Siparişler
            </button>
          </div>
        </div>
      </footer>

      {/* Mobile Native-Style Bottom Tab Bar */}
      <nav className="mobile-tabbar" aria-label="Mobil alt menü">
        <button
          type="button"
          className="mobile-tabbar__btn"
          aria-current={view === 'vitrin' ? 'page' : undefined}
          onClick={() => goView('vitrin')}
        >
          <Flame size={20} aria-hidden="true" />
          <span>Vitrin</span>
        </button>
        <button
          type="button"
          className="mobile-tabbar__btn"
          aria-current={view === 'studio' ? 'page' : undefined}
          onClick={() => goView('studio')}
        >
          <Video size={20} aria-hidden="true" />
          <span>Stüdyo</span>
        </button>
        <button
          type="button"
          className="mobile-tabbar__btn"
          aria-current={view === 'orders' ? 'page' : undefined}
          onClick={() => goView('orders')}
        >
          <Package size={20} aria-hidden="true" />
          <span>Siparişler</span>
        </button>
        {user?.role === 'admin' ? (
          <button
            type="button"
            className="mobile-tabbar__btn"
            aria-current={view === 'admin' ? 'page' : undefined}
            onClick={() => goView('admin')}
          >
            <ShieldCheck size={20} aria-hidden="true" />
            <span>Yönetim</span>
          </button>
        ) : (
          <button
            type="button"
            className="mobile-tabbar__btn"
            onClick={() => (user ? handleLogout() : setAuthModalMode('login'))}
          >
            {user ? <LogOut size={20} aria-hidden="true" /> : <LogIn size={20} aria-hidden="true" />}
            <span>{user ? 'Çıkış' : 'Giriş'}</span>
          </button>
        )}
      </nav>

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
