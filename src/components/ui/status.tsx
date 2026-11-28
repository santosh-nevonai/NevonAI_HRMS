import type { Tone } from '@/types/hrms';

const toneWords: [RegExp, Tone][] = [
  [/^(approved|active|paid|filed|resolved|done|submitted|verified|hired|complete|completed|good|new|ready|on track|present|closed)$/i, 'ok'],
  [/(pending|progress|waiting|draft|requested|scheduled|upcoming|today|probation|due|investigating|hearing|open|partially|manager approved|not started|at risk)/i, 'warn'],
  [/(rejected|overdue|escalated|breach|notice|high|exit|outside|missing|expired)/i, 'bad'],
];
export function toneFor(text: string): Tone {
  for (const [pattern, tone] of toneWords) if (pattern.test(text)) return tone;
  return 'info';
}
export function Status({ children, tone }: { children: string; tone?: Tone }) {
  return <span className={'status ' + (tone ?? toneFor(children))}><i />{children}</span>;
}
