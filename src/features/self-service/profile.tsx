'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { CakeSlice, Download, FileText, IdCard, Upload, UserRound } from 'lucide-react';
import { PageHeading } from '@/components/layout/page-heading';
import { statusLabel } from '@/components/shared/approval-trail';
import { LoadState } from '@/components/shared/load-state';
import { CardHead, Empty, ModalBox, Status, Switch } from '@/components/ui';
import { ChangePasswordCard } from '@/features/auth/change-password-form';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { dateText, inr } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type { MyDocument, MyProfile } from '@/types/me';

const FIELD_LABEL: Record<string, string> = { phone: 'Mobile', location: 'Location', bankAccount: 'Bank account', bankIfsc: 'IFSC', pan: 'PAN', uan: 'UAN' };
const CATEGORY_LABEL: Record<string, string> = { ID_PROOF: 'ID proof', ADDRESS_PROOF: 'Address proof', CERTIFICATE: 'Certificate', CONTRACT: 'Contract', OTHER: 'Other' };

function ChangeRequestForm({ profile, onDone }: { profile: MyProfile; onDone: (sent: boolean) => void }) {
  const { toast } = useHrms();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const changes = Object.fromEntries(Object.keys(FIELD_LABEL).map(k => [k, String(f.get(k) ?? '').trim()]).filter(([k, v]) => v && v !== (profile[k as keyof MyProfile] ?? '')));
    if (!Object.keys(changes).length) { setError('Change at least one field.'); return; }
    setBusy(true); setError('');
    try {
      await api('/api/me/profile/change-requests', { body: { changes, reason: String(f.get('reason')).trim() } });
      toast('Change request sent to HR for verification.');
      onDone(true);
    } catch (err) {
      setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.'));
    } finally { setBusy(false); }
  }
  return <form className="form-grid" onSubmit={submit}>
    {Object.entries(FIELD_LABEL).map(([k, label]) => <label key={k}>{label}<input name={k} defaultValue={(profile[k as keyof MyProfile] as string | null) ?? ''} /></label>)}
    <label className="full">Reason<input name="reason" required minLength={3} maxLength={500} placeholder="e.g. Changed bank, new phone number" /></label>
    <p className="note full">HR verifies changes before they’re applied. Bank and PAN changes may need a supporting document.</p>
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button type="button" className="button secondary" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Sending…' : 'Send to HR'}</button></div>
  </form>;
}

function UploadForm({ onDone }: { onDone: (sent: boolean) => void }) {
  const { toast } = useHrms();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/me/documents', { method: 'POST', body: new FormData(event.currentTarget), credentials: 'same-origin' });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new ApiError(response.status, data?.error?.code ?? 'ERROR', data?.error?.message ?? 'Upload failed.');
      toast('Document uploaded; HR will verify it.');
      onDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reach the server. Try again.');
    } finally { setBusy(false); }
  }
  return <form className="form-grid" onSubmit={submit}>
    <label className="full">Title<input name="title" required maxLength={160} placeholder="e.g. Passport" /></label>
    <label>Category<select name="category">{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
    <label>File (PDF, image or .docx, up to 10 MB)<input type="file" name="file" required accept="application/pdf,image/png,image/jpeg,image/webp,.docx" /></label>
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button type="button" className="button secondary" onClick={() => onDone(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button></div>
  </form>;
}

/** Whether colleagues see your birthday (day and month only) in the directory and on the home page. */
function BirthdayPrivacy({ profile, onSaved }: { profile: MyProfile; onSaved: () => void }) {
  const { toast } = useHrms();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function change(show: boolean) {
    setBusy(true); setError('');
    try { await api('/api/me/preferences', { method: 'PATCH', body: { showBirthday: show } }); toast(show ? 'Your birthday is visible to colleagues.' : 'Your birthday is hidden from colleagues.'); onSaved(); }
    catch (err) { setError(firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.')); }
    finally { setBusy(false); }
  }
  return <section className="card"><CardHead title="Privacy" icon={CakeSlice} />
    <div className="setting-row"><div><strong>Show my birthday to colleagues</strong><small>{profile.dateOfBirth ? 'Only the day and month are shown, never the year.' : 'No date of birth on file; ask HR to add it.'}</small></div>
      <Switch checked={profile.showBirthday} disabled={busy} onChange={change} label={<span className="sr-only">Show my birthday to colleagues</span>} /></div>
    {error && <div className="card-body"><p className="note warn" role="alert">{error}</p></div>}
  </section>;
}

export function Profile() {
  const page = useCurrentPage();
  const profile = useApi<MyProfile>('/api/me/profile');
  const docs = useApi<{ data: MyDocument[] }>('/api/me/documents');
  const [modal, setModal] = useState<'change' | 'upload' | null>(null);
  const p = profile.data;

  return <>
    <PageHeading page={page} />
    <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card"><CardHead title="Employee details" icon={UserRound} />
        {p ? <>
          <div className="card-body profile"><span className="avatar navy">{`${p.firstName[0]}${p.lastName[0] ?? ''}`}</span><div><h2>{p.firstName} {p.lastName}</h2><p>{p.designation} · {p.department} · {p.code}</p></div></div>
          <div className="card-body"><dl className="kv three">
            <div><dt>Work email</dt><dd>{p.workEmail}</dd></div><div><dt>Mobile</dt><dd>{p.phone ?? '—'}</dd></div><div><dt>Location</dt><dd>{p.location ?? '—'}</dd></div>
            <div><dt>Reporting manager</dt><dd>{p.manager?.name ?? '—'}</dd></div><div><dt>Grade</dt><dd>{p.grade}</dd></div><div><dt>Date of joining</dt><dd>{dateText(p.dateOfJoining)}</dd></div>
            <div><dt>Annual CTC</dt><dd>{p.annualCtc ? inr(p.annualCtc) : '—'}</dd></div><div><dt>Bank account</dt><dd>{p.bankAccount ?? '—'}{p.bankIfsc ? ` · ${p.bankIfsc}` : ''}</dd></div><div><dt>PAN · UAN</dt><dd>{p.pan ?? '—'} · {p.uan ?? '—'}</dd></div>
          </dl></div>
          {p.pendingChanges.length > 0 && <div className="card-body"><p className="note">Waiting for HR to verify: {p.pendingChanges.flatMap(c => Object.keys(c.changes).map(k => FIELD_LABEL[k] ?? k)).join(', ')}.</p></div>}
          <div className="card-body"><button className="button secondary" onClick={() => setModal('change')}><IdCard size={16} /> Request a change</button></div>
        </> : <LoadState loading={profile.loading} error={profile.error} onRetry={profile.reload} />}
      </section>
      <div className="stack">
        <section className="card"><CardHead title="My documents" icon={FileText} action={<button className="button small secondary" onClick={() => setModal('upload')}><Upload size={15} /> Upload</button>} />
          <div className="card-body">{docs.data ? (docs.data.data.length ? docs.data.data.map(d => <div className="doc-row" key={d.id}><span className="tile-icon"><FileText size={17} /></span><div><strong>{d.title}</strong><small>{CATEGORY_LABEL[d.category] ?? d.category} · {dateText(d.uploadedAt.slice(0, 10))}</small></div>
            <span className="push button-row"><Status>{statusLabel(d.status)}</Status>{d.fileId && <a className="button small ghost" href={`/api/files/${d.fileId}`} aria-label={`Download ${d.title}`}><Download size={14} /></a>}</span></div>)
            : <Empty icon={FileText}>No documents yet.</Empty>) : <LoadState loading={docs.loading} error={docs.error} onRetry={docs.reload} />}</div>
        </section>
        {p && <BirthdayPrivacy profile={p} onSaved={profile.reload} />}
        <ChangePasswordCard />
      </div>
    </div>
    {modal === 'change' && p && <ModalBox title="Request a profile change" close={() => setModal(null)}><ChangeRequestForm profile={p} onDone={sent => { setModal(null); if (sent) profile.reload(); }} /></ModalBox>}
    {modal === 'upload' && <ModalBox title="Upload a document" close={() => setModal(null)}><UploadForm onDone={sent => { setModal(null); if (sent) docs.reload(); }} /></ModalBox>}
  </>;
}
