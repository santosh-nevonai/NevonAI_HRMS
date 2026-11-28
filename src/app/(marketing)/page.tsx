import Link from 'next/link';
import { ArrowRight, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { groups } from '@/config/navigation';
import { siteConfig } from '@/config/site';
import { roles } from '@/constants/rbac';

const moduleGroups = groups.filter(g => g.label !== 'Me' && g.label !== 'Company');

export default function LandingPage() {
  return <>
    <section className="site-hero">
      <div className="site-inner">
        <span className="hero-label"><Sparkles size={15} /> Hire to retire, in one place</span>
        <h1>{siteConfig.name}<span>.</span></h1>
        <p>{siteConfig.description}</p>
        <div className="button-row">
          <Link className="button hero-action" href="/login">Open the demo workspace <ArrowRight size={17} /></Link>
          <Link className="button site-ghost" href="/about">How it’s delivered</Link>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true"><span /><span /><span /></div>
    </section>

    <section className="site-section" id="modules">
      <div className="site-inner">
        <h2>Every HR process, one workspace</h2>
        <p className="site-lead">Self-service for every employee, plus modules for HR, managers and finance — each one switched on per role.</p>
        <div className="site-grid">{moduleGroups.map(g => <article className="card site-card" key={g.label}>
          <span className="tile-icon"><g.icon size={18} /></span>
          <h3>{g.label}</h3>
          <ul>{g.pages.map(p => <li key={p.id}>{p.label}</li>)}</ul>
        </article>)}</div>
      </div>
    </section>

    <section className="site-section alt" id="roles">
      <div className="site-inner">
        <h2><ShieldCheck size={26} /> Role-based access, down to the field</h2>
        <p className="site-lead">Module, action and data-scope permissions for nine roles. Salary, bank and statutory fields stay masked unless a role is allowed to see them, and every change lands in the audit trail.</p>
        <div className="site-grid three">{roles.map(r => <article className="card site-card" key={r.role}><h3><Lock size={15} /> {r.role}</h3><p>{r.summary}</p></article>)}</div>
      </div>
    </section>
  </>;
}
