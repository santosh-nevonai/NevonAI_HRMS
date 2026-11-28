/* Browser-only demo data for features not yet on the API (birthday wishes, until Engagement in Phase 3). */

export type DemoState = { wishes: string[] };
export const initialDemoState: DemoState = { wishes: [] };

const STATE_KEY = 'nevon-hrms-ui-v4';

export function loadDemoState(): DemoState {
  try { const saved = localStorage.getItem(STATE_KEY); if (saved) return { ...initialDemoState, ...JSON.parse(saved) }; } catch {}
  return initialDemoState;
}
export function saveDemoState(state: DemoState) {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {}
}
