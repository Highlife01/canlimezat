'use client';

export default function GlobalError({ reset }) {
  return (
    <main id="main" className="app-main">
      <div className="container">
        <div className="empty-card">
          <h1 className="empty-card__title">Beklenmeyen bir hata oluştu</h1>
          <p className="empty-card__desc">
            Sayfa işlenirken geçici bir sorun yaşandı. Bağlantınızı kontrol edip yeniden deneyebilirsiniz.
          </p>
          <div className="empty-card__actions">
            <button type="button" className="btn" onClick={() => reset()}>
              Sayfayı yenile
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
