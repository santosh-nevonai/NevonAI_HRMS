import type { ReactNode } from 'react';
import Link from 'next/link';
import { Sparkles } from 'lucide-react';
import { Logo } from '@/components/shared/logo';
import { AuthThemeSwitch } from '@/features/auth/auth-theme-switch';

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="auth-layout">
    <section className="auth-brand">
      <Link href="/" aria-label="NevonAI HRMS home"><Logo priority /></Link>
      <div><span className="hero-label"><Sparkles size={15} /> Employee workspace</span><h1>NevonAI HRMS</h1><p>Manage attendance, plan time off, and stay connected with your team.</p></div>
      <span className="auth-decoration" aria-hidden="true" />
    </section>
    <section className="auth-form-wrap"><AuthThemeSwitch />{children}</section>
  </main>;
}
