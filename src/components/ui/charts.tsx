'use client';

import { useState } from 'react';
import type { MouseEvent, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { CardHead } from './card-head';
import { DataTable } from './data-table';

/* ───────── Charts ─────────
   Series colours come from --series-N (light and dark steps validated for CVD separation).
   Every chart has a hover/focus tooltip and a table view. */
export type Series = { key: string; label: string; color: string };
type ChartView = 'chart' | 'table';

export function ChartCard({ title, icon, subtitle, legend, table, children }: { title: string; icon: LucideIcon; subtitle?: ReactNode; legend?: Series[]; table: { head: string[]; rows: ReactNode[][]; numeric?: number[] }; children: ReactNode }) {
  const [view, setView] = useState<ChartView>('chart');
  return <section className="card">
    <CardHead title={title} icon={icon} subtitle={subtitle} action={<div className="view-toggle no-print" role="group" aria-label="Chart or table">
      <button aria-pressed={view === 'chart'} onClick={() => setView('chart')}>Chart</button><button aria-pressed={view === 'table'} onClick={() => setView('table')}>Table</button>
    </div>} />
    {view === 'chart' ? <div className="chart">
      {legend && legend.length > 1 && <div className="chart-legend">{legend.map(s => <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>)}</div>}
      {children}
    </div> : <DataTable head={table.head} rows={table.rows} numeric={table.numeric} />}
  </section>;
}

function niceMax(value: number) {
  const pow = Math.pow(10, Math.floor(Math.log10(value || 1)));
  const n = value / pow;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * pow;
}

/** Vertical bars — single series or stacked. */
export function BarChart({ data, series, format, min = 0 }: { data: { label: string; values: Record<string, number> }[]; series: Series[]; format: (value: number) => string; min?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = data.map(d => series.reduce((sum, s) => sum + (d.values[s.key] ?? 0), 0));
  const max = niceMax(Math.max(...totals));
  const ticks = [max, max * .75, max * .5, max * .25, min];
  return <>
    <div className="vbars">
      <div className="gridlines" aria-hidden="true">{ticks.map(t => <span key={t}><em>{format(t)}</em></span>)}</div>
      {data.map((d, i) => <div className="vbar-col" key={d.label}>
        <div className="vbar-stack" tabIndex={0} aria-label={`${d.label}: ${series.map(s => `${s.label} ${format(d.values[s.key] ?? 0)}`).join(', ')}`}
          onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}>
          {series.map(s => <span key={s.key} style={{ height: `${(d.values[s.key] ?? 0) / max * 100}%`, background: s.color }} />)}
        </div>
        {hover === i && <div className="tip" role="tooltip" style={{ bottom: `calc(${totals[i] / max * 100}% + 8px)` }}><b>{d.label}</b>
          {series.map(s => <span key={s.key}>{series.length > 1 && <i style={{ background: s.color }} />}{series.length > 1 ? s.label + ': ' : ''}{format(d.values[s.key] ?? 0)}</span>)}
          {series.length > 1 && <span>Total: {format(totals[i])}</span>}
        </div>}
        <span className="vbar-label">{d.label}</span>
      </div>)}
    </div>
    <div className="chart-x" />
  </>;
}

/** Single-series line with crosshair tooltip. */
export function LineChart({ labels, values, format, domain }: { labels: string[]; values: number[]; format: (value: number) => string; domain: [number, number] }) {
  const [hover, setHover] = useState<number | null>(null);
  const [lo, hi] = domain;
  const x = (i: number) => (i / (values.length - 1)) * 100;
  const y = (v: number) => 100 - ((v - lo) / (hi - lo)) * 100;
  const path = values.map((v, i) => `${i ? 'L' : 'M'}${x(i)},${y(v)}`).join(' ');
  const ticks = [0, .25, .5, .75, 1].map(f => hi - (hi - lo) * f);
  function move(event: MouseEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    setHover(Math.round(((event.clientX - box.left) / box.width) * (values.length - 1)));
  }
  return <>
    <div className="line-chart" onMouseMove={move} onMouseLeave={() => setHover(null)} role="img" aria-label={labels.map((l, i) => `${l} ${format(values[i])}`).join(', ')}>
      <div className="gridlines" aria-hidden="true">{ticks.map(t => <span key={t}><em>{format(t)}</em></span>)}</div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d={path + ` L100,100 L0,100 Z`} fill="var(--series-1)" opacity=".08" />
        <path d={path} fill="none" stroke="var(--series-1)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <span className="line-dot" style={{ left: x(values.length - 1) + '%', top: y(values[values.length - 1]) + '%' }} />
      {hover !== null && hover >= 0 && hover < values.length && <>
        <span className="crosshair" style={{ left: x(hover) + '%' }} />
        <span className="line-dot" style={{ left: x(hover) + '%', top: y(values[hover]) + '%' }} />
        <div className="tip" role="tooltip" style={{ left: x(hover) + '%', top: y(values[hover]) + '%' }}><b>{labels[hover]}</b><span>{format(values[hover])}</span></div>
      </>}
    </div>
    <div className="line-x" aria-hidden="true">{labels.map((l, i) => <span key={l + i}>{i % 2 === 0 || i === labels.length - 1 ? l : ''}</span>)}</div>
  </>;
}

/** Horizontal bars for ranked categories. */
export function HBarChart({ data, format, color = 'var(--series-1)' }: { data: { label: string; value: number }[]; format: (value: number) => string; color?: string }) {
  const max = Math.max(...data.map(d => d.value));
  return <div className="hbars">{data.map(d => <div className="hbar" key={d.label} title={`${d.label}: ${format(d.value)}`}>
    <span>{d.label}</span><span className="track"><span style={{ width: `${d.value / max * 100}%`, background: color }} /></span><strong>{format(d.value)}</strong>
  </div>)}</div>;
}
