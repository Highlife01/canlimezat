'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib-client/api';
import {
  applicationStatusLabel,
  formatDateTime,
  formatTRY,
  orderStatusLabel,
  statusLabel,
} from '../lib-client/format';

export default function AdminPanel({ user, onLotMutated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/overview');
      setData(res);
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Yönetim verileri yüklenemedi.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadOverview();
    }
  }, [user, loadOverview]);

  async function reviewSeller(uid, decision) {
    setFeedback(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/sellers', {
        method: 'POST',
        body: { uid, decision },
      });
      setFeedback({
        tone: 'success',
        text: decision === 'approve' ? 'Satıcı başvurusu onaylandı.' : 'Satıcı başvurusu reddedildi.',
      });
      loadOverview();
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'İşlem başarısız.' });
    } finally {
      setBusy(false);
    }
  }

  async function runMaintenance() {
    setFeedback(null);
    setBusy(true);
    try {
      const res = await apiRequest('/api/maintenance', { method: 'POST', body: {} });
      setFeedback({
        tone: 'success',
        text: `Bakım taraması tamamlandı. İncelenen: ${res.swept}, sonuçlandırılan: ${res.settled}.`,
      });
      if (onLotMutated) onLotMutated();
      loadOverview();
    } catch (err) {
      setFeedback({ tone: 'error', text: err?.message || 'Bakım çalıştırılamadı.' });
    } finally {
      setBusy(false);
    }
  }

  if (user?.role !== 'admin') {
    return (
      <div className="container">
        <div className="inline-feedback inline-feedback--error" role="alert">
          Bu alan yalnız CanlıMezat yöneticilerine açıktır.
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="panel-head">
        <div>
          <h1 className="panel-head__title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShieldCheck size={26} aria-hidden="true" style={{ color: 'var(--gold)' }} />
            Yönetici paneli
          </h1>
          <p className="panel-head__sub">
            Satıcı başvurularını onaylayın, süresi dolan mezatları kapatın ve kayıtlı veritabanı özetini izleyin.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn--secondary btn--sm" onClick={loadOverview} disabled={busy}>
            <RefreshCw size={15} aria-hidden="true" />
            Yenile
          </button>
          <button type="button" className="btn btn--sm" onClick={runMaintenance} disabled={busy}>
            Süresi dolanları kapat
          </button>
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

      {loading && !data ? (
        <div className="empty-card" role="status" aria-busy="true">
          <p>Yönetim verileri getiriliyor…</p>
        </div>
      ) : (
        <div className="form-stack" style={{ gap: 28 }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>
              Satıcı başvuruları ({data?.applications?.length || 0})
            </h2>
            {!data?.applications?.length ? (
              <p className="field__help">Bekleyen veya incelenmiş satıcı başvurusu bulunmuyor.</p>
            ) : (
              <div className="table-wrap">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th>Mağaza / Başvuran</th>
                      <th>Şehir ve kategori</th>
                      <th>Tanıtım</th>
                      <th>Durum</th>
                      <th>Karar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.applications.map((app) => (
                      <tr key={app.uid}>
                        <td>
                          <strong>{app.storeName}</strong>
                          <div className="field__help">
                            {app.applicantName} ({app.applicantEmail})
                          </div>
                        </td>
                        <td>
                          {app.city}
                          <div className="field__help">{app.categoryFocus}</div>
                        </td>
                        <td style={{ maxWidth: '24rem' }}>{app.bio}</td>
                        <td>
                          <span className="badge badge--gold">{applicationStatusLabel(app.status)}</span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="btn btn--sm"
                              disabled={busy || app.status !== 'pending'}
                              onClick={() => reviewSeller(app.uid, 'approve')}
                            >
                              <Check size={14} aria-hidden="true" />
                              Onayla
                            </button>
                            <button
                              type="button"
                              className="btn btn--danger btn--sm"
                              disabled={busy || app.status === 'rejected'}
                              onClick={() => reviewSeller(app.uid, 'reject')}
                            >
                              <X size={14} aria-hidden="true" />
                              Reddet
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>
              Son lotlar ({data?.lots?.length || 0})
            </h2>
            {!data?.lots?.length ? (
              <p className="field__help">Henüz oluşturulmuş bir lot bulunmuyor.</p>
            ) : (
              <div className="table-wrap">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th>Başlık</th>
                      <th>Satıcı</th>
                      <th>Durum</th>
                      <th className="num">Fiyat</th>
                      <th className="num">Teklif</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.lots.map((lot) => (
                      <tr key={lot.id}>
                        <td>
                          <strong>{lot.title}</strong>
                          <div className="field__help">{lot.category}</div>
                        </td>
                        <td>{lot.sellerName}</td>
                        <td>
                          <span className="badge">{statusLabel(lot.status)}</span>
                        </td>
                        <td className="num" style={{ color: 'var(--gold)', fontWeight: 700 }}>
                          {formatTRY(lot.currentPrice)}
                        </td>
                        <td className="num">{lot.bidCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div>
            <h2 style={{ fontSize: '1.15rem', marginBottom: 12 }}>
              Son siparişler ({data?.orders?.length || 0})
            </h2>
            {!data?.orders?.length ? (
              <p className="field__help">Henüz kayıtlı sipariş bulunmuyor.</p>
            ) : (
              <div className="table-wrap">
                <table className="ledger">
                  <thead>
                    <tr>
                      <th>Ürün</th>
                      <th>Alıcı / Satıcı</th>
                      <th>Durum</th>
                      <th className="num">Tutar</th>
                      <th>Tarih</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.orders.map((order) => (
                      <tr key={order.id}>
                        <td>{order.title}</td>
                        <td>
                          {order.buyerName} / {order.sellerName}
                        </td>
                        <td>
                          <span className="badge badge--gold">{orderStatusLabel(order.status)}</span>
                        </td>
                        <td className="num" style={{ color: 'var(--gold)', fontWeight: 700 }}>
                          {formatTRY(order.amount)}
                        </td>
                        <td>{formatDateTime(order.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
