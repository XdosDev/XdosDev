import { useCallback, useEffect, useState } from "react";
import type { PageMeta, Service } from "@shared/api-types";
import { apiGet } from "@/lib/api";

/** Loads one page of services with loading, error and retry state. */
export function useServices(page: number, pageSize: number) {
  const [services, setServices] = useState<Service[] | null>(null);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    apiGet<Service[], PageMeta>(`/api/services?page=${page}&pageSize=${pageSize}`, ctrl.signal)
      .then((res) => {
        setServices(res.data);
        setMeta(res.meta ?? null);
        setError(null);
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setError(err.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [page, pageSize, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);
  return { services, meta, error, loading, retry };
}
