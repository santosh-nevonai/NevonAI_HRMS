'use client';

export function Tabs<T extends string>({ tabs, value, onChange, label }: { tabs: { id: T; label: string; count?: number }[]; value: T; onChange: (id: T) => void; label: string }) {
  return <div className="tabs" role="tablist" aria-label={label}>
    {tabs.map(tab => <button key={tab.id} role="tab" aria-selected={value === tab.id} onClick={() => onChange(tab.id)}>
      {tab.label}{tab.count !== undefined && <span className="count">{tab.count}</span>}
    </button>)}
  </div>;
}
