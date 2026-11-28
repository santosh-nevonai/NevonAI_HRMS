'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { useRouter } from 'next/navigation';
import { pathFor } from '@/config/navigation';
import type { PageId } from '@/config/navigation';
import { defaultFieldAccess, defaultMatrix } from '@/constants/rbac';
import { useTheme } from '@/hooks/use-theme';
import type { ThemePreference } from '@/hooks/use-theme';
import { api, ApiError } from '@/lib/api-client';
import { nowStamp } from '@/lib/utils';
import { initialDemoState, loadDemoState, saveDemoState } from '@/stores/demo-store';
import type { DemoState } from '@/stores/demo-store';
import type { AuditEntry } from '@/types/hrms';
import type { Action, FieldAccess, Grant, Matrix, ModuleKey, Role, Scope, SensitiveField } from '@/types/rbac';

/** GET /api/auth/session */
export type SessionInfo = {
  user: { id: string; email: string; name: string };
  role: { key: string; name: Role };
  employee: { id: string; code: string; name: string; workEmail: string; designation: string; department: string } | null;
  permissions: Partial<Record<ModuleKey, Grant>>;
  fieldAccess: Record<SensitiveField, boolean>;
};
export type SessionStatus = 'loading' | 'signed-in' | 'signed-out';

export type Ctx = {
  /** The role the UI is rendering for: the user's own role, or a Super Admin's preview. */
  role: Role;
  /** Super Admins can preview the UI as another role. Display only — the API always enforces the real role. */
  setRole: (role: Role) => void;
  canPreviewRoles: boolean;
  previewing: boolean;
  can: (module: ModuleKey, action: Action) => boolean;
  scope: (module: ModuleKey) => Scope;
  sees: (field: SensitiveField) => boolean;
  toast: (message: string) => void;
  toastMessage: string;
  go: (page: PageId) => void;
  audit: (action: string, target: string, detail: string) => void;
  auditLog: AuditEntry[];
  matrix: Matrix; setMatrix: Dispatch<SetStateAction<Matrix>>;
  fields: FieldAccess; setFields: Dispatch<SetStateAction<FieldAccess>>;
  theme: ThemePreference; setTheme: (theme: ThemePreference) => void;
  demoState: DemoState; setDemoState: Dispatch<SetStateAction<DemoState>>;
  hydrated: boolean;
  session: SessionInfo | null;
  sessionStatus: SessionStatus;
  refreshSession: () => Promise<SessionInfo | null>;
  /** Call after a successful POST /api/auth/login: loads the session and goes to ?next= or the dashboard. */
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
};

export const HrmsContext = createContext<Ctx | null>(null);

export function useHrms() {
  const ctx = useContext(HrmsContext);
  if (!ctx) throw new Error('useHrms must be used inside <HrmsProvider>');
  return ctx;
}

/** Same-site path from ?next=, so a crafted link can't redirect off the site. */
function nextPath() {
  const next = new URLSearchParams(window.location.search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
}

export function HrmsProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const { preference: theme, setTheme } = useTheme();
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [sessionStatus, setSessionStatus] = useState<SessionStatus>('loading');
  const [previewRole, setPreviewRole] = useState<Role | null>(null);
  const [matrix, setMatrix] = useState<Matrix>(defaultMatrix);
  const [fields, setFields] = useState<FieldAccess>(defaultFieldAccess);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>([]);
  const [toastMessage, setToastMessage] = useState('');
  const [demoState, setDemoState] = useState<DemoState>(initialDemoState);
  const [hydrated, setHydrated] = useState(false);

  const refreshSession = useCallback(async () => {
    try {
      const info = await api<SessionInfo>('/api/auth/session');
      setSession(info);
      // The server's permissions for this role win over the built-in defaults.
      setMatrix(m => ({ ...m, [info.role.name]: info.permissions }));
      setFields(f => ({ ...f, [info.role.name]: info.fieldAccess }));
      setSessionStatus('signed-in');
      return info;
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) console.error('Could not load session', error);
      setSession(null);
      setSessionStatus('signed-out');
      return null;
    }
  }, []);

  // Load the server session and browser-stored demo data once, after hydration.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDemoState(loadDemoState());
      setHydrated(true);
      void refreshSession();
    }, 0);
    return () => clearTimeout(timer);
  }, [refreshSession]);
  useEffect(() => { if (hydrated) saveDemoState(demoState); }, [hydrated, demoState]);
  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(''), 3600);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  const canPreviewRoles = session?.role.key === 'SUPER_ADMIN';
  const role: Role = (canPreviewRoles && previewRole) || session?.role.name || 'Employee (ESS)';
  const grant = useCallback((module: ModuleKey) => matrix[role]?.[module], [matrix, role]);
  const can = useCallback((module: ModuleKey, action: Action) => Boolean(grant(module)?.actions.includes(action)), [grant]);
  const audit = useCallback((action: string, target: string, detail: string) =>
    setAuditLog(log => [{ at: nowStamp(), actor: session?.user.name ?? 'Unknown', role, action, target, detail }, ...log]), [role, session]);
  const go = useCallback((page: PageId) => router.push(pathFor(page)), [router]);
  const setRole = useCallback((next: Role) => setPreviewRole(next === session?.role.name ? null : next), [session]);
  const signIn = useCallback(async () => {
    await refreshSession();
    router.push(nextPath());
    router.refresh();
  }, [refreshSession, router]);
  const signOut = useCallback(async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (error) { console.error('Logout failed', error); }
    setSession(null); setSessionStatus('signed-out'); setPreviewRole(null); setToastMessage('');
    router.push('/login');
    router.refresh();
  }, [router]);

  const value = useMemo<Ctx>(() => ({
    role, setRole, canPreviewRoles, previewing: Boolean(canPreviewRoles && previewRole && previewRole !== session?.role.name),
    can, scope: m => grant(m)?.scope ?? 'Self', sees: f => Boolean(fields[role]?.[f]),
    toast: setToastMessage, toastMessage, go, audit, auditLog, matrix, setMatrix, fields, setFields, theme, setTheme,
    demoState, setDemoState, hydrated, session, sessionStatus, refreshSession, signIn, signOut,
  }), [role, setRole, canPreviewRoles, previewRole, session, can, grant, fields, toastMessage, go, audit, auditLog, matrix, theme, setTheme, demoState, hydrated, sessionStatus, refreshSession, signIn, signOut]);

  return <HrmsContext.Provider value={value}>{children}</HrmsContext.Provider>;
}
