import Link from 'next/link';
import { Compass } from 'lucide-react';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return <main className="status-page">
    <section className="card"><div className="empty">
      <Compass size={34} />
      <h1>Page not found</h1>
      <p>The page you’re looking for doesn’t exist or has moved.</p>
      <div className="button-row"><Link className="button primary" href="/dashboard">Go to dashboard</Link><Link className="button secondary" href="/">Home page</Link></div>
    </div></section>
  </main>;
}
