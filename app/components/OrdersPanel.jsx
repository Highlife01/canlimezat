'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Package } from 'lucide-react';
import { apiRequest } from '../lib-client/api';
import { formatDateTime, formatTRY, orderStatusLabel } from '../lib-client/format';

export default function OrdersPanel({ user, onRequireAuth }) {
  const [tab, setTab] = useState('buying');
  const [buying, setBuying] = useState([]);
  const [selling, setSelling] = useState([]);
  const [loading, setLoading] = useState(false);
  const [draftNotes, setDraftNotes] = useState({});
  const [savingId, setSavingId] = useState('');
  const [savedId, setSavedId] = useState('');
  const [error, setError] = useState('');
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadOrders = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest('/api/orders');
      if (!mountedRef.current) return;
      setBuying(res.buying || []);
      setSelling(res.selling || []);
    } catch (err) {
      if (mountedRef.current) {
        setError(err?.message || 'Siparişler yüklenemedi.');
      }
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function saveOrderNote(orderId, currentNote) {
    if (savingId) return;
    setError('');
    setSavedId('');
    setSavingId(orderId);
    try {
      const res = await apiRequest(`/api/orders/${orderId}`, {
        method: 'PATCH',
        body: { note: currentNote },
      });
      if (!mountedRef.current) return;
      setBuying((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setSelling((prev) => prev.map((o) => (o.id === orderId ? res.order : o)));
      setSavedId(orderId);
    } catch (err) {
      if (mountedRef.current) {
        setError(err?.message || 'Sipariş notu kaydedilemedi.');
      }
    } finally {
      if (mountedRef.current) setSavingId('');
    }
  }

  if (!user) {
    return (
      <section className="section section--tight">
        <div className="container">
          <div className="empty-well">
            <div>
              <h2>Siparişlerim</h2>
              <p style={{ marginTop: 'var(--space-sm)' }}>
                Kazandığınız açık artırmalar ve hemen al siparişleriniz hesabınıza bağlı olarak burada listelenir.
              </p>
              <div className="empty-well__actions">
                <button type="button" className="btn" onClick={() => onRequireAuth('login')}>
                  Giriş yap
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }

  const list = tab === 'buying' ? buying : selling;

  return (
    <section className="section section--tight">
      <div className="container">
        <div className="section__head rule-bar">
          <h2>Siparişler</h2>
          <p className="section__sub">
            Kesinleşen mezat ve sabit fiyat siparişleri ödeme doğrulaması eklenene kadar awaiting_payment durumunda tutulur.
          </p>
        </div>

        <div className="seg" role="group" aria-label="Sipariş görünümü" style={{ marginBottom: 'var(--space-lg)' }}>
          <button
            type="button"
            aria-pressed={tab === 'buying'}
            className="seg__btn"
            onClick={() => setTab('buying')}
          >
            Aldıklarım ({buying.length})
          </button>
          <button
            type="button"
            aria-pressed={tab === 'selling'}
            className="seg__btn"
            onClick={() => setTab('selling')}
          >
            Satışlarım ({selling.length})
          </button>
        </div>

        {error && (
          <div className="inline-feedback inline-feedback--error" role="alert" style={{ marginBottom: 'var(--space-md)' }}>
            {error}
          </div>
        )}

        {loading ? (
          <p role="status" aria-busy="true">
            Siparişler getiriliyor…
          </p>
        ) : list.length === 0 ? (
          <div className="empty-well">
            <div>
              <h3 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-xs)' }}>
                <Package size={20} aria-hidden="true" />
                Henüz kayıtlı sipariş yok
              </h3>
              <p style={{ marginTop: 'var(--space-xs)' }}>
                {tab === 'buying'
                  ? 'Kazandığınız açık artırmalar ve hemen al işlemleriniz burada görünür.'
                  : 'Satılan ürünlerinizin sipariş kayıtları burada listelenir.'}
              </p>
            </div>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="ledger">
              <thead>
                <tr>
                  <th>Sipariş</th>
                  <th>Karşı taraf</th>
                  <th>Durum</th>
                  <th className="num">Tutar</th>
                  <th>Sipariş notu</th>
                </tr>
              </thead>
              <tbody>
                {list.map((order) => {
                  const isBuyer = tab === 'buying';
                  const noteField = isBuyer ? order.buyerNote || '' : order.sellerNote || '';
                  const val = draftNotes[order.id] !== undefined ? draftNotes[order.id] : noteField;
                  const counterpartyNote = isBuyer ? order.sellerNote : order.buyerNote;
                  return (
                    <tr key={order.id}>
                      <td>
                        <strong>{order.title}</strong>
                        <div className="field__help">{formatDateTime(order.createdAt)}</div>
                      </td>
                      <td>
                        {isBuyer ? order.sellerName : order.buyerName}
                        {counterpartyNote && (
                          <div className="field__help">
                            {isBuyer ? 'Satıcı notu: ' : 'Alıcı notu: '}
                            {counterpartyNote}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="status-tag">{orderStatusLabel(order.status)}</span>
                      </td>
                      <td className="num">
                        <strong>{formatTRY(order.amount)}</strong>
                      </td>
                      <td>
                        <form
                          className="bid-custom"
                          style={{ minWidth: '16rem' }}
                          onSubmit={(e) => {
                            e.preventDefault();
                            saveOrderNote(order.id, val);
                          }}
                        >
                          <input
                            type="text"
                            className="input"
                            aria-label={`${order.title} sipariş notu`}
                            value={val}
                            onChange={(e) => {
                              setDraftNotes((prev) => ({ ...prev, [order.id]: e.target.value }));
                              if (savedId === order.id) setSavedId('');
                            }}
                            placeholder={
                              isBuyer ? 'Teslimat veya iletişim notu…' : 'Gönderim veya teslim notu…'
                            }
                            maxLength={600}
                          />
                          <button
                            type="submit"
                            className="btn btn--quiet btn--sm"
                            disabled={savingId === order.id}
                          >
                            {savedId === order.id ? (
                              <Check size={16} aria-hidden="true" />
                            ) : savingId === order.id ? (
                              '…'
                            ) : (
                              'Kaydet'
                            )}
                          </button>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
