import type { ReactNode } from 'react';

export function DataTable({ head, rows, numeric = [], onRow, empty = 'No records yet.' }: { head: string[]; rows: ReactNode[][]; numeric?: number[]; onRow?: (index: number) => void; empty?: string }) {
  return <div className="table-scroll"><table>
    <thead><tr>{head.map((label, i) => <th key={label + i} scope="col" className={numeric.includes(i) ? 'num' : undefined}>{label}</th>)}</tr></thead>
    <tbody>{rows.length ? rows.map((row, i) => <tr key={i} className={onRow ? 'clickable' : undefined} onClick={onRow ? () => onRow(i) : undefined}>
      {row.map((value, j) => <td key={j} className={numeric.includes(j) ? 'num' : undefined}>{value}</td>)}
    </tr>) : <tr><td colSpan={head.length} className="muted">{empty}</td></tr>}</tbody>
  </table></div>;
}
