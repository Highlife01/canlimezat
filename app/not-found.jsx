import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="section">
      <div className="container">
        <div className="empty-well">
          <div>
            <h1>Sayfa bulunamadı</h1>
            <p style={{ marginTop: 'var(--space-sm)' }}>
              Aradığınız mezat sayfası taşınmış veya kaldırılmış olabilir.
            </p>
            <div className="empty-well__actions">
              <Link className="btn" href="/">
                Canlı vitrine dön
              </Link>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
