'use client';

import { useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowRight, Bell, Building2, Check, Clock3, Lock, Palette, Plug, Plus, RotateCcw, ShieldCheck, Users, Workflow } from 'lucide-react';
import { workflows as workflowSeed } from '@/constants/hrms-data';
import { actions, defaultFieldAccess, defaultMatrix, fieldLabels, modules, roles, scopes } from '@/constants/rbac';
import type { Action, Role, Scope, SensitiveField } from '@/types/rbac';
import { CardHead, DataTable, Status, Switch, Tabs } from '@/components/ui';
import { PageHeading } from '@/components/layout/page-heading';
import { themeOptions } from '@/components/shared/theme-switch';
import { useHrms } from '@/providers/hrms-provider';
import { useCurrentPage } from '@/hooks/use-current-page';
import { useApi } from '@/hooks/use-api';
import { LoadState } from '@/components/shared/load-state';
import { api, errorMessage } from '@/lib/api-client';
import type { CompanyProfile } from '@/types/company';

/* ═════════════ Administration ═════════════ */
export function RolesPermissions() {
  const page = useCurrentPage();
  const { matrix, setMatrix, fields, setFields, toast, audit, role: myRole } = useHrms();
  const [role, setRole] = useState<Role>('HR Executive');
  const grants = matrix[role];
  const locked = (module: string) => modules.find(m => m.key === module)?.locked || (role === 'Super Admin' && module === 'admin');

  function toggle(module: typeof modules[number]['key'], action: Action, on: boolean) {
    setMatrix(m => {
      const current = m[role][module] ?? { actions: [], scope: 'Self' as Scope };
      let next = on ? [...new Set([...current.actions, action])] : current.actions.filter(a => a !== action);
      if (on && action !== 'view') next = [...new Set<Action>(['view', ...next])];
      if (!on && action === 'view') next = [];
      const roleGrants = { ...m[role] };
      if (next.length) roleGrants[module] = { ...current, actions: next }; else delete roleGrants[module];
      return { ...m, [role]: roleGrants };
    });
    audit('Changed permission', `Role · ${role}`, `${modules.find(m => m.key === module)?.label}: ${on ? '+' : '−'}${action}`);
  }
  function setScope(module: typeof modules[number]['key'], scope: Scope) {
    setMatrix(m => ({ ...m, [role]: { ...m[role], [module]: { ...m[role][module]!, scope } } }));
    audit('Changed scope', `Role · ${role}`, `${modules.find(m => m.key === module)?.label}: ${scope}`);
  }
  function setField(field: SensitiveField, on: boolean) {
    setFields(f => ({ ...f, [role]: { ...f[role], [field]: on } }));
    audit('Changed field access', `Role · ${role}`, `${fieldLabels[field]}: ${on ? 'visible' : 'hidden'}`);
  }

  return <>
    <PageHeading page={page} actions={<button className="button secondary" onClick={() => { setMatrix(defaultMatrix); setFields(defaultFieldAccess); toast('All roles reset to the default matrix.'); }}><RotateCcw size={16} /> Reset to defaults</button>} />
    <p className="note" style={{ marginBottom: 14 }}><ShieldCheck size={16} />Changes apply immediately. Use “View as role” in the account menu (you are viewing as {myRole}) to see the effect on navigation, actions and masked fields.</p>
    <div className="split-grid" style={{ marginTop: 0, gridTemplateColumns: 'minmax(220px,300px) minmax(0,1fr)' }}>
      <section className="card"><CardHead title="Roles" icon={Users} />
        <div className="modal-list" style={{ padding: 8, marginTop: 0, maxHeight: 'none' }}>{roles.map(r => <button key={r.role} onClick={() => setRole(r.role)} style={role === r.role ? { borderColor: 'var(--primary)', background: 'var(--tile)' } : undefined}>
          <span style={{ display: 'grid', gap: 3 }}><strong style={{ fontSize: 14 }}>{r.role}</strong><span className="muted" style={{ fontSize: 12, lineHeight: 1.35 }}>{r.summary}</span></span>
        </button>)}</div></section>
      <div className="stack">
        <section className="card"><CardHead title={`${role} · module & action access`} icon={ShieldCheck} subtitle="Data scope limits which records each module shows" />
          <div className="table-scroll"><table className="matrix">
            <thead><tr><th>Module</th>{actions.map(a => <th key={a} style={{ textTransform: 'capitalize' }}>{a}</th>)}<th>Data scope</th></tr></thead>
            <tbody>{modules.map(m => {
              const grant = grants[m.key];
              return <tr key={m.key}><td><strong>{m.label}</strong>{locked(m.key) && <Lock size={12} style={{ marginLeft: 6, color: 'var(--muted)' }} />}</td>
                {actions.map(a => <td key={a}><input type="checkbox" className="check" aria-label={`${m.label} ${a}`} checked={Boolean(grant?.actions.includes(a))} disabled={Boolean(locked(m.key))} onChange={e => toggle(m.key, a, e.target.checked)} /></td>)}
                <td>{grant ? <select aria-label={`${m.label} scope`} value={grant.scope} disabled={Boolean(locked(m.key))} onChange={e => setScope(m.key, e.target.value as Scope)}>{scopes.map(s => <option key={s}>{s}</option>)}</select> : <span className="muted small">No access</span>}</td></tr>;
            })}</tbody>
          </table></div></section>
        <section className="card"><CardHead title="Field-level restrictions" icon={Lock} subtitle="Sensitive fields are masked unless enabled" />
          {(Object.keys(fieldLabels) as SensitiveField[]).map(f => <div className="setting-row" key={f}><div><strong>{fieldLabels[f]}</strong><small>Shown in employee profiles, payroll, reports and exports</small></div>
            <Switch checked={fields[role][f]} onChange={on => setField(f, on)} label={<span className="sr-only">{fieldLabels[f]}</span>} /></div>)}
        </section>
      </div>
    </div>
  </>;
}

export function Workflows() {
  const page = useCurrentPage();
  const { toast, audit } = useHrms();
  const [list, setList] = useState(workflowSeed);
  const update = (i: number, patch: Partial<typeof workflowSeed[number]>) => setList(l => l.map((w, j) => j === i ? { ...w, ...patch } : w));
  return <>
    <PageHeading page={page} actions={<button className="button primary" onClick={() => { audit('Updated', 'Approval workflows', `${list.length} workflows`); toast('Workflow configuration saved.'); }}>Save changes</button>} />
    <div className="stack">{list.map((w, i) => <section className="card" key={w.name}>
      <CardHead title={w.name} icon={Workflow} subtitle={`Trigger: ${w.trigger}`} />
      <div className="card-body" style={{ display: 'grid', gap: 12 }}>
        <div className="chain">{w.levels.map((l, j) => <span key={l} style={{ display: 'contents' }}>{j > 0 && <ArrowRight size={14} />}<span className="chain-step current">{j + 1}. {l}</span></span>)}
          <button className="button small ghost" onClick={() => update(i, { levels: [...w.levels, 'HR Admin'] })}><Plus size={14} /> Level</button>
          {w.levels.length > 1 && <button className="button small ghost" onClick={() => update(i, { levels: w.levels.slice(0, -1) })}>Remove last</button>}</div>
        <div className="button-row" style={{ gap: 18 }}>
          <label className="field" style={{ gridTemplateColumns: 'auto 90px', alignItems: 'center', display: 'grid', gap: 8 }}><span><Clock3 size={14} style={{ verticalAlign: -2 }} /> SLA (hours)</span><input type="number" min={4} max={240} value={w.sla} onChange={e => update(i, { sla: Number(e.target.value) })} /></label>
          <Switch checked={w.escalate} onChange={on => update(i, { escalate: on })} label="Escalate to next node in the employee tree on SLA breach" />
        </div>
      </div></section>)}</div>
  </>;
}

/** Employer details printed on payslips and statements (GET/PATCH /api/company). */
function CompanyProfileCard() {
  const { can, toast } = useHrms();
  const profile = useApi<CompanyProfile>('/api/company');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const editable = can('admin', 'edit');
  const c = profile.data;
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const text = (k: string) => String(f.get(k) ?? '').trim();
    const body = {
      legalName: text('legalName'), shortName: text('shortName'), addressLine1: text('addressLine1'), addressLine2: text('addressLine2') || null,
      city: text('city'), state: text('state'), postalCode: text('postalCode'), pan: text('pan') || null, tan: text('tan') || null,
      pfEstablishment: text('pfEstablishment') || null, esiEmployerCode: text('esiEmployerCode') || null, financialYearStart: Number(f.get('financialYearStart')),
    };
    setBusy(true); setError('');
    try { await api('/api/company', { method: 'PATCH', body }); toast('Company profile saved. New payslips and PDFs use these details.'); profile.reload(); }
    catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  }
  return <section className="card"><CardHead title="Company profile" icon={Building2} subtitle="Printed on payslips and statements" />
    {!c ? <LoadState loading={profile.loading} error={profile.error} onRetry={profile.reload} /> :
      <form className="card-body form-grid" onSubmit={save} key={c.updatedAt ?? 'default'}>
        <fieldset disabled={!editable || busy} style={{ display: 'contents' }}>
          <label>Legal name<input name="legalName" required minLength={2} maxLength={160} defaultValue={c.legalName} /></label>
          <label>Short name<input name="shortName" required minLength={2} maxLength={60} defaultValue={c.shortName} /></label>
          <label className="full">Address line 1<input name="addressLine1" required minLength={3} maxLength={160} defaultValue={c.addressLine1} /></label>
          <label className="full">Address line 2 <span className="muted small">(optional)</span><input name="addressLine2" maxLength={160} defaultValue={c.addressLine2 ?? ''} /></label>
          <label>City<input name="city" required defaultValue={c.city} /></label>
          <label>State<input name="state" required defaultValue={c.state} /></label>
          <label>PIN code<input name="postalCode" required inputMode="numeric" pattern="\d{6}" maxLength={6} defaultValue={c.postalCode} /></label>
          <label>Financial year<select name="financialYearStart" defaultValue={String(c.financialYearStart)}><option value="4">April – March</option><option value="1">January – December</option></select></label>
          <label>Company PAN<input name="pan" maxLength={10} defaultValue={c.pan ?? ''} placeholder="AAACN1234F" /></label>
          <label>TAN<input name="tan" maxLength={10} defaultValue={c.tan ?? ''} placeholder="BLRN01234E" /></label>
          <label>PF establishment code<input name="pfEstablishment" maxLength={30} defaultValue={c.pfEstablishment ?? ''} placeholder="KN/BNG/0012345" /></label>
          <label>ESI employer code<input name="esiEmployerCode" inputMode="numeric" maxLength={17} defaultValue={c.esiEmployerCode ?? ''} placeholder="17 digits" /></label>
        </fieldset>
        <p className="muted small full">Time zone: Asia/Kolkata (IST) · Week off: Saturday & Sunday · Payroll country: India. These are fixed in Phase 1.{!c.saved && ' Showing the built-in defaults until you save.'}</p>
        {error && <p className="note warn full" role="alert">{error}</p>}
        {editable ? <div className="form-actions full"><button className="button primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>
          : <p className="note full"><Lock size={16} />Only roles with Administration edit access can change these details.</p>}
      </form>}
  </section>;
}

export function Settings() {
  const page = useCurrentPage();
  const { theme, setTheme, toast } = useHrms();
  const [tab, setTab] = useState<'appearance' | 'company' | 'notifications' | 'integrations'>('appearance');
  const [prefs, setPrefs] = useState({ email: true, sms: false, digest: true, sla: true });
  return <>
    <PageHeading page={page} />
    <Tabs label="Settings" value={tab} onChange={setTab} tabs={[{ id: 'appearance', label: 'Appearance' }, { id: 'company', label: 'Company' } /* Phase 3–4: , { id: 'notifications', label: 'Notifications' }, { id: 'integrations', label: 'Integrations' } */]} />
    {tab === 'appearance' && <section className="card"><CardHead title="Theme" icon={Palette} subtitle="Saved in this browser. “System” follows your device setting and switches automatically." />
      <div className="theme-cards">{themeOptions.map(({ id, label, icon: Icon }) => <button key={id} className="theme-card" aria-pressed={theme === id} onClick={() => setTheme(id)}>
        <span className={'theme-preview tp-' + id}><i /><b><span /><span /><span style={{ width: '60%' }} /></b></span>
        <strong><Icon size={15} />{label}{theme === id && <Check size={15} style={{ marginLeft: 'auto', color: 'var(--blue)' }} />}</strong>
      </button>)}</div></section>}
    {tab === 'company' && <CompanyProfileCard />}
    {/* Phase 3 (notification settings) and Phase 4 (integrations): hidden for the Phase 1 deployment.
    {tab === 'notifications' && <section className="card"><CardHead title="Notification channels" icon={Bell} />
      {([['email', 'Email notifications', 'Approvals, payslips and announcements'], ['sms', 'SMS alerts', 'Only for SLA breaches and payroll release'], ['digest', 'Daily digest for managers', 'Summary of pending approvals at 9:00 AM'], ['sla', 'Escalation alerts', 'Notify the next approver when an SLA is breached']] as const).map(([k, label, hint]) =>
        <div className="setting-row" key={k}><div><strong>{label}</strong><small>{hint}</small></div><Switch checked={prefs[k]} onChange={on => setPrefs(p => ({ ...p, [k]: on }))} label={<span className="sr-only">{label}</span>} /></div>)}
    </section>}
    {tab === 'integrations' && <section className="card"><CardHead title="Integrations" icon={Plug} />
      <DataTable head={['Integration', 'Purpose', 'Status', '']} rows={[
        ['Biometric devices (Pune, Bengaluru)', 'Attendance punches', 'Connected'], ['Email (SMTP)', 'Notifications & payslips', 'Connected'],
        ['SMS gateway', 'Escalation alerts', 'Not started'], ['Payroll filing (one system in scope)', 'PF / ESI / TDS filings', 'Pending'],
      ].map(([n, p, s]) => [<strong key="n">{n}</strong>, p, <Status key="s">{s}</Status>, <button key="b" className="button small secondary" onClick={() => toast(`${n}: configuration is simulated.`)}>Configure</button>])} />
    </section>}
    */}
  </>;
}

