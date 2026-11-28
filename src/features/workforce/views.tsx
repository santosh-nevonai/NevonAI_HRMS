'use client';

import { useState } from 'react';
import type { DragEvent, FormEvent, ReactNode } from 'react';
import { Briefcase, Building2, ChevronDown, ChevronRight, Download, FileText, GitBranch, History, Laptop, Lock, Network, Pencil, Plus, Search, ShieldCheck, Trash2, Upload, UserCheck, UserMinus, UserPlus, Users } from 'lucide-react';
import { PageHeading } from '@/components/layout/page-heading';
import { statusLabel } from '@/components/shared/approval-trail';
import { LoadState } from '@/components/shared/load-state';
import { ReadOnlyNote } from '@/components/shared/masked';
import { NameTag } from '@/components/shared/person';
import { MIN_PASSWORD_LENGTH } from '@/constants/auth';
import { CardHead, DataTable, Drawer, Empty, ModalBox, Progress, Stats, Status, Tabs } from '@/components/ui';
import { useApi } from '@/hooks/use-api';
import { useCurrentPage } from '@/hooks/use-current-page';
import { api, ApiError, firstIssue } from '@/lib/api-client';
import { dateText, inr, todayIST } from '@/lib/utils';
import { useHrms } from '@/providers/hrms-provider';
import type {
  AccessRequest, AssetItem, AssetList, Checklist, ChecklistTemplate, Department, Designation, EmployeeList, EmployeeRecord, Headcount, OrgStructure,
  ProfileChange, ReviewDocument, RoutingPreview, StatusChange, TreeNode,
} from '@/types/workforce';

const errorText = (err: unknown) => firstIssue(err) ?? (err instanceof ApiError ? err.message : 'Could not reach the server. Try again.');
const STATUS_LABEL: Record<string, string> = { ACTIVE: 'Active', PROBATION: 'Probation', NOTICE_PERIOD: 'Notice period', EXITED: 'Exited', IN_STOCK: 'In stock', ALLOCATED: 'Allocated', RETURN_DUE: 'Return due', RETIRED: 'Retired' };
const CATEGORY_LABEL: Record<string, string> = { ID_PROOF: 'ID proof', ADDRESS_PROOF: 'Address proof', CERTIFICATE: 'Certificate', CONTRACT: 'Contract', TAX: 'Tax', OTHER: 'Other' };
const masked = <span className="masked" title="Restricted for your role"><Lock size={13} />••••••</span>;
const show = (value: ReactNode, restricted: boolean) => (restricted ? masked : value ?? '—');

/** Small form helper: posts, shows field errors, calls onDone on success. */
function useSubmit() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function run(fn: () => Promise<void>) {
    setBusy(true); setError('');
    try { await fn(); } catch (err) { setError(errorText(err)); } finally { setBusy(false); }
  }
  return { error, busy, run, setError };
}

/* ═════════════ Employees ═════════════ */
type EmployeeTab = 'master' | 'documents' | 'changes' | 'access';

export function Employees() {
  const page = useCurrentPage();
  const { can, scope } = useHrms();
  const [tab, setTab] = useState<EmployeeTab>('master');
  const canEdit = can('employees', 'edit');
  return <>
    <PageHeading page={page} kicker={<><ShieldCheck size={14} /> Data scope: {scope('employees')}</>} />
    <Tabs label="Employees" value={tab} onChange={setTab} tabs={[
      { id: 'master', label: 'Employee master' }, { id: 'documents', label: 'Document review' },
      ...(canEdit ? [{ id: 'changes' as const, label: 'Profile changes' }] : []), ...(can('employees', 'create') ? [{ id: 'access' as const, label: 'Access requests' }] : []),
    ]} />
    {tab === 'master' && <EmployeeMaster />}
    {tab === 'documents' && <DocumentReview />}
    {tab === 'changes' && canEdit && <ProfileChanges />}
    {tab === 'access' && <AccessRequests />}
  </>;
}

function EmployeeMaster() {
  const { can } = useHrms();
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');
  const [status, setStatus] = useState('');
  const [pageNo, setPageNo] = useState(1);
  const qs = new URLSearchParams({ page: String(pageNo), pageSize: '25', ...(search ? { search } : {}), ...(dept ? { departmentId: dept } : {}), ...(status ? { status } : {}) }).toString();
  const list = useApi<EmployeeList>(`/api/employees?${qs}`);
  const departments = useApi<{ data: Department[] }>('/api/departments');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const counts = list.data?.counts ?? {};
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / list.data.pageSize)) : 1;
  const exportHref = `/api/employees/export?${new URLSearchParams({ ...(search ? { search } : {}), ...(dept ? { departmentId: dept } : {}), ...(status ? { status } : {}) })}`;

  return <>
    <Stats items={[
      { label: 'In scope (current)', value: (counts.ACTIVE ?? 0) + (counts.PROBATION ?? 0) + (counts.NOTICE_PERIOD ?? 0), icon: Users },
      { label: 'Active', value: counts.ACTIVE ?? 0 }, { label: 'On probation', value: counts.PROBATION ?? 0 }, { label: 'Notice period', value: counts.NOTICE_PERIOD ?? 0, trend: counts.NOTICE_PERIOD ? 'down' : undefined },
    ]} />
    <section className="card">
      <CardHead title="Employee master" icon={Users} subtitle={list.data ? `${list.data.total} matching` : undefined} action={<div className="button-row">
        <a className="button small secondary" href={exportHref}><Download size={15} /> Export CSV</a>
        {can('employees', 'create') && <button className="button small primary" onClick={() => setAdding(true)}><UserPlus size={15} /> Add employee</button>}
      </div>} />
      <div className="card-body" style={{ paddingBottom: 0 }}><div className="filters">
        <label className="input-search"><Search size={18} /><input aria-label="Search employees" placeholder="Name, employee ID or email" value={search} onChange={e => { setSearch(e.target.value); setPageNo(1); }} /></label>
        <select aria-label="Department" value={dept} onChange={e => { setDept(e.target.value); setPageNo(1); }}><option value="">All departments</option>{departments.data?.data.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <select aria-label="Status" value={status} onChange={e => { setStatus(e.target.value); setPageNo(1); }}><option value="">Current employees</option><option value="ACTIVE">Active</option><option value="PROBATION">Probation</option><option value="NOTICE_PERIOD">Notice period</option><option value="EXITED">Exited</option></select>
      </div></div>
      {!list.data ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} /> : <>
        <DataTable head={['Employee', 'Department', 'Reporting manager', 'Location', 'Annual CTC', 'Status']} numeric={[4]} empty="No matching employees." onRow={i => setOpen(list.data!.data[i].id)}
          rows={list.data.data.map(e => [<NameTag key="n" name={e.name} sub={`${e.code} · ${e.designation.title}`} />, e.department.parent ? `${e.department.parent} · ${e.department.name}` : e.department.name, e.manager?.name ?? '—', e.location ?? '—',
            show(e.annualCtc != null ? inr(e.annualCtc) : null, e.restrictedFields.includes('salary')), <Status key="s">{STATUS_LABEL[e.status]}</Status>])} />
        {pages > 1 && <div className="card-body button-row" style={{ justifyContent: 'flex-end' }}><button className="button small ghost" disabled={pageNo <= 1} onClick={() => setPageNo(p => p - 1)}>Previous</button><span className="muted small">Page {pageNo} of {pages}</span><button className="button small ghost" disabled={pageNo >= pages} onClick={() => setPageNo(p => p + 1)}>Next</button></div>}
      </>}
    </section>
    {open && <EmployeeDrawer id={open} close={() => setOpen(null)} onChanged={list.reload} />}
    {adding && <AddEmployee departments={departments.data?.data ?? []} close={() => setAdding(false)} onAdded={() => { setAdding(false); list.reload(); }} />}
  </>;
}

function AddEmployee({ departments, close, onAdded }: { departments: Department[]; close: () => void; onAdded: () => void }) {
  const { toast, sees, session } = useHrms();
  const designations = useApi<{ data: Designation[] }>('/api/designations');
  const people = useApi<{ data: TreeNode[] }>('/api/org/tree');
  const [deptId, setDeptId] = useState('');
  const [login, setLogin] = useState(true);
  const [mismatch, setMismatch] = useState(false);
  const { error, busy, run } = useSubmit();
  const dept = departments.flatMap(d => [{ ...d, rootId: d.id }, ...d.subDepartments.map(s => ({ ...s, rootId: d.id }))]).find(d => d.id === deptId);
  const posts = designations.data?.data.filter(x => x.department.id === dept?.rootId) ?? [];
  const isAdmin = session?.role.key === 'SUPER_ADMIN' || session?.role.key === 'HR_ADMIN';

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const opt = (k: string) => String(f.get(k) ?? '').trim() || undefined;
    const password = String(f.get('password') ?? '');
    if (login && password !== String(f.get('confirmPassword') ?? '')) { setMismatch(true); return; }
    setMismatch(false);
    void run(async () => {
      const created = await api<EmployeeRecord>('/api/employees', { body: {
        firstName: opt('firstName'), lastName: opt('lastName'), workEmail: opt('workEmail'), phone: opt('phone'), location: opt('location'), dateOfJoining: opt('dateOfJoining'),
        departmentId: deptId, designationId: opt('designationId'), managerId: opt('managerId'), annualCtc: opt('annualCtc') ? Number(opt('annualCtc')) : undefined,
        createLogin: login, roleKey: login ? opt('roleKey') : undefined, password: login ? password : undefined, startOnboarding: f.get('onboarding') === 'on',
      } });
      toast(login ? `${created.name} added as ${created.code}. Share the password with them securely; they can change it in My profile.` : `${created.name} added as ${created.code}.`);
      onAdded();
    });
  }

  return <ModalBox title="Add employee" close={close}>
    <form className="form-grid" onSubmit={submit}>
      <label>First name<input name="firstName" required maxLength={80} /></label>
      <label>Last name<input name="lastName" required maxLength={80} /></label>
      <label>Work email<input name="workEmail" type="email" required placeholder="name@nevonai.com" /></label>
      <label>Date of joining<input name="dateOfJoining" type="date" required defaultValue={todayIST()} /></label>
      <label>Department<select value={deptId} onChange={e => setDeptId(e.target.value)} required><option value="">Choose…</option>{departments.map(d => <optgroup key={d.id} label={d.name}><option value={d.id}>{d.name}</option>{d.subDepartments.map(s => <option key={s.id} value={s.id}>{d.name} · {s.name}</option>)}</optgroup>)}</select></label>
      <label>Designation<select name="designationId" required disabled={!dept}><option value="">{dept ? 'Choose…' : 'Pick a department first'}</option>{posts.map(p => <option key={p.id} value={p.id}>{p.title} · {p.grade}</option>)}</select></label>
      <label className="full">Reporting manager<select name="managerId" required><option value="">Choose…</option>{people.data?.data.map(p => <option key={p.id} value={p.id}>{p.name} · {p.designation}</option>)}</select>
        <span className="field-hint">Approvals for this person will route to their manager first.</span></label>
      <label>Mobile<input name="phone" placeholder="+91 …" /></label>
      <label>Location<input name="location" placeholder="Bengaluru" /></label>
      {sees('salary') && <label>Annual CTC (₹)<input name="annualCtc" type="number" min={0} step={1000} /></label>}
      <label style={{ alignContent: 'end' }}><span className="switch"><input type="checkbox" name="onboarding" defaultChecked /><i />Start onboarding checklist</span></label>
      <label className="full"><span className="switch"><input type="checkbox" checked={login} onChange={e => setLogin(e.target.checked)} /><i />Create a login</span></label>
      {login && <label>Role<select name="roleKey" defaultValue="EMPLOYEE"><option value="EMPLOYEE">Employee (ESS)</option><option value="REPORTING_MANAGER">Reporting Manager</option><option value="DEPARTMENT_HEAD">Department Head</option><option value="RECRUITER">Recruiter</option>
        {isAdmin && <><option value="HR_EXECUTIVE">HR Executive</option><option value="HR_ADMIN">HR Admin</option><option value="PAYROLL_OFFICER">Finance/Payroll Officer</option><option value="AUDITOR">Auditor</option></>}</select></label>}
      {login && <label>Password<input name="password" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} />
        <span className="field-hint">At least {MIN_PASSWORD_LENGTH} characters, with letters and numbers.</span></label>}
      {login && <label>Confirm password<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={MIN_PASSWORD_LENGTH} maxLength={200} /></label>}
      {mismatch && <p className="message error full" role="alert">The passwords don’t match.</p>}
      {error && <p className="message error full" role="alert">{error}</p>}
      <div className="form-actions full"><button type="button" className="button secondary" onClick={close}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Adding…' : 'Add employee'}</button></div>
    </form>
  </ModalBox>;
}

type DrawerTab = 'job' | 'bank' | 'documents' | 'status' | 'routing';

function EmployeeDrawer({ id, close, onChanged }: { id: string; close: () => void; onChanged: () => void }) {
  const { can, toast } = useHrms();
  const emp = useApi<EmployeeRecord>(`/api/employees/${id}`);
  const [tab, setTab] = useState<DrawerTab>('job');
  const [editing, setEditing] = useState(false);
  const e = emp.data;
  const refresh = () => { emp.reload(); onChanged(); };
  return <Drawer close={close} title={e ? <NameTag name={e.name} sub={`${e.designation.title} · ${e.code}`} size="lg" /> : 'Employee'}
    footer={e && can('employees', 'edit') && (tab === 'job' || tab === 'bank') && !editing ? <><span className="muted small">Changes are written to the audit trail.</span><button className="button primary" onClick={() => setEditing(true)}><Pencil size={16} /> Edit</button></> : undefined}>
    {!e ? <LoadState loading={emp.loading} error={emp.error} onRetry={emp.reload} /> : <>
      <Tabs label="Employee sections" value={tab} onChange={t => { setTab(t); setEditing(false); }} tabs={[{ id: 'job', label: 'Personal & job' }, { id: 'bank', label: 'Bank & statutory' }, { id: 'documents', label: 'Documents' }, { id: 'status', label: 'Status' }, { id: 'routing', label: 'Approval routing' }]} />
      {tab === 'job' && (editing ? <EditEmployee e={e} section="job" done={saved => { setEditing(false); if (saved) { toast('Employee updated.'); refresh(); } }} /> : <>
        <dl className="kv">
          <div><dt>Department</dt><dd>{e.department.parent ? `${e.department.parent} · ${e.department.name}` : e.department.name}</dd></div>
          <div><dt>Designation & grade</dt><dd>{e.designation.title} · {e.designation.grade}</dd></div>
          <div><dt>Reporting manager</dt><dd>{e.manager?.name ?? 'None (top of tree)'}</dd></div>
          <div><dt>Direct reports</dt><dd>{e.directReports}</dd></div>
          <div><dt>Status</dt><dd><Status>{STATUS_LABEL[e.status]}</Status></dd></div>
          <div><dt>Date of joining</dt><dd>{dateText(e.dateOfJoining)}</dd></div>
          <div><dt>Probation ends</dt><dd>{e.probationEndsOn ? dateText(e.probationEndsOn) : '—'}</dd></div>
          <div><dt>Location</dt><dd>{e.location ?? '—'}</dd></div>
        </dl>
        <h3 className="section-title">Contact & login</h3>
        <dl className="kv"><div><dt>Work email</dt><dd>{e.workEmail}</dd></div><div><dt>Mobile</dt><dd>{e.phone ?? '—'}</dd></div><div><dt>Date of birth</dt><dd>{e.dateOfBirth ? dateText(e.dateOfBirth) : '—'}</dd></div><div><dt>Login</dt><dd>{e.login ? `${e.login.role} · ${e.login.status.toLowerCase()}` : 'No login'}</dd></div></dl>
        <p className="muted small" style={{ marginTop: 12 }}>To change the reporting manager, drag the person on the Employee tree.</p>
      </>)}
      {tab === 'bank' && (editing ? <EditEmployee e={e} section="bank" done={saved => { setEditing(false); if (saved) { toast('Details updated.'); refresh(); } }} /> : <>
        {e.restrictedFields.length > 0 && <p className="note" style={{ marginBottom: 12 }}><ShieldCheck size={16} />Some fields are hidden for your role: {e.restrictedFields.join(', ')}.</p>}
        <dl className="kv">
          <div><dt>Annual CTC</dt><dd>{show(e.annualCtc != null ? inr(e.annualCtc) : null, e.restrictedFields.includes('salary'))}</dd></div>
          <div><dt>Bank account</dt><dd>{show(e.bankAccount, e.restrictedFields.includes('bank'))}</dd></div>
          <div><dt>IFSC</dt><dd>{show(e.bankIfsc, e.restrictedFields.includes('bank'))}</dd></div>
          <div><dt>PAN</dt><dd>{show(e.pan, e.restrictedFields.includes('statutory'))}</dd></div>
          <div><dt>UAN</dt><dd>{show(e.uan, e.restrictedFields.includes('statutory'))}</dd></div>
          <div><dt>ESI number</dt><dd>{show(e.esiNumber, e.restrictedFields.includes('statutory'))}</dd></div>
        </dl>
      </>)}
      {tab === 'documents' && <EmployeeDocuments employeeId={e.id} />}
      {tab === 'status' && <EmployeeStatus e={e} onChanged={refresh} />}
      {tab === 'routing' && <RoutingPreviewView employeeId={e.id} />}
    </>}
  </Drawer>;
}

function EditEmployee({ e, section, done }: { e: EmployeeRecord; section: 'job' | 'bank'; done: (saved: boolean) => void }) {
  const departments = useApi<{ data: Department[] }>(section === 'job' ? '/api/departments' : null);
  const designations = useApi<{ data: Designation[] }>(section === 'job' ? '/api/designations' : null);
  const [deptId, setDeptId] = useState(e.department.id);
  const { error, busy, run } = useSubmit();
  const all = departments.data?.data.flatMap(d => [{ id: d.id, label: d.name, rootId: d.id }, ...d.subDepartments.map(s => ({ id: s.id, label: `${d.name} · ${s.name}`, rootId: d.id }))]) ?? [];
  const rootId = all.find(d => d.id === deptId)?.rootId ?? e.department.rootId;
  const can = (f: 'salary' | 'bank' | 'statutory') => !e.restrictedFields.includes(f);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const body: Record<string, unknown> = {};
    for (const [k, v] of f.entries()) {
      const value = String(v).trim();
      const current = (e as unknown as Record<string, unknown>)[k];
      if (value === '' || value === String(current ?? '')) continue;
      body[k] = k === 'annualCtc' ? Number(value) : value;
    }
    if (section === 'job' && deptId !== e.department.id) body.departmentId = deptId;
    if (!Object.keys(body).length) { done(false); return; }
    void run(async () => { await api(`/api/employees/${e.id}`, { method: 'PATCH', body }); done(true); });
  }

  return <form className="form-grid" onSubmit={submit}>
    {section === 'job' ? <>
      <label>First name<input name="firstName" defaultValue={e.firstName} /></label><label>Last name<input name="lastName" defaultValue={e.lastName} /></label>
      <label>Work email<input name="workEmail" type="email" defaultValue={e.workEmail} /></label><label>Mobile<input name="phone" defaultValue={e.phone ?? ''} /></label>
      <label>Location<input name="location" defaultValue={e.location ?? ''} /></label><label>Date of birth<input name="dateOfBirth" type="date" defaultValue={e.dateOfBirth ?? ''} /></label>
      <label>Department<select value={deptId} onChange={ev => setDeptId(ev.target.value)}>{all.map(d => <option key={d.id} value={d.id}>{d.label}</option>)}</select></label>
      <label>Designation<select name="designationId" defaultValue={e.designation.id} key={rootId}>{designations.data?.data.filter(x => x.department.id === rootId).map(x => <option key={x.id} value={x.id}>{x.title} · {x.grade}</option>)}</select></label>
      <label>Probation ends<input name="probationEndsOn" type="date" defaultValue={e.probationEndsOn ?? ''} /></label>
    </> : <>
      {can('salary') && <label>Annual CTC (₹)<input type="text" readOnly value={e.annualCtc != null ? inr(e.annualCtc) : '—'} aria-describedby="ctc-hint" /><small id="ctc-hint" className="muted">Revise it in Payroll → Salary structures → Employee compensation (keeps the effective date and history).</small></label>}
      {can('bank') && <><label>Bank account<input name="bankAccount" defaultValue={e.bankAccount ?? ''} /></label><label>IFSC<input name="bankIfsc" defaultValue={e.bankIfsc ?? ''} /></label></>}
      {can('statutory') && <><label>PAN<input name="pan" defaultValue={e.pan ?? ''} /></label><label>UAN<input name="uan" defaultValue={e.uan ?? ''} /></label><label>ESI number<input name="esiNumber" defaultValue={e.esiNumber ?? ''} /></label></>}
      {e.restrictedFields.length === 3 && <p className="note full">Your role can’t view or edit these fields.</p>}
    </>}
    {error && <p className="message error full" role="alert">{error}</p>}
    <div className="form-actions full"><button type="button" className="button secondary" onClick={() => done(false)}>Cancel</button><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
  </form>;
}

function EmployeeDocuments({ employeeId }: { employeeId: string }) {
  const { can, toast } = useHrms();
  const docs = useApi<{ data: ReviewDocument[] }>(`/api/employees/${employeeId}/documents`);
  const [uploading, setUploading] = useState(false);
  const { error, busy, run } = useSubmit();
  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(async () => {
      const r = await fetch(`/api/employees/${employeeId}/documents`, { method: 'POST', body: form, credentials: 'same-origin' });
      const data = await r.json().catch(() => null);
      if (!r.ok) throw new ApiError(r.status, data?.error?.code ?? 'ERROR', data?.error?.message ?? 'Upload failed.');
      toast('Document added.'); setUploading(false); docs.reload();
    });
  }
  if (!docs.data) return <LoadState loading={docs.loading} error={docs.error} onRetry={docs.reload} />;
  return <>
    {docs.data.data.length ? docs.data.data.map(d => <DocumentRow key={d.id} d={d} onChanged={docs.reload} />) : <Empty icon={FileText}>No documents.</Empty>}
    {can('employees', 'edit') && (uploading ? <form className="form-grid" style={{ marginTop: 12 }} onSubmit={upload}>
      <label>Title<input name="title" required maxLength={160} placeholder="e.g. Employment contract" /></label>
      <label>Category<select name="category">{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      <label className="full">File<input type="file" name="file" required accept="application/pdf,image/png,image/jpeg,image/webp,.docx" /></label>
      {error && <p className="message error full" role="alert">{error}</p>}
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setUploading(false)}>Cancel</button><button className="button primary" disabled={busy}>Upload</button></div>
    </form> : <button className="button secondary" style={{ marginTop: 12 }} onClick={() => setUploading(true)}><Upload size={16} /> Upload for employee</button>)}
  </>;
}

function DocumentRow({ d, onChanged, showEmployee }: { d: ReviewDocument; onChanged: () => void; showEmployee?: boolean }) {
  const { can, toast } = useHrms();
  const [rejecting, setRejecting] = useState(false);
  const { error, busy, run } = useSubmit();
  const review = (decision: 'verify' | 'reject', note?: string) => run(async () => {
    await api(`/api/employees/${d.employee.id}/documents/${d.id}`, { method: 'PATCH', body: { decision, note } });
    toast(decision === 'verify' ? 'Document verified.' : 'Document rejected.'); onChanged();
  });
  return <div className="doc-row" style={{ flexWrap: 'wrap' }}>
    <span className="tile-icon"><FileText size={17} /></span>
    <div><strong>{d.title}</strong><small>{showEmployee ? `${d.employee.name} · ` : ''}{CATEGORY_LABEL[d.category] ?? d.category} · {dateText(d.uploadedAt.slice(0, 10))}{d.reviewNote ? ` · “${d.reviewNote}”` : ''}</small></div>
    <span className="push button-row">
      {d.fileId ? <a className="button small ghost" href={`/api/files/${d.fileId}`}>Open</a> : <span className="muted small">No file (sample)</span>}
      {d.status === 'PENDING' && can('employees', 'edit') ? <>
        <button className="button small danger" disabled={busy} onClick={() => setRejecting(true)}>Reject</button>
        <button className="button small primary" disabled={busy} onClick={() => void review('verify')}>Verify</button>
      </> : <Status>{statusLabel(d.status)}</Status>}
    </span>
    {rejecting && <form className="button-row full" style={{ width: '100%', marginTop: 8 }} onSubmit={ev => { ev.preventDefault(); const note = String(new FormData(ev.currentTarget).get('note')); void review('reject', note); }}>
      <input name="note" required minLength={3} placeholder="Why is it rejected?" style={{ flex: 1 }} /><button className="button small danger" disabled={busy}>Reject</button><button type="button" className="button small ghost" onClick={() => setRejecting(false)}>Cancel</button>
    </form>}
    {error && <p className="message error" role="alert" style={{ width: '100%' }}>{error}</p>}
  </div>;
}

function EmployeeStatus({ e, onChanged }: { e: EmployeeRecord; onChanged: () => void }) {
  const { can, toast } = useHrms();
  const history = useApi<{ data: StatusChange[] }>(`/api/employees/${e.id}/status`);
  const [target, setTarget] = useState<'ACTIVE' | 'NOTICE_PERIOD' | 'EXITED' | null>(null);
  const { error, busy, run } = useSubmit();
  const options: { to: 'ACTIVE' | 'NOTICE_PERIOD' | 'EXITED'; label: string }[] = e.status === 'PROBATION' ? [{ to: 'ACTIVE', label: 'Confirm probation' }, { to: 'NOTICE_PERIOD', label: 'Record resignation' }, { to: 'EXITED', label: 'Mark as exited' }]
    : e.status === 'ACTIVE' ? [{ to: 'NOTICE_PERIOD', label: 'Record resignation' }, { to: 'EXITED', label: 'Mark as exited' }]
    : e.status === 'NOTICE_PERIOD' ? [{ to: 'ACTIVE', label: 'Withdraw notice' }, { to: 'EXITED', label: 'Mark as exited' }] : [];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    void run(async () => {
      await api(`/api/employees/${e.id}/status`, { body: { status: target, reason: String(f.get('reason')), effectiveDate: String(f.get('effective') || '') || undefined, lastWorkingDay: String(f.get('lwd') || '') || undefined } });
      toast(target === 'NOTICE_PERIOD' ? 'Notice recorded; offboarding started and assets marked for return.' : target === 'EXITED' ? 'Employee exited; their login is disabled.' : 'Status updated.');
      setTarget(null); history.reload(); onChanged();
    });
  }
  return <>
    <dl className="kv"><div><dt>Current status</dt><dd><Status>{STATUS_LABEL[e.status]}</Status></dd></div><div><dt>Last working day</dt><dd>{e.exitDate ? dateText(e.exitDate) : '—'}</dd></div>{e.exitReason && <div className="full"><dt>Reason</dt><dd>{e.exitReason}</dd></div>}</dl>
    {can('employees', 'edit') && options.length > 0 && !target && <div className="button-row" style={{ marginTop: 12 }}>{options.map(o => <button key={o.to} className={'button small ' + (o.to === 'EXITED' ? 'danger' : 'secondary')} onClick={() => setTarget(o.to)}>{o.label}</button>)}</div>}
    {target && <form className="form-grid" style={{ marginTop: 12 }} onSubmit={submit}>
      <label>{target === 'NOTICE_PERIOD' ? 'Notice date' : 'Effective date'}<input name="effective" type="date" defaultValue={todayIST()} /></label>
      {target === 'NOTICE_PERIOD' && <label>Last working day<input name="lwd" type="date" required /></label>}
      <label className="full">Reason<input name="reason" required minLength={3} maxLength={300} /></label>
      {target === 'EXITED' && <p className="note warn full">Exiting disables the login immediately. Direct reports and department-head roles must be reassigned first.</p>}
      {error && <p className="message error full" role="alert">{error}</p>}
      <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setTarget(null)}>Cancel</button><button className={'button ' + (target === 'EXITED' ? 'danger' : 'primary')} disabled={busy}>Confirm</button></div>
    </form>}
    <h3 className="section-title">History</h3>
    {history.data ? (history.data.data.length ? <ol className="timeline" style={{ padding: 0 }}>{history.data.data.map((h, i) => <li key={i}><strong>{STATUS_LABEL[h.from]} → {STATUS_LABEL[h.to]}</strong><small>{dateText(h.effectiveDate)}{h.changedBy ? ` · ${h.changedBy}` : ''}</small><p>{h.reason}</p></li>)}</ol> : <p className="muted small">No status changes yet.</p>) : <LoadState loading={history.loading} error={history.error} />}
  </>;
}

function RoutingPreviewView({ employeeId }: { employeeId: string }) {
  const preview = useApi<{ data: RoutingPreview[] }>(`/api/org/routing-preview/${employeeId}`);
  if (!preview.data) return <LoadState loading={preview.loading} error={preview.error} onRetry={preview.reload} />;
  return <div className="list" style={{ padding: 0 }}>{preview.data.data.map(p => <div className="list-row" key={p.scenario} style={{ alignItems: 'flex-start' }}>
    <div style={{ minWidth: 170 }}><strong>{p.scenario}</strong><small>SLA {p.slaHours} h per step</small></div>
    <span className="chain push">{p.steps.map((s, i) => <span key={i} className="chain-step">{i + 1}. {s.approver ?? s.label}</span>)}</span>
  </div>)}</div>;
}

function DocumentReview() {
  const [status, setStatus] = useState<'PENDING' | 'VERIFIED' | 'REJECTED'>('PENDING');
  const docs = useApi<{ data: ReviewDocument[] }>(`/api/employee-documents?status=${status}`);
  return <section className="card">
    <CardHead title="Documents" icon={FileText} subtitle="Uploaded by employees from My profile" action={<select aria-label="Status" value={status} onChange={e => setStatus(e.target.value as typeof status)}><option value="PENDING">Waiting for review</option><option value="VERIFIED">Verified</option><option value="REJECTED">Rejected</option></select>} />
    <div className="card-body">{!docs.data ? <LoadState loading={docs.loading} error={docs.error} onRetry={docs.reload} /> : docs.data.data.length ? docs.data.data.map(d => <DocumentRow key={d.id} d={d} onChanged={docs.reload} showEmployee />) : <Empty icon={FileText}>Nothing to review.</Empty>}</div>
  </section>;
}

function ProfileChanges() {
  const { toast } = useHrms();
  const changes = useApi<{ data: ProfileChange[] }>('/api/profile-changes');
  const [rejecting, setRejecting] = useState<string | null>(null);
  const { error, busy, run } = useSubmit();
  const review = (id: string, decision: 'approve' | 'reject', note?: string) => run(async () => {
    await api(`/api/profile-changes/${id}`, { method: 'PATCH', body: { decision, note } });
    toast(decision === 'approve' ? 'Change applied to the employee record.' : 'Change rejected.'); setRejecting(null); changes.reload();
  });
  return <section className="card">
    <CardHead title="Profile change requests" icon={UserCheck} subtitle="Approving applies the new value to the employee record" />
    {!changes.data ? <LoadState loading={changes.loading} error={changes.error} onRetry={changes.reload} /> : !changes.data.data.length ? <Empty icon={UserCheck}>No pending requests.</Empty> :
      <div className="list">{changes.data.data.map(c => <div className="list-row" key={c.id} style={{ alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <div style={{ minWidth: 200 }}><NameTag name={c.employee.name} sub={`${c.employee.code} · ${dateText(c.submittedAt.slice(0, 10))}`} /></div>
        <div style={{ flex: '2 1 280px', display: 'grid', gap: 4 }}>
          {Object.entries(c.changes).map(([k, v]) => <span key={k} className="small"><strong>{v.label}:</strong> {v.restricted ? masked : <>{v.from ?? '—'} → <strong>{v.to}</strong></>}</span>)}
          <span className="muted small">“{c.reason}”</span>
          {!c.canApprove && <span className="small" style={{ color: 'var(--warn-ink)' }}>Includes fields your role can’t approve — HR Admin needed.</span>}
        </div>
        <div className="button-row push">
          <button className="button small danger" disabled={busy} onClick={() => setRejecting(c.id)}>Reject</button>
          <button className="button small primary" disabled={busy || !c.canApprove} onClick={() => void review(c.id, 'approve')}>Approve</button>
        </div>
        {rejecting === c.id && <form className="button-row" style={{ width: '100%' }} onSubmit={ev => { ev.preventDefault(); void review(c.id, 'reject', String(new FormData(ev.currentTarget).get('note'))); }}>
          <input name="note" required minLength={3} placeholder="Reason, shown to the employee" style={{ flex: 1 }} /><button className="button small danger" disabled={busy}>Reject</button><button type="button" className="button small ghost" onClick={() => setRejecting(null)}>Cancel</button></form>}
      </div>)}</div>}
    {error && <div className="card-body"><p className="message error" role="alert">{error}</p></div>}
  </section>;
}

function AccessRequests() {
  const { toast, session } = useHrms();
  const reqs = useApi<{ data: AccessRequest[] }>('/api/auth/access-requests?status=PENDING');
  const [approving, setApproving] = useState<AccessRequest | null>(null);
  const [invite, setInvite] = useState<string | null>(null);
  const { error, busy, run } = useSubmit();
  const isAdmin = session?.role.key === 'SUPER_ADMIN' || session?.role.key === 'HR_ADMIN';
  const decide = (id: string, body: Record<string, unknown>) => run(async () => {
    const r = await api<{ status: string; devInviteLink?: string }>(`/api/auth/access-requests/${id}`, { method: 'PATCH', body });
    toast(r.status === 'APPROVED' ? 'Access approved; the login was created.' : 'Request rejected.');
    setApproving(null); if (r.devInviteLink) setInvite(r.devInviteLink); reqs.reload();
  });
  return <section className="card">
    <CardHead title="Access requests" icon={UserPlus} subtitle="From the “Request access” page" />
    {!reqs.data ? <LoadState loading={reqs.loading} error={reqs.error} onRetry={reqs.reload} /> :
      <DataTable head={['Name', 'Work email', 'Employee ID', 'Department', 'Requested', '']} empty="No pending requests."
        rows={reqs.data.data.map(r => [<strong key="n">{r.fullName}</strong>, r.email, r.employeeCode ?? '—', r.department ?? '—', dateText(r.createdAt.slice(0, 10)),
          <div key="b" className="button-row"><button className="button small danger" disabled={busy} onClick={() => void decide(r.id, { decision: 'reject' })}>Reject</button><button className="button small primary" onClick={() => setApproving(r)}>Approve…</button></div>])} />}
    {error && <div className="card-body"><p className="message error" role="alert">{error}</p></div>}
    {approving && <ModalBox title={`Approve ${approving.fullName}`} close={() => setApproving(null)}>
      <form className="form-grid" onSubmit={ev => { ev.preventDefault(); const f = new FormData(ev.currentTarget); void decide(approving.id, { decision: 'approve', roleKey: String(f.get('role')), employeeCode: String(f.get('code') || '') || undefined }); }}>
        <label>Employee ID<input name="code" defaultValue={approving.employeeCode ?? ''} placeholder="Matched by work email if blank" /></label>
        <label>Role<select name="role" defaultValue="EMPLOYEE"><option value="EMPLOYEE">Employee (ESS)</option><option value="REPORTING_MANAGER">Reporting Manager</option><option value="DEPARTMENT_HEAD">Department Head</option><option value="RECRUITER">Recruiter</option>{isAdmin && <><option value="HR_EXECUTIVE">HR Executive</option><option value="HR_ADMIN">HR Admin</option><option value="PAYROLL_OFFICER">Finance/Payroll Officer</option><option value="AUDITOR">Auditor</option></>}</select></label>
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setApproving(null)}>Cancel</button><button className="button primary" disabled={busy}>Approve & create login</button></div>
      </form>
    </ModalBox>}
    {invite && <ModalBox title="Login created" close={() => setInvite(null)}><p className="note">The set-password invite would be emailed (Phase 4). Development link:</p><p className="small" style={{ wordBreak: 'break-all', marginTop: 8 }}><code>{invite}</code></p></ModalBox>}
  </section>;
}

/* ═════════════ Departments ═════════════ */
export function Departments() {
  const page = useCurrentPage();
  const { can, scope, toast } = useHrms();
  const list = useApi<{ data: Department[] }>('/api/departments');
  const people = useApi<{ data: TreeNode[] }>(can('employees', 'edit') ? '/api/org/tree' : null);
  const [editing, setEditing] = useState<Department | DepartmentNodeWithParent | 'new' | null>(null);
  const orgWide = scope('employees') === 'Organization';
  const { error, busy, run, setError } = useSubmit();

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const body = { code: String(f.get('code')), name: String(f.get('name')), parentId: String(f.get('parent') || '') || null, headId: String(f.get('head') || '') || null, costCenter: String(f.get('cc') || '') || null, plannedHeadcount: f.get('planned') ? Number(f.get('planned')) : null };
    void run(async () => {
      if (editing === 'new') await api('/api/departments', { body }); else await api(`/api/departments/${editing!.id}`, { method: 'PATCH', body });
      toast(`Department ${body.name} saved.`); setEditing(null); list.reload();
    });
  }
  const deactivate = (d: { id: string; name: string }) => { if (window.confirm(`Deactivate ${d.name}?`)) void run(async () => { await api(`/api/departments/${d.id}`, { method: 'DELETE' }); toast(`${d.name} deactivated.`); list.reload(); }); };
  const current = editing && editing !== 'new' ? editing : null;

  return <>
    <PageHeading page={page} actions={orgWide && can('employees', 'create') && <button className="button primary" onClick={() => { setError(''); setEditing('new'); }}><Plus size={17} /> New department</button>} />
    {!orgWide && <p className="note" style={{ marginBottom: 14 }}><Lock size={16} />Only organization-wide roles can change the org structure.</p>}
    {error && !editing && <p className="message error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
    {!list.data ? <section className="card"><LoadState loading={list.loading} error={list.error} onRetry={list.reload} /></section> :
      <div className="three-grid" style={{ marginTop: 0 }}>{list.data.data.map(d => <section className="card" key={d.id}>
        <CardHead title={d.name} icon={Building2} subtitle={`${d.code}${d.costCenter ? ` · Cost center ${d.costCenter}` : ''}`} action={orgWide && can('employees', 'edit') && <div className="button-row">
          <button className="icon-button" aria-label={`Edit ${d.name}`} onClick={() => { setError(''); setEditing(d); }}><Pencil size={16} /></button>
          {can('employees', 'delete') && <button className="icon-button" aria-label={`Deactivate ${d.name}`} onClick={() => deactivate(d)}><Trash2 size={16} /></button>}</div>} />
        <div className="card-body" style={{ display: 'grid', gap: 12 }}>
          <div><small className="muted small">Department head</small><div style={{ marginTop: 5 }}>{d.head ? <NameTag name={d.head.name} sub={d.head.code} /> : <span className="muted">Not set</span>}</div></div>
          {d.subDepartments.length > 0 && <div className="chips">{d.subDepartments.map(s => <button key={s.id} className="chip" style={{ cursor: orgWide ? 'pointer' : 'default' }} disabled={!orgWide} onClick={() => { setError(''); setEditing({ ...s, parentName: d.name }); }} title={`${s.directHeadcount} people`}><GitBranch size={12} />{s.name} · {s.directHeadcount}</button>)}</div>}
          <div><div className="card-bottom small muted"><span>Headcount vs plan</span><strong style={{ color: 'var(--ink)' }}>{d.headcount}{d.plannedHeadcount ? ` / ${d.plannedHeadcount}` : ''}</strong></div>{d.plannedHeadcount ? <Progress value={d.headcount / d.plannedHeadcount * 100} label={`${d.name} headcount`} /> : null}</div>
        </div>
      </section>)}</div>}
    {editing && <ModalBox title={current ? `Edit ${current.name}` : 'New department'} close={() => setEditing(null)}>
      <form className="form-grid" onSubmit={save}>
        <label>Name<input name="name" required defaultValue={current?.name} /></label>
        <label>Code<input name="code" required defaultValue={current?.code} readOnly={Boolean(current)} /></label>
        <label>Parent (for a sub-department)<select name="parent" defaultValue={current?.parentId ?? ''}><option value="">None — top-level</option>{list.data?.data.filter(d => d.id !== current?.id).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Department head<select name="head" defaultValue={current?.head?.id ?? ''}><option value="">Not set</option>{people.data?.data.map(p => <option key={p.id} value={p.id}>{p.name} · {p.designation}</option>)}</select></label>
        <label>Cost center<input name="cc" defaultValue={current?.costCenter ?? ''} /></label>
        <label>Planned headcount<input name="planned" type="number" min={0} defaultValue={current?.plannedHeadcount ?? ''} /></label>
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Cancel</button><button className="button primary" disabled={busy}>Save department</button></div>
      </form>
    </ModalBox>}
  </>;
}
type DepartmentNodeWithParent = Department['subDepartments'][number] & { parentName: string };

/* ═════════════ Designations ═════════════ */
export function Designations() {
  const page = useCurrentPage();
  const { can, scope, sees, toast } = useHrms();
  const [dept, setDept] = useState('');
  const list = useApi<{ data: Designation[] }>(`/api/designations${dept ? `?departmentId=${dept}` : ''}`);
  const departments = useApi<{ data: Department[] }>('/api/departments');
  const [editing, setEditing] = useState<Designation | 'new' | null>(null);
  const orgWide = scope('employees') === 'Organization';
  const { error, busy, run, setError } = useSubmit();
  const band = (d: Designation) => d.restrictedFields.includes('salary') ? masked : d.payBandMin != null || d.payBandMax != null ? `${d.payBandMin != null ? inr(d.payBandMin) : '—'} – ${d.payBandMax != null ? inr(d.payBandMax) : '—'}` : '—';

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const num = (k: string) => (f.get(k) ? Number(f.get(k)) : null);
    const body = { title: String(f.get('title')), departmentId: String(f.get('dept')), grade: String(f.get('grade')), eligibility: String(f.get('eligibility') ?? ''), ...(sees('salary') ? { payBandMin: num('min'), payBandMax: num('max') } : {}) };
    void run(async () => {
      if (editing === 'new') await api('/api/designations', { body }); else await api(`/api/designations/${editing!.id}`, { method: 'PATCH', body });
      toast(`${body.title} saved.`); setEditing(null); list.reload();
    });
  }
  const deactivate = (d: Designation) => { if (window.confirm(`Deactivate ${d.title}?`)) void run(async () => { await api(`/api/designations/${d.id}`, { method: 'DELETE' }); toast(`${d.title} deactivated.`); list.reload(); }); };
  const current = editing && editing !== 'new' ? editing : null;

  return <>
    <PageHeading page={page} actions={orgWide && can('employees', 'create') && <button className="button primary" onClick={() => { setError(''); setEditing('new'); }}><Plus size={17} /> New designation</button>} />
    {error && !editing && <p className="message error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
    <section className="card">
      <CardHead title="Posts & grades" icon={Briefcase} action={<select aria-label="Department" value={dept} onChange={e => setDept(e.target.value)}><option value="">All departments</option>{departments.data?.data.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>} />
      {!list.data ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} /> :
        <DataTable head={['Designation', 'Department', 'Grade', 'Pay band', 'Eligibility', 'Holders', '']} numeric={[5]}
          rows={list.data.data.map(d => [<strong key="t">{d.title}</strong>, d.department.name, <span className="chip" key="g">{d.grade}</span>, band(d), d.eligibility || '—', d.holders,
            orgWide && can('employees', 'edit') ? <div key="b" className="button-row"><button className="icon-button" aria-label={`Edit ${d.title}`} onClick={() => { setError(''); setEditing(d); }}><Pencil size={15} /></button>{can('employees', 'delete') && <button className="icon-button" aria-label={`Deactivate ${d.title}`} onClick={() => deactivate(d)}><Trash2 size={15} /></button>}</div> : null])} />}
    </section>
    {editing && <ModalBox title={current ? `Edit ${current.title}` : 'New designation'} close={() => setEditing(null)}>
      <form className="form-grid" onSubmit={save}>
        <label className="full">Title<input name="title" required defaultValue={current?.title} /></label>
        <label>Department<select name="dept" required defaultValue={current?.department.id ?? dept}>{departments.data?.data.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label>Grade<input name="grade" required maxLength={10} defaultValue={current?.grade} placeholder="L4" /></label>
        {sees('salary') && <><label>Pay band minimum (₹/yr)<input name="min" type="number" min={0} step={10000} defaultValue={current?.payBandMin ?? ''} /></label><label>Pay band maximum (₹/yr)<input name="max" type="number" min={0} step={10000} defaultValue={current?.payBandMax ?? ''} /></label></>}
        <label className="full">Eligibility<input name="eligibility" maxLength={500} defaultValue={current?.eligibility} placeholder="e.g. 5+ years, people management" /></label>
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setEditing(null)}>Cancel</button><button className="button primary" disabled={busy}>Save designation</button></div>
      </form>
    </ModalBox>}
  </>;
}

/* ═════════════ Employee tree ═════════════ */
export function OrgTree() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const tree = useApi<{ data: TreeNode[] }>('/api/org/tree');
  const headcount = useApi<{ data: Headcount[] }>('/api/org/headcount');
  const [view, setView] = useState<'lines' | 'structure'>('lines');
  const structure = useApi<OrgStructure>(view === 'structure' ? '/api/org/structure' : null);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [routeFor, setRouteFor] = useState('');
  const editable = can('employees', 'edit');
  const nodes = tree.data?.data ?? [];
  const byId = new Map(nodes.map(n => [n.id, n]));
  const children = (id: string) => nodes.filter(n => n.managerId === id);
  // Roots: people whose manager is outside the caller's scope (or who have none).
  const roots = nodes.filter(n => !n.managerId || !byId.has(n.managerId));
  const countUnder = (id: string): number => children(id).reduce((n, c) => n + 1 + countUnder(c.id), 0);
  const isBelow = (id: string, ancestor: string) => { let cur = byId.get(id)?.managerId; for (let i = 0; cur && i < 100; i++) { if (cur === ancestor) return true; cur = byId.get(cur)?.managerId; } return false; };
  const valid = (target: string) => Boolean(drag && drag !== target && byId.get(drag)?.managerId !== target && !isBelow(target, drag));

  async function drop(event: DragEvent, target: string) {
    event.preventDefault(); setOver(null);
    if (!drag || !valid(target)) return;
    const who = byId.get(drag)!, to = byId.get(target)!;
    setDrag(null);
    try {
      const r = await api<{ reroutedApprovalSteps: number }>(`/api/employees/${who.id}/manager`, { method: 'PATCH', body: { managerId: to.id } });
      toast(`${who.name} now reports to ${to.name}.${r.reroutedApprovalSteps ? ` ${r.reroutedApprovalSteps} pending request${r.reroutedApprovalSteps === 1 ? '' : 's'} moved to them.` : ''}`);
      tree.reload();
    } catch (err) { toast(errorText(err)); }
  }

  const renderNode = (n: TreeNode): ReactNode => {
    const kids = children(n.id);
    const isOpen = !collapsed.has(n.id);
    return <li key={n.id}>
      <div className={'node' + (over === n.id ? ' drop' : '') + (drag === n.id ? ' dragging' : '')} draggable={editable && Boolean(n.managerId)}
        onDragStart={() => setDrag(n.id)} onDragEnd={() => { setDrag(null); setOver(null); }}
        onDragOver={e => { if (valid(n.id)) { e.preventDefault(); setOver(n.id); } }} onDragLeave={() => setOver(o => (o === n.id ? null : o))} onDrop={e => void drop(e, n.id)}>
        {kids.length ? <button className="node-toggle" aria-label={isOpen ? 'Collapse' : 'Expand'} aria-expanded={isOpen} onClick={() => setCollapsed(c => { const x = new Set(c); if (x.has(n.id)) x.delete(n.id); else x.add(n.id); return x; })}>{isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}</button> : <span style={{ width: 20 }} />}
        <NameTag name={n.name} sub={`${n.designation} · ${n.subDepartment ?? n.department}`} />
        {n.status === 'NOTICE_PERIOD' && <Status tone="warn">Notice</Status>}
        {kids.length > 0 && <span className="count">{countUnder(n.id)} below</span>}
      </div>
      {kids.length > 0 && isOpen && <ul>{kids.map(renderNode)}</ul>}
    </li>;
  };

  return <>
    <PageHeading page={page} actions={<button className="button secondary" onClick={() => window.print()}><Download size={17} /> Export org chart (PDF)</button>} />
    {editable ? <p className="note no-print" style={{ marginBottom: 14 }}><Network size={16} />Drag a person onto their new manager. Their pending approvals move with them.</p> : <ReadOnlyNote module="employees" />}
    <div className="split-grid" style={{ marginTop: 0 }}>
      <section className="card">
        <CardHead title="NevonAI organization" icon={Network} action={<div className="view-toggle no-print" role="group" aria-label="Tree view"><button aria-pressed={view === 'lines'} onClick={() => setView('lines')}>Reporting lines</button><button aria-pressed={view === 'structure'} onClick={() => setView('structure')}>Structure</button></div>} />
        {view === 'lines'
          ? (!tree.data ? <LoadState loading={tree.loading} error={tree.error} onRetry={tree.reload} /> : <div className="tree"><ul>{roots.map(renderNode)}</ul></div>)
          : (!structure.data ? <LoadState loading={structure.loading} error={structure.error} onRetry={structure.reload} /> : <div className="tree"><ul><li><div className="node kind"><span className="tile-icon"><Building2 size={16} /></span><span>{structure.data.company}<small>Company · {structure.data.employees} in your scope</small></span></div><ul>
            {structure.data.departments.map(d => <li key={d.id}><div className="node kind"><span className="tile-icon"><Building2 size={15} /></span><span>{d.name}<small>Department{d.head ? ` · head ${d.head.name}` : ''}</small></span></div><ul>
              {d.posts.map(p => <PostNode key={p.title} post={p} />)}
              {d.subDepartments.filter(s => s.posts.length).map(s => <li key={s.id}><div className="node kind"><span className="tile-icon"><GitBranch size={15} /></span><span>{s.name}<small>Sub-department</small></span></div><ul>{s.posts.map(p => <PostNode key={p.title} post={p} />)}</ul></li>)}
            </ul></li>)}
          </ul></li></ul></div>)}
      </section>
      <div className="stack">
        <section className="card no-print">
          <CardHead title="Approval routing preview" icon={GitBranch} subtitle="Requests follow the tree; an SLA breach escalates one level up" />
          <div className="card-body" style={{ display: 'grid', gap: 10 }}>
            <select aria-label="Employee" value={routeFor} onChange={e => setRouteFor(e.target.value)}><option value="">Choose an employee…</option>{nodes.map(n => <option key={n.id} value={n.id}>{n.name}</option>)}</select>
            {routeFor && <RoutingPreviewView key={routeFor} employeeId={routeFor} />}
          </div>
        </section>
        <section className="card">
          <CardHead title="Headcount by department" icon={Users} />
          {!headcount.data ? <LoadState loading={headcount.loading} error={headcount.error} /> :
            <DataTable head={['Department', 'Posts', 'People', 'Plan']} numeric={[1, 2, 3]} rows={headcount.data.data.map(h => [h.name, h.posts, h.headcount, h.plannedHeadcount ?? '—'])} />}
        </section>
      </div>
    </div>
  </>;
}

function PostNode({ post }: { post: { title: string; grade: string; employees: { id: string; code: string; name: string }[] } }) {
  return <li><div className="node kind"><span className="tile-icon"><Briefcase size={15} /></span><span>{post.title}<small>Post · {post.grade}</small></span></div>
    <ul>{post.employees.map(e => <li key={e.id}><div className="node"><NameTag name={e.name} sub={e.code} /></div></li>)}</ul></li>;
}

/* ═════════════ Onboarding & exit ═════════════ */
export function Lifecycle() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [tab, setTab] = useState<'ONBOARDING' | 'OFFBOARDING' | 'DONE'>('ONBOARDING');
  const list = useApi<{ data: Checklist[] }>(tab === 'DONE' ? '/api/lifecycle?status=COMPLETED' : `/api/lifecycle?kind=${tab}`);
  const [starting, setStarting] = useState(false);
  const { error, run } = useSubmit();
  const toggle = (c: Checklist, taskId: string, done: boolean) => run(async () => { await api(`/api/lifecycle/${c.id}/tasks/${taskId}`, { method: 'PATCH', body: { done } }); list.reload(); });
  const cancel = (c: Checklist) => { if (window.confirm(`Cancel the checklist for ${c.personName}?`)) void run(async () => { await api(`/api/lifecycle/${c.id}/cancel`, { method: 'POST' }); toast('Checklist cancelled.'); list.reload(); }); };

  return <>
    <PageHeading page={page} actions={can('employees', 'create') && tab !== 'DONE' && <button className="button primary" onClick={() => setStarting(true)}><Plus size={17} /> Start {tab === 'ONBOARDING' ? 'onboarding' : 'offboarding'}</button>} />
    <Tabs label="Lifecycle" value={tab} onChange={setTab} tabs={[{ id: 'ONBOARDING', label: 'Onboarding' }, { id: 'OFFBOARDING', label: 'Offboarding' }, { id: 'DONE', label: 'Completed' }]} />
    {error && <p className="message error" role="alert" style={{ marginBottom: 14 }}>{error}</p>}
    {!list.data ? <section className="card"><LoadState loading={list.loading} error={list.error} onRetry={list.reload} /></section> : !list.data.data.length ? <section className="card"><Empty icon={UserCheck}>Nothing here.</Empty></section> :
      <div className="three-grid" style={{ marginTop: 0 }}>{list.data.data.map(c => <section className="card" key={c.id}>
        <CardHead title={c.personName} icon={c.kind === 'ONBOARDING' ? UserCheck : UserMinus} subtitle={`${c.title} · ${c.kind === 'ONBOARDING' ? 'joins' : 'last day'} ${dateText(c.keyDate)}`}
          action={c.status === 'OPEN' && can('employees', 'edit') ? <button className="icon-button" aria-label="Cancel checklist" onClick={() => cancel(c)}><Trash2 size={15} /></button> : <Status>{c.status === 'COMPLETED' ? 'Completed' : 'Cancelled'}</Status>} />
        <div className="card-body">
          <Progress value={c.progress.total ? c.progress.done / c.progress.total * 100 : 0} tone={c.progress.done === c.progress.total ? 'ok' : undefined} label="Checklist progress" />
          <div style={{ display: 'grid', gap: 2, marginTop: 10 }}>{c.tasks.map(t => <label key={t.id} className="radio-row" style={{ marginTop: 0, border: 0, padding: '6px 2px' }} title={t.doneBy ? `Done by ${t.doneBy}` : undefined}>
            <input type="checkbox" className="check" checked={t.done} disabled={!can('employees', 'edit') || c.status === 'CANCELLED'} onChange={e => void toggle(c, t.id, e.target.checked)} />
            <span style={{ flex: 1, textDecoration: t.done ? 'line-through' : undefined, color: t.done ? 'var(--muted)' : undefined }}>{t.label}</span><span className="chip">{t.owner}</span>
          </label>)}</div>
        </div>
      </section>)}</div>}
    {starting && tab !== 'DONE' && <StartChecklist kind={tab} close={() => setStarting(false)} onStarted={() => { setStarting(false); list.reload(); toast('Checklist started.'); }} />}
  </>;
}

function StartChecklist({ kind, close, onStarted }: { kind: 'ONBOARDING' | 'OFFBOARDING'; close: () => void; onStarted: () => void }) {
  const templates = useApi<{ data: ChecklistTemplate[] }>(`/api/lifecycle/templates?kind=${kind}`);
  const people = useApi<{ data: TreeNode[] }>('/api/org/tree');
  const [employeeId, setEmployeeId] = useState('');
  const { error, busy, run } = useSubmit();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    void run(async () => {
      await api('/api/lifecycle', { body: { kind, templateId: String(f.get('template')), employeeId: employeeId || undefined, personName: employeeId ? undefined : String(f.get('person') || ''), title: String(f.get('title') || '') || undefined, keyDate: String(f.get('date')) } });
      onStarted();
    });
  }
  return <ModalBox title={kind === 'ONBOARDING' ? 'Start onboarding' : 'Start offboarding'} close={close}>
    <form className="form-grid" onSubmit={submit}>
      <label className="full">Template<select name="template" required>{templates.data?.data.map(t => <option key={t.id} value={t.id}>{t.name} ({t.tasks.length} tasks)</option>)}</select></label>
      <label className="full">Employee<select value={employeeId} onChange={e => setEmployeeId(e.target.value)}>{kind === 'ONBOARDING' && <option value="">A joiner without a record yet</option>}{kind === 'OFFBOARDING' && <option value="">Choose…</option>}{people.data?.data.map(p => <option key={p.id} value={p.id}>{p.name} · {p.designation}</option>)}</select></label>
      {!employeeId && <><label>Joiner’s name<input name="person" required={kind === 'ONBOARDING'} maxLength={120} /></label><label>Role & team<input name="title" maxLength={160} placeholder="e.g. Software Engineer · Platform" /></label></>}
      <label>{kind === 'ONBOARDING' ? 'Joining date' : 'Last working day'}<input name="date" type="date" required defaultValue={todayIST()} /></label>
      {error && <p className="message error full" role="alert">{error}</p>}
      <div className="form-actions full"><button type="button" className="button secondary" onClick={close}>Cancel</button><button className="button primary" disabled={busy}>Start</button></div>
    </form>
  </ModalBox>;
}

/* ═════════════ Assets ═════════════ */
export function Assets() {
  const page = useCurrentPage();
  const { can, toast } = useHrms();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const qs = new URLSearchParams({ ...(type ? { type } : {}), ...(status ? { status } : {}), ...(search ? { search } : {}) }).toString();
  const list = useApi<AssetList>(`/api/assets${qs ? `?${qs}` : ''}`);
  const people = useApi<{ data: TreeNode[] }>(can('employees', 'edit') ? '/api/org/tree' : null);
  const [modal, setModal] = useState<{ kind: 'assign' | 'return' | 'edit' | 'history'; asset: AssetItem | null } | null>(null);
  const history = useApi<{ data: { employee: { code: string; name: string }; assignedOn: string; returnedOn: string | null; conditionOnReturn: string | null }[] }>(modal?.kind === 'history' && modal.asset ? `/api/assets/${modal.asset.id}` : null);
  const { error, busy, run, setError } = useSubmit();
  const open = (kind: 'assign' | 'return' | 'edit' | 'history', asset: AssetItem | null) => { setError(''); setModal({ kind, asset }); };
  const t = list.data?.totals;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const a = modal!.asset;
    void run(async () => {
      if (modal!.kind === 'assign') await api(`/api/assets/${a!.id}/assign`, { body: { employeeId: String(f.get('employee')), assignedOn: String(f.get('date')) } });
      if (modal!.kind === 'return') await api(`/api/assets/${a!.id}/return`, { body: { condition: String(f.get('condition')), returnedOn: String(f.get('date')) } });
      if (modal!.kind === 'edit') {
        const body = { tag: a ? undefined : String(f.get('tag')), type: String(f.get('type')), model: String(f.get('model')), serialNo: String(f.get('serial') || '') || null, condition: String(f.get('condition')), notes: String(f.get('notes') ?? ''), retired: f.get('retired') === 'on' };
        if (a) await api(`/api/assets/${a.id}`, { method: 'PATCH', body }); else await api('/api/assets', { body });
      }
      toast({ assign: 'Asset allocated.', return: 'Asset returned to stock.', edit: 'Asset saved.', history: '' }[modal!.kind]);
      setModal(null); list.reload();
    });
  }

  return <>
    <PageHeading page={page} actions={can('employees', 'create') && <button className="button primary" onClick={() => open('edit', null)}><Plus size={17} /> Add asset</button>} />
    <Stats items={[{ label: 'Assets', value: t?.total ?? '—', icon: Laptop }, { label: 'Allocated', value: t?.allocated ?? '—' }, { label: 'In stock', value: t?.inStock ?? '—' }, { label: 'Return due', value: t?.returnDue ?? '—', hint: 'From people serving notice', trend: t?.returnDue ? 'down' : undefined }]} />
    <section className="card">
      <CardHead title="Asset register" icon={Laptop} action={<div className="button-row">
        <label className="input-search" style={{ minWidth: 180 }}><Search size={16} /><input aria-label="Search assets" placeholder="Tag or model" value={search} onChange={e => setSearch(e.target.value)} /></label>
        <select aria-label="Type" value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{list.data?.types.map(x => <option key={x}>{x}</option>)}</select>
        <select aria-label="Status" value={status} onChange={e => setStatus(e.target.value)}><option value="">Any status</option>{(['ALLOCATED', 'IN_STOCK', 'RETURN_DUE', 'RETIRED'] as const).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}</select>
      </div>} />
      {!list.data ? <LoadState loading={list.loading} error={list.error} onRetry={list.reload} /> :
        <DataTable head={['Tag', 'Type', 'Model', 'Held by', 'Since', 'Status', '']} empty="No assets match."
          rows={list.data.data.map(a => [<strong key="t">{a.tag}</strong>, a.type, a.model, a.holder ? <NameTag key="h" name={a.holder.name} sub={a.holder.code} /> : <span className="muted">—</span>, a.holder ? dateText(a.holder.since) : '—',
            <Status key="s" tone={a.status === 'RETURN_DUE' ? 'bad' : a.status === 'IN_STOCK' ? 'info' : a.status === 'RETIRED' ? undefined : 'ok'}>{STATUS_LABEL[a.status]}</Status>,
            <div key="b" className="button-row">
              <button className="icon-button" aria-label={`History of ${a.tag}`} onClick={() => open('history', a)}><History size={15} /></button>
              {can('employees', 'edit') && a.status === 'IN_STOCK' && <button className="button small secondary" onClick={() => open('assign', a)}>Allocate</button>}
              {can('employees', 'edit') && a.holder && <button className="button small secondary" onClick={() => open('return', a)}>Mark returned</button>}
              {can('employees', 'edit') && <button className="icon-button" aria-label={`Edit ${a.tag}`} onClick={() => open('edit', a)}><Pencil size={15} /></button>}
            </div>])} />}
    </section>
    {modal && modal.kind !== 'history' && <ModalBox title={{ assign: `Allocate ${modal.asset?.tag}`, return: `Return ${modal.asset?.tag}`, edit: modal.asset ? `Edit ${modal.asset.tag}` : 'New asset' }[modal.kind]} close={() => setModal(null)}>
      <form className="form-grid" onSubmit={submit}>
        {modal.kind === 'assign' && <><label className="full">Employee<select name="employee" required><option value="">Choose…</option>{people.data?.data.filter(p => p.status !== 'EXITED').map(p => <option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}</select></label><label>Issued on<input name="date" type="date" defaultValue={todayIST()} required /></label></>}
        {modal.kind === 'return' && <><p className="full small">From {modal.asset?.holder?.name}</p><label>Condition<select name="condition"><option>Good</option><option>Fair</option><option>Damaged</option><option>Lost</option></select></label><label>Returned on<input name="date" type="date" defaultValue={todayIST()} required /></label></>}
        {modal.kind === 'edit' && <>
          {!modal.asset && <label>Asset tag<input name="tag" required placeholder="LAP-0461" /></label>}
          <label>Type<input name="type" required defaultValue={modal.asset?.type} list="asset-types" /></label><datalist id="asset-types">{list.data?.types.map(x => <option key={x} value={x} />)}</datalist>
          <label className="full">Model<input name="model" required defaultValue={modal.asset?.model} /></label>
          <label>Serial number<input name="serial" defaultValue={modal.asset?.serialNo ?? ''} /></label>
          <label>Condition<input name="condition" defaultValue={modal.asset?.condition ?? 'Good'} /></label>
          <label className="full">Notes<input name="notes" defaultValue={modal.asset?.notes} /></label>
          {modal.asset && <label className="full"><span className="switch"><input type="checkbox" name="retired" defaultChecked={modal.asset.status === 'RETIRED'} /><i />Retired (no longer in use)</span></label>}
        </>}
        {error && <p className="message error full" role="alert">{error}</p>}
        <div className="form-actions full"><button type="button" className="button secondary" onClick={() => setModal(null)}>Cancel</button><button className="button primary" disabled={busy}>Save</button></div>
      </form>
    </ModalBox>}
    {modal?.kind === 'history' && <ModalBox title={`${modal.asset?.tag} history`} close={() => setModal(null)}>
      {!history.data ? <LoadState loading={history.loading} error={history.error} /> : history.data.data.length ? <ol className="timeline" style={{ padding: 0 }}>{history.data.data.map((h, i) => <li key={i}><strong>{h.employee.name} ({h.employee.code})</strong><small>{dateText(h.assignedOn)} – {h.returnedOn ? `${dateText(h.returnedOn)} · returned ${h.conditionOnReturn?.toLowerCase() ?? ''}` : 'now'}</small></li>)}</ol> : <p className="muted">Never allocated.</p>}
    </ModalBox>}
  </>;
}
