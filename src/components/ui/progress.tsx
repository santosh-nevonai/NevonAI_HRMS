export function Progress({ value, tone, label }: { value: number; tone?: 'ok' | 'warn' | 'bad'; label?: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  return <span className="progress-row"><span className={'progress ' + (tone ?? '')} role="progressbar" aria-valuenow={Math.round(clamped)} aria-valuemin={0} aria-valuemax={100} aria-label={label}><span style={{ width: clamped + '%' }} /></span><small>{Math.round(clamped)}%</small></span>;
}
