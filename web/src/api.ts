import { useEffect, useState } from "react";
import type { PolicyId, Scenario, Visit } from "./sim/types";
import { staticRequest } from "./staticApi";

export const SEED = 0;

export interface Metrics {
  totalRequests: number;
  fullyServed: number;
  completionRate: number;
  avgWaitSlots: number;
  totalIdleSlots: number;
  totalEnergyKwh: number;
  totalPenaltyPoints: number;
  urgentAvgUtility: number;
  flexibleAvgUtility: number;
}

export interface Outlook {
  scenario: Scenario;
  waitSlotsSaved: number;
  completionGain: number;
  idleSlotsSaved: number;
  urgentUtilityChange: number;
  flexibleUtilityChange: number;
}

export interface Overview {
  metrics: Metrics;
  scenarioOutlook: Outlook[];
}

export interface SessionPage {
  items: Visit[];
  total: number;
  page: number;
  pages: number;
}

export const overviewUrl = (scenario: Scenario, policy: PolicyId, seed = SEED) =>
  `/api/overview?scenario=${scenario}&policy=${policy}&seed=${seed}`;

export function sessionsUrl(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  return `/api/sessions?${query}`;
}

interface State<T> {
  url: string | null;
  data: T | null;
  error: string | null;
}

/** True in the static build (`npm run build:static`), which has no backend. */
const STATIC = import.meta.env.VITE_STATIC_DATA === "1";

function request<T>(url: string, signal: AbortSignal): Promise<T> {
  if (STATIC) {
    return staticRequest<T>(url).then((data) => {
      if (signal.aborted) throw new DOMException("Superseded", "AbortError");
      return data;
    });
  }
  return fetch(url, { signal }).then(async (res) => {
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(typeof body?.detail === "string" ? body.detail : `Request failed (${res.status})`);
    }
    return res.json() as Promise<T>;
  });
}

/** Fetches JSON. `data` is only returned once it matches the requested URL, unless `keepPrevious` is set. */
export function useApi<T>(url: string | null, keepPrevious = false) {
  const [state, setState] = useState<State<T>>({ url: null, data: null, error: null });

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    request<T>(url, controller.signal)
      .then((data) => setState({ url, data, error: null }))
      .catch((error: Error) => {
        if (error.name === "AbortError") return;
        const unreachable = STATIC
          ? "Couldn't load the saved results. Check your connection and reload."
          : "Can't reach the API. Start it with: python -m uvicorn app:app";
        const message = error instanceof TypeError ? unreachable : error.message;
        setState({ url, data: null, error: message });
      });
    return () => controller.abort();
  }, [url]);

  const current = state.url === url;
  return {
    data: current || keepPrevious ? state.data : null,
    error: current ? state.error : null,
    loading: !current,
  };
}
