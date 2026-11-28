'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <main className="status-page">
    <section className="card"><div className="empty">
      <AlertTriangle size={34} />
      <h1>Something went wrong</h1>
      <p>This page hit an unexpected error. You can try again, or go back to your dashboard.</p>
      {error.digest && <p className="small">Reference: {error.digest}</p>}
      <div className="button-row"><button className="button primary" onClick={reset}><RotateCcw size={16} /> Try again</button><Link className="button secondary" href="/dashboard">Go to dashboard</Link></div>
    </div></section>
  </main>;
}
