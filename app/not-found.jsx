import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="app-main">
      <div className="container">
        <div className="empty-card">
          <h1 className="empty-card__title">Sayfa bulunamadı</h1>
          <p className="empty-card__desc">
            Aradığınız mezat sayfası taşınmış veya kaldırılmış olabilir.
          </p>
          <div className="empty-card__actions">
            <Link className="btn" href="/">
              Canlı vitrine dön
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
