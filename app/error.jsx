'use client';

export default function GlobalError({ reset }) {
  return (
    <main id="main" className="section">
      <div className="container">
        <div className="empty-well">
          <div>
            <h1>Beklenmeyen bir hata oluştu</h1>
            <p style={{ marginTop: 'var(--space-sm)' }}>
              Sayfa işlenirken geçici bir sorun yaşandı. Bağlantınızı kontrol edip yeniden deneyebilirsiniz.
            </p>
            <div className="empty-well__actions">
              <button type="button" className="btn" onClick={() => reset()}>
                Sayfayı yenile
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
