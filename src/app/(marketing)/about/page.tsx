import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export const metadata = { title: 'About' };

const phases = [
  { name: 'Discovery & design', weeks: 'Weeks 1–2', items: ['Requirement gathering & process mapping', 'Role/permission matrix finalization', 'UI/UX wireframes & database schema design'] },
  { name: 'Core development', weeks: 'Weeks 3–8', items: ['Employee management', 'Attendance & leave', 'RBAC engine', 'Admin panel & configuration'] },
  { name: 'Payroll & compliance', weeks: 'Weeks 9–12', items: ['Payroll engine & statutory compliance', 'Payslips & reports', 'Reimbursements & claims'] },
  { name: 'Performance, recruitment & L&D', weeks: 'Weeks 13–16', items: ['Performance appraisal', 'Applicant tracking', 'Training & development'] },
  { name: 'Analytics, testing & deployment', weeks: 'Weeks 17–20', items: ['Dashboards & reporting', 'Integration, UAT & security testing', 'Deployment, training & go-live support'] },
];

export default function AboutPage() {
  return <section className="site-section">
    <div className="site-inner narrow">
      <h1 className="site-title">About NevonAI HRMS</h1>
      <p className="site-lead">NevonAI HRMS digitises and centralises HR operations — employee data, attendance, payroll, performance and compliance — with role-based access control enforced across every module.</p>
      <h2>Delivery plan</h2>
      <ol className="timeline site-timeline">{phases.map((p, i) => <li key={p.name}>
        <strong>Phase {i + 1} · {p.name}</strong><small>{p.weeks}</small><p>{p.items.join(' · ')}</p>
      </li>)}</ol>
      <p className="site-lead">Deliverables include the web application, admin and user documentation, a role/permission configuration guide, source code and deployment package, and post-launch support.</p>
      <Link className="button primary" href="/login">Try the demo workspace <ArrowRight size={17} /></Link>
    </div>
  </section>;
}
