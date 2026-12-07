import './globals.css';

export const metadata = {
  title: 'CanlıMezat — Canlı Açık Artırma ve Sosyal Alışveriş',
  description:
    'Onaylı satıcılar, gerçek zamanlı açık artırma teklif defteri, canlı yayın desteği ve güvenli sipariş takibi ile mobil öncelikli canlı mezat platformu.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon-192.png',
    apple: '/icon-192.png',
  },
};

export const viewport = {
  themeColor: '#101118',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }) {
  return (
    <html lang="tr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Outfit:wght@500;600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <a className="skip" href="#main">
          İçeriğe geç
        </a>
        {children}
      </body>
    </html>
  );
}
