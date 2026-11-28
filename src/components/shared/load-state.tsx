import { AlertTriangle, RotateCcw } from 'lucide-react';

/** Loading spinner or error-with-retry for data blocks fetched from the API. */
export function LoadState({ loading, error, onRetry }: { loading: boolean; error: string | null; onRetry?: () => void }) {
  if (error) return <div className="empty" role="alert"><AlertTriangle size={26} /><p>{error}</p>{onRetry && <button className="button small secondary" onClick={onRetry}><RotateCcw size={14} /> Try again</button>}</div>;
  if (loading) return <div className="page-loading" style={{ minHeight: 120 }} role="status"><span className="spinner" aria-hidden="true" />Loading…</div>;
  return null;
}
