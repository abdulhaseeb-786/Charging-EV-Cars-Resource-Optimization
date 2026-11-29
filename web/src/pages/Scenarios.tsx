import { motion } from "motion/react";
import { useState } from "react";
import { overviewUrl, useApi, type Outlook, type Overview } from "../api";
import { CountUp, formatNumber } from "../components/CountUp";
import { POLICY_OPTIONS, SCENARIO_OPTIONS, Segmented } from "../components/Segmented";
import type { PolicyId, Scenario } from "../sim/types";

const RUNS = ["0", "1", "2", "3", "4"].map((n) => ({ value: n, label: String(Number(n) + 1) }));

const DELTAS: { key: keyof Omit<Outlook, "scenario">; label: string; factor: number; decimals: number; unit: string }[] =
  [
    { key: "waitSlotsSaved", label: "Waiting saved, slots", factor: 1, decimals: 2, unit: "" },
    { key: "completionGain", label: "Fully charged, points", factor: 100, decimals: 1, unit: "" },
    { key: "idleSlotsSaved", label: "Idle slots saved", factor: 1, decimals: 0, unit: "" },
    { key: "urgentUtilityChange", label: "Urgent drivers' utility", factor: 1, decimals: 2, unit: " pts" },
    { key: "flexibleUtilityChange", label: "Flexible drivers' utility", factor: 1, decimals: 2, unit: " pts" },
  ];

const signed = (v: number, decimals: number) =>
  `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatNumber(Math.abs(v), decimals)}`;

function Gauge({ rate }: { rate: number }) {
  // One wave period is 100 units wide, so sliding by 200 loops without a seam.
  const wave =
    "M0 6 " + Array.from({ length: 8 }, (_, i) => `Q${i * 50 + 25} ${i % 2 ? 12 : 0} ${i * 50 + 50} 6`).join(" ") +
    " V220 H0 Z";
  return (
    <svg className="gauge" viewBox="0 0 200 200" role="img" aria-label={`${formatNumber(rate * 100, 1)}% fully charged`}>
      <clipPath id="gauge-clip">
        <circle cx="100" cy="100" r="92" />
      </clipPath>
      <circle cx="100" cy="100" r="92" className="gauge-back" />
      <g clipPath="url(#gauge-clip)">
        <motion.g
          initial={{ y: 192 }}
          animate={{ y: 186 - rate * 178 }}
          transition={{ type: "spring", stiffness: 50, damping: 14 }}
        >
          <path d={wave} className="gauge-wave" />
        </motion.g>
      </g>
      <circle cx="100" cy="100" r="92" className="gauge-ring" />
    </svg>
  );
}

export function Scenarios() {
  const [scenario, setScenario] = useState<Scenario>("medium");
  const [policy, setPolicy] = useState<PolicyId>("P1");
  const [seed, setSeed] = useState("0");
  const { data, error } = useApi<Overview>(overviewUrl(scenario, policy, Number(seed)), true);
  const m = error ? undefined : data?.metrics;

  const tiles = [
    { label: "Average wait", value: m?.avgWaitSlots, decimals: 2, unit: "slots of 30 min" },
    { label: "Idle slots", value: m?.totalIdleSlots, decimals: 0, unit: "stalls held after charging" },
    { label: "Energy delivered", value: m?.totalEnergyKwh, decimals: 0, unit: "kWh" },
    { label: "Urgent utility", value: m?.urgentAvgUtility, decimals: 1, unit: "average points a session" },
    { label: "Flexible utility", value: m?.flexibleAvgUtility, decimals: 1, unit: "average points a session" },
    { label: "Fees collected", value: m?.totalPenaltyPoints, decimals: 0, unit: "points" },
  ];

  return (
    <div className="page">
      <header className="page-head">
        <h1>Scenarios</h1>
        <p>Three demand levels. One 60 day run for the level and fee you choose.</p>
      </header>

      <div className="filters">
        <Segmented label="Demand" value={scenario} options={SCENARIO_OPTIONS} onChange={setScenario} />
        <Segmented label="Policy" value={policy} options={POLICY_OPTIONS} onChange={setPolicy} />
        <span className="field-label">Run</span>
        <Segmented label="Simulation run" value={seed} options={RUNS} onChange={setSeed} />
      </div>

      {error && <p className="notice error">{error}</p>}

      <div className="summary">
        <figure>
          <Gauge rate={m?.completionRate ?? 0} />
          <figcaption>
            <strong className="display">
              <CountUp value={m && m.completionRate * 100} decimals={1} suffix="%" />
            </strong>
            sessions fully charged
          </figcaption>
        </figure>
        <dl className="tiles">
          {tiles.map((t) => (
            <div key={t.label}>
              <dt>{t.label}</dt>
              <dd>
                <CountUp value={t.value} decimals={t.decimals} />
              </dd>
              <small>{t.unit}</small>
            </div>
          ))}
        </dl>
      </div>

      <section className="panel deltas">
        <h2>Idle fee compared with no fee</h2>
        <p>Average of all five runs. Blue bars are increases or savings; orange bars are losses.</p>
        {data &&
          DELTAS.map((d) => {
            const values = SCENARIO_OPTIONS.map((s) => {
              const row = data.scenarioOutlook.find((o) => o.scenario === s.value);
              return { ...s, v: row ? row[d.key] * d.factor : 0 };
            });
            // Each row has its own scale because the measures use different units.
            const max = Math.max(...values.map((x) => Math.abs(x.v)), 0.0001);
            return (
              <div key={d.key} className="delta-row">
                <h3>{d.label}</h3>
                {values.map((x) => (
                  <div key={x.value} className={`delta-cell${x.value === scenario ? " current" : ""}`}>
                    <span>{x.label} demand</span>
                    <div className="axis" title={`${d.label}, ${x.label} demand: ${signed(x.v, d.decimals)}${d.unit}`}>
                      <motion.i
                        className={x.v >= 0 ? "up" : "down"}
                        initial={{ width: 0 }}
                        whileInView={{ width: `${(Math.abs(x.v) / max) * 50}%` }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6, ease: "easeOut" }}
                      />
                    </div>
                    <b>
                      {signed(x.v, d.decimals)}
                      {d.unit}
                    </b>
                  </div>
                ))}
              </div>
            );
          })}
      </section>
    </div>
  );
}
