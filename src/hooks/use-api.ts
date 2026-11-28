'use client';

import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api-client';

type State<T> = { data: T | undefined; error: string | null; loading: boolean };

/** GETs a JSON endpoint on mount (and whenever `path` changes); `reload()` fetches it again. Pass null to skip. */
export function useApi<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ data: undefined, error: null, loading: Boolean(path) });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    api<T>(path)
      .then(data => { if (!cancelled) setState({ data, error: null, loading: false }); })
      .catch((error: Error) => { if (!cancelled) setState(s => ({ ...s, error: error.message, loading: false })); });
    return () => { cancelled = true; };
  }, [path, version]);

  const reload = useCallback(() => setVersion(v => v + 1), []);
  return { ...state, reload };
}
