import type { ReactNode } from 'react';
import type { PayslipDocument } from '@/lib/payslip';
import { payslipAmount } from '@/lib/payslip';

/**
 * The payslip in the printed layout (same structure as the PDF), with the NevonAI logo as a watermark.
 * `money` and `sensitive` let a caller mask values (the payroll preview, for roles without salary or statutory access);
 * set `amountsHidden` too so the amount in words is masked.
 */
export function PayslipSheet({ doc, provisional = false, money = payslipAmount, sensitive = v => v, amountsHidden = false }: {
  doc: PayslipDocument; provisional?: boolean; money?: (n: number) => ReactNode; sensitive?: (value: string, label: string) => ReactNode; amountsHidden?: boolean;
}) {
  const statutory = new Set(['PAN', 'UAN', 'PF number', 'ESI number']);
  return <article className="payslip-sheet" aria-label={`Payslip for ${doc.periodLabel}`}>
    <div className="payslip-watermark" aria-hidden />
    <header className="ps-head">
      <h3>{provisional ? 'PROVISIONAL PAYSLIP' : 'PAYSLIP'} <span>{doc.periodLabel.toUpperCase()}</span></h3>
      <div className="ps-company">{doc.company.name.toUpperCase()}</div>
      {doc.company.addressLines.map(l => <div className="ps-address" key={l}>{l.toUpperCase()}</div>)}
    </header>

    <div className="ps-name">{doc.employee.name.toUpperCase()}</div>
    <dl className="ps-grid">
      {doc.employee.fields.map(f => <div key={f.label}><dt>{f.label}</dt><dd>{f.money ? money(doc.totals.earningsFull) : statutory.has(f.label) ? sensitive(f.value, f.label) : f.value}</dd></div>)}
    </dl>

    <div className="ps-section">SALARY DETAILS</div>
    <dl className="ps-grid ps-days">
      <div><dt>Actual payable days</dt><dd>{doc.days.actualPayable.toFixed(1)}</dd></div>
      <div><dt>Total working days</dt><dd>{doc.days.working.toFixed(1)}</dd></div>
      <div><dt>Loss of pay days</dt><dd>{doc.days.lop.toFixed(1)}</dd></div>
      <div><dt>Days payable</dt><dd>{doc.days.payable}</dd></div>
    </dl>

    <div className="ps-breakdown">
      <table className="ps-table">
        <thead><tr><th scope="col">Earnings</th><th scope="col">Amount</th><th scope="col">Gross</th></tr></thead>
        <tbody>{doc.earnings.map(e => <tr key={e.label}><td>{e.label}</td><td>{money(e.full)}</td><td>{money(e.amount)}</td></tr>)}</tbody>
        <tfoot><tr><th scope="row">Total Earnings (A)</th><td>{money(doc.totals.earningsFull)}</td><td>{money(doc.totals.earnings)}</td></tr></tfoot>
      </table>
      <div className="ps-right">
        <table className="ps-table">
          <thead><tr><th scope="col" colSpan={2}>Contributions</th></tr></thead>
          <tbody>{doc.contributions.map(c => <tr key={c.label}><td>{c.label}</td><td>{money(c.amount)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Total Contributions (B)</th><td>{money(doc.totals.contributions)}</td></tr></tfoot>
        </table>
        <table className="ps-table">
          <thead><tr><th scope="col" colSpan={2}>Taxes &amp; deductions</th></tr></thead>
          <tbody>{doc.deductions.map(d => <tr key={d.label}><td>{d.label}</td><td>{money(d.amount)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row">Total Deductions (C)</th><td>{money(doc.totals.deductions)}</td></tr></tfoot>
        </table>
      </div>
    </div>

    <dl className="ps-net">
      <div><dt>Net Salary Payable ( A - B - C )</dt><dd className="ps-net-amount">{money(doc.totals.net)}</dd></div>
      <div><dt>Net Salary in words</dt><dd><strong>{amountsHidden ? money(doc.totals.net) : doc.netInWords}</strong></dd></div>
    </dl>
    {doc.employerContributions.length > 0 && <p className="ps-employer">Employer contributions, paid by the company and not deducted: {doc.employerContributions.map((c, i) => <span key={c.label}>{i ? ', ' : ''}{c.label} {money(c.amount)}</span>)}</p>}
    <p className="ps-note"><em>**Note : All amounts displayed in this payslip are in <strong>INR</strong></em></p>
  </article>;
}
