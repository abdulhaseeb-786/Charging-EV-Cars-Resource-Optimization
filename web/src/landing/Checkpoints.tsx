import { useInView, useReducedMotion, motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { overviewUrl, useApi, type Overview } from "../api";
import { CountUp, formatNumber } from "../components/CountUp";
import { ParkingLot } from "../components/ParkingLot";
import { LAST_SLOT, slotTime } from "../sim/engine";
import { useDay } from "../sim/useDay";

const reveal = {
  hidden: { opacity: 0, scale: 0.4 },
  shown: (i: number) => ({ opacity: 1, scale: 1, transition: { delay: i * 0.018 } }),
};

/** 6 chargers against 40 drivers, drawn one mark each. */
function Crowd() {
  return (
    <motion.div className="crowd" initial="hidden" whileInView="shown" viewport={{ once: true, amount: 0.6 }}>
      <div className="crowd-chargers" role="img" aria-label="6 chargers">
        {Array.from({ length: 6 }, (_, i) => (
          <motion.i key={i} variants={reveal} custom={i} />
        ))}
      </div>
      <div className="crowd-drivers" role="img" aria-label="40 drivers">
        {Array.from({ length: 40 }, (_, i) => (
          <motion.i key={i} variants={reveal} custom={i + 6} />
        ))}
      </div>
      <p className="legend-line">
        <span className="key-charger" /> chargers <span className="key-driver" /> drivers
      </p>
    </motion.div>
  );
}

type Block = "charge" | "free" | "hold" | "maybe";
const RULES: [string, string, Block, Block][] = [
  ["Release", "Leaves when full", "free", "free"],
  ["Always hold", "Stays up to 2 slots", "hold", "hold"],
  ["Reciprocal", "Holds 1 after a bad visit", "maybe", "free"],
  ["Fee-aware", "Stays if worth the fee", "maybe", "maybe"],
];

function Rules() {
  return (
    <ul className="rule-strips">
      {RULES.map(([name, text, first, second]) => (
        <li key={name}>
          <span>
            <b>{name}</b>
            <small>{text}</small>
          </span>
          <motion.span
            className="strip"
            aria-hidden="true"
            initial={{ clipPath: "inset(0 100% 0 0)" }}
            whileInView={{ clipPath: "inset(0 0% 0 0)" }}
            viewport={{ once: true }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          >
            <i className="charge" />
            <i className={first} />
            <i className={second} />
          </motion.span>
        </li>
      ))}
      <li className="strip-key" aria-hidden="true">
        <span>
          <i className="charge" /> charging
        </span>
        <span>
          <i className="hold" /> holds
        </span>
        <span>
          <i className="maybe" /> may hold
        </span>
        <span>
          <i className="free" /> stall free
        </span>
      </li>
    </ul>
  );
}

const MODELS = [
  "Normal and extensive form",
  "Memory trees",
  "Repeated games",
  "Bayesian Nash equilibrium",
  "Replicator dynamics",
];

function Theory() {
  return (
    <ul className="models">
      {MODELS.map((model, i) => (
        <motion.li
          key={model}
          initial={{ opacity: 0, x: -14 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true }}
          transition={{ delay: i * 0.1 }}
        >
          {model}
        </motion.li>
      ))}
    </ul>
  );
}

/** A small live copy of the simulation that only plays while it is on screen. */
function MiniLot() {
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, { amount: 0.5 });
  const reduce = useReducedMotion();
  const { run, error } = useDay("medium", "P1", 5);
  const [slot, setSlot] = useState(7);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!run || !visible || paused || reduce) return;
    const timer = setTimeout(() => setSlot((s) => (s >= LAST_SLOT ? 0 : s + 1)), 3400);
    return () => clearTimeout(timer);
  }, [run, visible, paused, reduce, slot]);

  return (
    <div ref={ref} className="mini">
      {run ? (
        <ParkingLot visits={run.visits} timeline={run.timeline} slot={reduce ? 8 : slot} minScale={0.2} />
      ) : (
        <p className="notice">{error ?? "Opening the parking lot…"}</p>
      )}
      <p className="mini-bar">
        <span>
          Day 5 at <b>{slotTime(reduce ? 8 : slot)}</b>
        </span>
        {!reduce && (
          <button type="button" onClick={() => setPaused((p) => !p)}>
            {paused ? "Play" : "Pause"}
          </button>
        )}
      </p>
      <dl className="scope">
        {[
          ["3", "demand levels"],
          ["2", "fee policies"],
          ["5", "seeds"],
          ["60", "days a run"],
        ].map(([n, label]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Results() {
  const { data, error } = useApi<Overview>(overviewUrl("medium", "P1"));
  const medium = data?.scenarioOutlook.find((o) => o.scenario === "medium");
  const low = data?.scenarioOutlook.find((o) => o.scenario === "low");
  const figures = [
    { value: medium && medium.waitSlotsSaved * 30, prefix: "", decimals: 0, suffix: " min", label: "less waiting per visit" },
    { value: medium && medium.completionGain * 100, prefix: "+", decimals: 1, suffix: "", label: "points more fully charged" },
    { value: medium?.idleSlotsSaved, prefix: "", decimals: 0, suffix: "", label: "fewer idle slots in 60 days" },
  ];
  return (
    <>
      <dl className="outcomes">
        {figures.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd>
              <CountUp value={f.value} prefix={f.prefix} suffix={f.suffix} decimals={f.decimals} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="fine">
        {error ??
          (low
            ? `Medium demand, five-seed average. At low demand, flexible drivers lose ${formatNumber(
                Math.abs(low.flexibleUtilityChange),
                2,
              )} utility points.`
            : "")}
      </p>
    </>
  );
}

export interface Checkpoint {
  title: string;
  text: string;
  visual: ReactNode;
  link?: ReactNode;
}

export const CHECKPOINT_LIST: Checkpoint[] = [
  {
    title: "Six chargers, forty drivers",
    text: "A finished car that stays parked blocks everyone behind it.",
    visual: <Crowd />,
  },
  {
    title: "Leave, or stay?",
    text: "Each driver follows one of four rules once the battery is full.",
    visual: <Rules />,
  },
  {
    title: "The game behind it",
    text: "We model the choice before we simulate it.",
    visual: <Theory />,
    link: <Link to="/games">Step through every game</Link>,
  },
  {
    title: "Playing it out",
    text: "No fee is tested against a 2 point fee for each idle slot.",
    visual: <MiniLot />,
    link: <Link to="/simulation?autoplay=1">Open the full simulation</Link>,
  },
  {
    title: "What the fee changed",
    text: "Shorter waits and more full batteries, though not a win for everyone.",
    visual: <Results />,
    link: <Link to="/scenarios">Compare every demand level</Link>,
  },
];
