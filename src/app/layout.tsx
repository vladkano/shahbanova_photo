import type { Metadata } from 'next';
import { Bodoni_Moda, Cormorant_Garamond, Manrope } from 'next/font/google';
import './globals.css';

const bodoni = Bodoni_Moda({ subsets: ['latin'], weight: ['400', '500'], variable: '--font-bodoni' });
const cormorant = Cormorant_Garamond({ subsets: ['cyrillic', 'latin'], weight: ['300', '400', '500'], style: ['normal', 'italic'], variable: '--font-cormorant' });
const manrope = Manrope({ subsets: ['cyrillic', 'latin'], weight: ['300', '400', '500', '600'], variable: '--font-manrope' });

export const metadata: Metadata = {
  metadataBase: new URL('https://shahbanova.ru'),
  title: 'SHAHBANOVA — Семейный и детский фотограф Екатерина Шахбанова',
  description: 'FAMILY PHOTO JOURNAL. Авторская семейная и детская фотография Екатерины Шахбановой.',
  alternates: { canonical: 'https://shahbanova.ru' },
  openGraph: {
    type: 'website',
    url: 'https://shahbanova.ru',
    title: 'SHAHBANOVA — Family Photo Journal',
    description: 'Всё самое важное происходит между кадрами.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" className={`${bodoni.variable} ${cormorant.variable} ${manrope.variable}`}>
      <body className="bg-[#F4EFE7] text-[#302722] font-sans antialiased">{children}</body>
    </html>
  );
}
