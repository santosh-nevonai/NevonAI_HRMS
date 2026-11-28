import type { ReactNode } from 'react';
import Link from 'next/link';
import { Logo } from '@/components/shared/logo';
import { siteConfig } from '@/config/site';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return <div className="site">
    <header className="site-header">
      <div className="site-inner">
        <Link href="/" className="site-logo" aria-label={`${siteConfig.name} home`}><Logo priority /></Link>
        <nav className="site-nav" aria-label="Main">
          <Link href="/#modules">Modules</Link>
          <Link href="/#roles">Roles</Link>
          <Link href="/about">About</Link>
          <Link className="button hero-action" href="/login">Sign in</Link>
        </nav>
      </div>
    </header>
    <main>{children}</main>
    <footer className="site-footer"><div className="site-inner"><span>© 2026 NevonAI</span><span>{siteConfig.name} · demo with sample data</span></div></footer>
  </div>;
}
