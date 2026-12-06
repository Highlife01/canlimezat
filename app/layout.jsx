import './globals.css';

export const metadata = {
  title: 'CanlıMezat — Türkiye Canlı Açık Artırma ve Koleksiyon Müzayede Platformu',
  description:
    'Onaylı satıcılar, gerçek zamanlı açık artırma teklif defteri, son saniye uzatma kuralı ve şeffaf sipariş takibi ile canlı mezat platformu.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/icon-192.png',
    apple: '/icon-192.png',
  },
};

export const viewport = {
  themeColor: '#1a1714',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }) {
  return (
    <html lang="tr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@400;500;600&family=Bevan&family=Six+Caps&display=swap"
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
