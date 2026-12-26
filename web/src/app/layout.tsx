import type { Metadata, Viewport } from 'next';
import { Noto_Sans_Devanagari, Open_Sans, Outfit } from 'next/font/google';
import type { ReactNode } from 'react';

import './globals.css';

const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit' });
const openSans = Open_Sans({ subsets: ['latin'], variable: '--font-open-sans' });
const devanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari'],
  variable: '--font-devanagari',
  preload: false,
});

export const metadata: Metadata = {
  title: 'Ishaara',
  description: 'Tap a reply and Ishaara says it aloud for you.',
};

export const viewport: Viewport = { themeColor: '#ffffff' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${outfit.variable} ${openSans.variable} ${devanagari.variable}`}>
      <body className="font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
