"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiFetch, errorMessage } from "./api";

/** Small data-loading hook: { data, meta, loading, error, reload }. Ignores stale responses. */
export function useApiQuery<T, M = undefined>(url: string | null) {
  const [state, setState] = useState<{ data: T | null; meta: M | null; loading: boolean; error: string | null }>({
    data: null,
    meta: null,
    loading: Boolean(url),
    error: null,
  });
  const seq = useRef(0);

  const load = useCallback(async () => {
    if (!url) return;
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await apiFetch<T, M>(url);
      if (id === seq.current) setState({ data: res.data, meta: res.meta, loading: false, error: null });
    } catch (err) {
      if (id === seq.current) setState((s) => ({ ...s, loading: false, error: errorMessage(err) }));
    }
  }, [url]);

  useEffect(() => {
    void load();
  }, [load]);

  return { ...state, reload: load };
}
