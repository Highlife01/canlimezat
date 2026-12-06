'use client';

import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { apiRequest } from '../lib-client/api';

export default function AuthModal({ initialMode = 'login', onClose, onAuthenticated }) {
  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const dialogRef = useRef(null);
  const firstInputRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Focus first field ONLY when dialog mounts or user switches login/signup mode
  useEffect(() => {
    firstInputRef.current?.focus();
  }, [mode]);

  // Body scroll lock, focus restoration, Escape close, and Tab focus trap
  useEffect(() => {
    const previousFocus = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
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

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload =
        mode === 'signup'
          ? { name: name.trim(), email: email.trim(), password }
          : { email: email.trim(), password };
      const res = await apiRequest(endpoint, { method: 'POST', body: payload });
      onAuthenticated(res.user);
      onCloseRef.current();
    } catch (err) {
      setError(err?.message || 'İşlem tamamlanamadı.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="modal-backdrop modal-backdrop--top"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCloseRef.current();
      }}
    >
      <div className="modal-panel" ref={dialogRef}>
        <div className="modal-panel__head">
          <div>
            <h2 id="auth-modal-title">{mode === 'signup' ? 'Hesap oluştur' : 'Giriş yap'}</h2>
            <p className="field__help">
              Oturumunuz güvenli HttpOnly çerez ile sunucuda doğrulanır.
            </p>
          </div>
          <button
            type="button"
            className="btn btn--quiet btn--icon"
            onClick={() => onCloseRef.current()}
            aria-label="Pencereyi kapat"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className="seg" role="group" aria-label="Oturum biçimi" style={{ marginBottom: 'var(--space-lg)' }}>
          <button
            type="button"
            aria-pressed={mode === 'login'}
            className="seg__btn"
            onClick={() => {
              setMode('login');
              setError('');
            }}
          >
            Giriş yap
          </button>
          <button
            type="button"
            aria-pressed={mode === 'signup'}
            className="seg__btn"
            onClick={() => {
              setMode('signup');
              setError('');
            }}
          >
            Yeni üyelik
          </button>
        </div>

        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {mode === 'signup' && (
            <div className="field">
              <label className="field__label" htmlFor="auth-name">
                Ad soyad
              </label>
              <input
                ref={firstInputRef}
                id="auth-name"
                name="name"
                type="text"
                autoComplete="name"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
          )}

          <div className="field">
            <label className="field__label" htmlFor="auth-email">
              E-posta adresi
            </label>
            <input
              ref={mode === 'login' ? firstInputRef : undefined}
              id="auth-email"
              name="email"
              type="email"
              autoComplete="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label className="field__label" htmlFor="auth-password">
              Şifre
            </label>
            <input
              id="auth-password"
              name="password"
              type="password"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              className="input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
            <span className="field__help">En az 6 karakter.</span>
          </div>

          {error && (
            <div className="inline-feedback inline-feedback--error" role="alert">
              {error}
            </div>
          )}

          <button type="submit" className="btn" disabled={busy} aria-busy={busy}>
            {busy ? 'Doğrulanıyor…' : mode === 'signup' ? 'Hesabı oluştur' : 'Oturum aç'}
          </button>
        </form>
      </div>
    </div>
  );
}
