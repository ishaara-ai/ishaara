import type { Metadata, Viewport } from 'next';
import { Poppins } from 'next/font/google';
import type { ReactNode } from 'react';

import './globals.css';

const poppins = Poppins({
  subsets: ['latin', 'devanagari'],
  weight: ['400', '500', '600'],
  variable: '--font-poppins',
});

export const metadata: Metadata = {
  title: 'ishaara',
  description: 'Read what your family says, tap a reply, and the phone says it for you.',
};

export const viewport: Viewport = {
  themeColor: '#14213d',
  viewportFit: 'cover',
  // The keyboard makes the page shorter instead of covering the sheet.
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={poppins.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
