import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'K Gaming × Cafe — Menu',
  description: 'Pesan makanan dan minuman K Gaming × Cafe langsung dari meja',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'K Gaming Admin',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased selection:bg-[#1EA89C]/20 selection:text-[#1EA89C]">
        {children}
      </body>
    </html>
  );
}
