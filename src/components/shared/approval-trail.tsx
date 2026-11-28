import { ArrowRight, Check, X } from 'lucide-react';
import type { ApprovalProgress } from '@/types/me';

const STEP_CLASS: Record<ApprovalProgress[number]['status'], string> = { APPROVED: 'done', PENDING: 'current', REJECTED: 'rejected', WAITING: '', SKIPPED: '' };

/** Approval chain as chips: Manager ✓ → Department head (current) → HR. */
export function ApprovalTrail({ steps }: { steps: ApprovalProgress }) {
  if (!steps.length) return <span className="muted small">—</span>;
  return <span className="chain">{steps.map((s, i) => <span key={i} style={{ display: 'contents' }}>
    {i > 0 && <ArrowRight size={12} />}
    <span className={'chain-step ' + STEP_CLASS[s.status]} title={`${s.label}${s.approver ? ` · ${s.approver}` : ''}: ${s.status.toLowerCase()}`}>
      {s.status === 'APPROVED' && <Check size={12} />}{s.status === 'REJECTED' && <X size={12} />}{s.approver ?? s.label}
    </span>
  </span>)}</span>;
}

/** API enum → label for the Status pill. */
export const statusLabel = (status: string) => ({
  PENDING: 'Pending', APPROVED: 'Approved', PARTIALLY_APPROVED: 'Partially approved', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
  PAID: 'Paid', REQUESTED: 'Requested', ACTIVE: 'Active', CLOSED: 'Closed', VERIFIED: 'Verified',
} as Record<string, string>)[status] ?? status;
