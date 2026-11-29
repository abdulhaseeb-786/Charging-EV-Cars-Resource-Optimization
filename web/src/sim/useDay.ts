import { useMemo } from "react";
import { SEED, sessionsUrl, useApi, type SessionPage } from "../api";
import { assignStalls, buildTimeline } from "./engine";
import type { PolicyId, Scenario } from "./types";

/** One day of recorded visits, placed in stalls and laid out slot by slot. */
export function useDay(scenario: Scenario, policy: PolicyId, day: number) {
  const { data, error, loading } = useApi<SessionPage>(
    sessionsUrl({ scenario, policy, seed: SEED, day, page_size: 100 }),
    true,
  );
  const run = useMemo(() => {
    if (!data) return null;
    const visits = assignStalls(data.items);
    return { visits, timeline: buildTimeline(visits) };
  }, [data]);
  return { run, error, loading };
}
