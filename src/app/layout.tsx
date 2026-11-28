import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { siteConfig } from '@/config/site';
import { themeBootScript } from '@/constants/theme';
import { AppProviders } from '@/providers/app-providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: `${siteConfig.name} — Employee workspace`, template: `%s · ${siteConfig.name}` },
  description: siteConfig.description,
  metadataBase: new URL(siteConfig.url),
};
export const viewport: Viewport = {
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f2f6fa' }, { media: '(prefers-color-scheme: dark)', color: '#0b1724' }],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" suppressHydrationWarning>
    {/* Applies the saved light/dark/system theme before first paint, so pages never flash the wrong theme. */}
    <head><script dangerouslySetInnerHTML={{ __html: themeBootScript }} /></head>
    <body><AppProviders>{children}</AppProviders></body>
  </html>;
}
