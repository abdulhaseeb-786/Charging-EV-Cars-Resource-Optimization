import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { SEED, sessionsUrl, useApi, type SessionPage } from "../api";
import { POLICY_OPTIONS, SCENARIO_OPTIONS, Segmented } from "../components/Segmented";
import { LAST_SLOT, releaseOf, RULE_NAME, slotTime } from "../sim/engine";
import type { PolicyId, Scenario, Visit } from "../sim/types";

const STATUS = [
  { value: "all", label: "All" },
  { value: "completed", label: "Fully charged" },
  { value: "incomplete", label: "Incomplete" },
  { value: "unserved", label: "Never served" },
] as const;

const span = (from: number, to: number) => ({
  left: `${(from / LAST_SLOT) * 100}%`,
  width: `${((to - from) / LAST_SLOT) * 100}%`,
});

/** One visit drawn on the 08:00 to 16:00 day: waiting, charging, then holding. */
function VisitBar({ v }: { v: Visit }) {
  const started = v.start_slot !== null;
  const release = started ? releaseOf(v) : v.departure_slot;
  const chargedUntil = started ? (v.finish_slot ?? release) : release;
  const waitedUntil = v.start_slot ?? v.departure_slot;
  const summary = started
    ? `Arrived ${slotTime(v.arrival_slot)}, charged ${slotTime(v.start_slot!)} to ${slotTime(chargedUntil)}${
        release > chargedUntil ? `, held until ${slotTime(release)}` : ""
      }`
    : `Arrived ${slotTime(v.arrival_slot)}, gave up ${slotTime(v.departure_slot)}`;
  return (
    <div className="visit-bar" role="img" aria-label={summary} title={summary}>
      {waitedUntil > v.arrival_slot && (
        <i className={started ? "wait" : "wait lost"} style={span(v.arrival_slot, waitedUntil)} />
      )}
      {started && <i className={`charge ${v.driver_type}`} style={span(v.start_slot!, chargedUntil)} />}
      {started && release > chargedUntil && <i className="hold" style={span(chargedUntil, release)} />}
    </div>
  );
}

const outcomeText = (v: Visit) => {
  if (v.outcome === "unserved") return "Never served";
  if (v.outcome === "incomplete") return "Left incomplete";
  return v.idle_slots ? `Held ${v.idle_slots * 30} min` : "Released";
};

export function Sessions() {
  const [scenario, setScenario] = useState<Scenario>("medium");
  const [policy, setPolicy] = useState<PolicyId>("P1");
  const [day, setDay] = useState("5");
  const [status, setStatus] = useState<(typeof STATUS)[number]["value"]>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const dayNumber = day === "" ? undefined : Math.min(60, Math.max(1, Number(day)));

  useEffect(() => setPage(1), [scenario, policy, day, status, query]);

  const { data, error, loading } = useApi<SessionPage>(
    sessionsUrl({ scenario, policy, seed: SEED, day: dayNumber, status, q: query, page, page_size: 40 }),
    true,
  );

  return (
    <div className="page">
      <header className="page-head">
        <h1>Sessions</h1>
        <p>Every driver visit, drawn across the day from 08:00 to 16:00.</p>
      </header>

      <div className="filters">
        <Segmented label="Demand" value={scenario} options={SCENARIO_OPTIONS} onChange={setScenario} />
        <Segmented label="Policy" value={policy} options={POLICY_OPTIONS} onChange={setPolicy} />
        <label className="day-field">
          Day
          <input type="number" min={1} max={60} value={day} placeholder="All" onChange={(e) => setDay(e.target.value)} />
        </label>
      </div>

      <div className="session-tools">
        <Segmented label="Outcome" value={status} options={STATUS} onChange={setStatus} />
        <input
          type="search"
          value={query}
          maxLength={80}
          placeholder="Find a driver, such as D038"
          aria-label="Search sessions"
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="legend">
        <span>
          <i className="wait" />
          Waiting
        </span>
        <span>
          <i className="urgent" />
          Urgent charging
        </span>
        <span>
          <i className="flexible" />
          Flexible charging
        </span>
        <span>
          <i className="hold" />
          Holding the stall
        </span>
        <span>
          <i className="lost" />
          Waited, never served
        </span>
      </div>

      {error && <p className="notice error">{error}</p>}

      <div className={`panel table-wrap${loading ? " is-loading" : ""}`}>
        <table>
          <thead>
            <tr>
              <th>Driver</th>
              <th>Rule</th>
              <th className="wide">
                <div className="hours">
                  {[0, 4, 8, 12, 16].map((s) => (
                    <span key={s}>{slotTime(s)}</span>
                  ))}
                </div>
              </th>
              <th>Result</th>
              <th className="num">Utility</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {!error &&
              data?.items.map((v) => (
                <tr key={v.request_id}>
                  <td>
                    <b>{v.driver_id}</b>
                    <small>Day {v.day}</small>
                  </td>
                  <td>{RULE_NAME[v.driver_strategy]}</td>
                  <td className="wide">
                    <VisitBar v={v} />
                  </td>
                  <td>{outcomeText(v)}</td>
                  <td className="num">{v.utility}</td>
                  <td>
                    <Link
                      to={`/simulation?scenario=${scenario}&policy=${policy}&day=${v.day}&slot=${
                        v.start_slot === null ? v.arrival_slot : (v.finish_slot ?? v.start_slot)
                      }&driver=${v.driver_id}`}
                      aria-label={`Show ${v.driver_id} on day ${v.day} in the parking lot`}
                    >
                      Show in lot
                    </Link>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
        {data && data.total === 0 && <p className="notice">No sessions match. Clear the search or pick another day.</p>}
      </div>

      {data && data.pages > 1 && (
        <nav className="pager" aria-label="Pages">
          <button type="button" className="btn btn-small btn-line" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          <span>
            Page {page} of {data.pages}
          </span>
          <button
            type="button"
            className="btn btn-small btn-line"
            disabled={page >= data.pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </nav>
      )}
    </div>
  );
}
