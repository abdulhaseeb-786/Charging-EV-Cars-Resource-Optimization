import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { SEED, sessionsUrl, useApi, type SessionPage } from "../api";
import { ParkingLot } from "../components/ParkingLot";
import { POLICY_OPTIONS, SCENARIO_OPTIONS, Segmented } from "../components/Segmented";
import {
  eventsAt,
  explain,
  LAST_SLOT,
  legalHold,
  releaseOf,
  RULE_NAME,
  slotTime,
  tally,
} from "../sim/engine";
import type { PlacedVisit, PolicyId, Scenario } from "../sim/types";
import { useDay } from "../sim/useDay";

const STEP_MS = 3400;
const SPEEDS = [
  { value: "1", label: "1x" },
  { value: "2", label: "2x" },
  { value: "4", label: "4x" },
] as const;

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
const clamp = (value: string | null, low: number, high: number, fallback: number) => {
  const n = value === null ? NaN : Math.round(Number(value));
  return Number.isFinite(n) ? Math.min(high, Math.max(low, n)) : fallback;
};

/** The selected driver's stall decision: the options it had and why it chose one. */
function DecisionCard({
  visit,
  slot,
  fee,
  scenario,
  policy,
  onClose,
}: {
  visit: PlacedVisit;
  slot: number;
  fee: number;
  scenario: Scenario;
  policy: PolicyId;
  onClose: () => void;
}) {
  const history = useApi<SessionPage>(
    visit.driver_strategy === "reciprocal"
      ? sessionsUrl({ scenario, policy, seed: SEED, q: visit.driver_id, page_size: 100 })
      : null,
  );
  const previous = history.data
    ? (history.data.items.filter((v) => v.driver_id === visit.driver_id && v.day < visit.day).at(-1) ?? null)
    : undefined;

  const decided = visit.finish_slot !== null && slot >= visit.finish_slot && visit.fully_served;
  const allowed = legalHold(visit);

  return (
    <motion.div
      className="decision"
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
    >
      <div className="decision-head">
        <div>
          <h3>{visit.driver_id}</h3>
          <p>
            {visit.driver_type === "urgent" ? "Urgent" : "Flexible"} driver, {RULE_NAME[visit.driver_strategy]} rule
          </p>
        </div>
        <button type="button" className="close" onClick={onClose} aria-label="Close driver details">
          ×
        </button>
      </div>
      {decided ? (
        <>
          <ol className="options">
            {[0, 1, 2].map((hold) => (
              <li
                key={hold}
                className={visit.idle_slots === hold ? "chosen" : hold > allowed ? "blocked" : ""}
                aria-current={visit.idle_slots === hold}
              >
                <b>{hold === 0 ? "Release now" : `Hold ${hold} slot${hold > 1 ? "s" : ""}`}</b>
                <span>
                  {hold > allowed ? "Past departure time" : `Stall frees ${slotTime(visit.finish_slot! + hold)}`}
                </span>
              </li>
            ))}
          </ol>
          <p>{explain(visit, fee, previous)}</p>
          {visit.penalty > 0 && <p className="fee">Fee charged: {visit.penalty} pts</p>}
        </>
      ) : (
        <p>
          {visit.start_slot === null
            ? slot >= visit.departure_slot
              ? "Left without ever reaching a stall."
              : "Waiting for a free stall. No stall decision yet."
            : slot >= releaseOf(visit) && !visit.fully_served
              ? "Left before a full charge, so it had no hold decision to make."
              : "Has not finished charging. No stall decision yet."}
        </p>
      )}
    </motion.div>
  );
}

export function Simulation() {
  const [params, setParams] = useSearchParams();
  const scenario = pick(params.get("scenario"), ["low", "medium", "high"], "medium");
  const policy = pick(params.get("policy"), ["P0", "P1"], "P1");
  const day = clamp(params.get("day"), 1, 60, 5);
  const fee = policy === "P1" ? 2 : 0;

  const [slot, setSlot] = useState(() => clamp(params.get("slot"), 0, LAST_SLOT, 0));
  const [playing, setPlaying] = useState(false);
  const [wantsAutoplay, setWantsAutoplay] = useState(() => params.get("autoplay") === "1");
  const [speed, setSpeed] = useState<"1" | "2" | "4">("1");
  const [selected, setSelected] = useState<string | null>(() => params.get("driver"));

  const { run, error, loading } = useDay(scenario, policy, day);

  // A newly picked driver's card opens at the top of the side panel.
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [selected]);

  const update = (key: string, value: string) =>
    setParams(
      (current) => {
        current.set(key, value);
        current.delete("autoplay");
        return current;
      },
      { replace: true },
    );

  // "Start simulation" on the landing page begins playback once the day has loaded.
  useEffect(() => {
    if (wantsAutoplay && run && !loading) {
      setWantsAutoplay(false);
      setPlaying(true);
      setSlot(1);
    }
  }, [wantsAutoplay, run, loading]);

  useEffect(() => {
    if (!playing || loading) return;
    if (slot >= LAST_SLOT) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setSlot(slot + 1), STEP_MS / Number(speed));
    return () => clearTimeout(timer);
  }, [playing, loading, slot, speed]);

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      return;
    }
    // Replaying starts from an empty lot; otherwise take the first step right away.
    setSlot(slot >= LAST_SLOT ? 0 : slot + 1);
    setPlaying(true);
  };

  const events = useMemo(() => {
    if (!run) return [];
    return Array.from({ length: slot + 1 }, (_, i) => eventsAt(run.visits, slot - i, fee)).flat();
  }, [run, slot, fee]);

  const counts = run ? tally(run.visits, run.timeline.frames[slot], slot) : null;
  const chosen = run?.visits.find((v) => v.driver_id === selected);
  const label = playing ? "Pause" : slot >= LAST_SLOT ? "Replay day" : slot > 0 ? "Resume" : "Start simulation";

  return (
    <div className="sim-screen">
      <div className="sim-bar">
        <div className="sim-title">
          <h1>Simulation</h1>
          <p>Riverside Charging Hub, day {day}</p>
        </div>
        <div className="filters">
          <Segmented label="Demand" value={scenario} options={SCENARIO_OPTIONS} onChange={(v) => update("scenario", v)} />
          <Segmented label="Policy" value={policy} options={POLICY_OPTIONS} onChange={(v) => update("policy", v)} />
          <label className="day-field">
            Day
            <input
              type="number"
              min={1}
              max={60}
              value={day}
              onChange={(e) => {
                if (e.target.value === "") return;
                setPlaying(false);
                setSlot(0);
                setSelected(null);
                update("day", String(clamp(e.target.value, 1, 60, day)));
              }}
            />
          </label>
        </div>
      </div>

      <div className="transport">
        <button type="button" className="btn btn-blue play" onClick={togglePlay} disabled={!run}>
          {label}
        </button>
        <strong className="clock">{slotTime(slot)}</strong>
        <input
          type="range"
          min={0}
          max={LAST_SLOT}
          value={slot}
          aria-label="Time of day"
          aria-valuetext={slotTime(slot)}
          onChange={(e) => {
            setPlaying(false);
            setSlot(Number(e.target.value));
          }}
        />
        <Segmented label="Playback speed" value={speed} options={SPEEDS} onChange={setSpeed} />
      </div>

      {error && <p className="notice error">{error}</p>}

      <div className="sim-grid">
        <div className="sim-lot">
          {run ? (
            <ParkingLot
              fit
              visits={run.visits}
              timeline={run.timeline}
              slot={slot}
              speed={Number(speed)}
              selected={selected}
              onSelect={setSelected}
            />
          ) : (
            !error && <p className="notice">Opening the parking lot…</p>
          )}
        </div>

        <aside className="sim-side">
          {counts && (
            <dl className="tally">
              {(
                [
                  [counts.waiting, "waiting"],
                  [counts.holding, "holding a stall"],
                  [counts.served, "fully charged"],
                  [counts.lost, "not fully charged"],
                ] as const
              ).map(([n, text]) => (
                <div key={text}>
                  <dt>{text}</dt>
                  <dd>{n}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="panel feed-panel" ref={panel}>
          <h2>Decisions</h2>
          <AnimatePresence mode="wait">
            {chosen ? (
              <DecisionCard
                key={chosen.driver_id}
                visit={chosen}
                slot={slot}
                fee={fee}
                scenario={scenario}
                policy={policy}
                onClose={() => setSelected(null)}
              />
            ) : (
              <p className="hint">Select a car or an event to see why that driver chose.</p>
            )}
          </AnimatePresence>
          <ol className="feed" aria-live="polite">
            <AnimatePresence initial={false}>
              {events.slice(0, 40).map((event) => (
                <motion.li
                  layout="position"
                  key={`${scenario}${policy}${day}-${event.slot}-${event.title}`}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                >
                  <button type="button" className={event.tone} onClick={() => setSelected(event.driver)}>
                    <small>{slotTime(event.slot)}</small>
                    <b>{event.title}</b>
                    <span>{event.detail}</span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
            {run && events.length === 0 && <li className="hint">No decisions yet. Press start.</li>}
          </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
