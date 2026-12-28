import type { Metadata, Viewport } from 'next';
import {
  Noto_Sans_Bengali,
  Noto_Sans_Gujarati,
  Noto_Sans_Gurmukhi,
  Noto_Sans_Kannada,
  Noto_Sans_Malayalam,
  Noto_Sans_Oriya,
  Noto_Sans_Tamil,
  Noto_Sans_Telugu,
  Poppins,
} from 'next/font/google';
import type { ReactNode } from 'react';

import './globals.css';

const poppins = Poppins({
  subsets: ['latin', 'devanagari'],
  weight: ['400', '500', '600'],
  variable: '--font-poppins',
});

// Not preloaded, so a phone only downloads the letters that are on the screen.
const bengali = Noto_Sans_Bengali({ preload: false, variable: '--font-bengali' });
const tamil = Noto_Sans_Tamil({ preload: false, variable: '--font-tamil' });
const telugu = Noto_Sans_Telugu({ preload: false, variable: '--font-telugu' });
const kannada = Noto_Sans_Kannada({ preload: false, variable: '--font-kannada' });
const malayalam = Noto_Sans_Malayalam({ preload: false, variable: '--font-malayalam' });
const gujarati = Noto_Sans_Gujarati({ preload: false, variable: '--font-gujarati' });
const gurmukhi = Noto_Sans_Gurmukhi({ preload: false, variable: '--font-gurmukhi' });
const odia = Noto_Sans_Oriya({ preload: false, variable: '--font-odia' });

const FONTS = [
  poppins,
  bengali,
  tamil,
  telugu,
  kannada,
  malayalam,
  gujarati,
  gurmukhi,
  odia,
];

export const metadata: Metadata = {
  title: 'ishaara',
  description: 'Read what your family says, tap a reply, and the phone says it for you.',
};

export const viewport: Viewport = {
  themeColor: '#0b0a0a',
  viewportFit: 'cover',
  // The keyboard makes the page shorter instead of covering the sentence.
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // The language and the `short` class change once the page has loaded.
    <html lang="en" className={FONTS.map((font) => font.variable).join(' ')} suppressHydrationWarning>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
