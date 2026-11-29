import { motion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { fmt, type Cell, type Pair } from "./solvers";

/* ---------- step-by-step playback ---------- */

export function useSteps(count: number, resetKey = "") {
  const [state, setState] = useState({ key: resetKey, step: 0, playing: false });
  // A new mode starts again from its first step.
  const current = state.key === resetKey ? state : { key: resetKey, step: 0, playing: false };
  if (current !== state) setState(current);
  const { step, playing } = current;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(
      () => setState((s) => ({ ...s, step: Math.min(count - 1, s.step + 1), playing: s.step + 1 < count - 1 })),
      2600,
    );
    return () => clearTimeout(timer);
  }, [playing, step, count]);

  return {
    step: Math.min(step, count - 1),
    count,
    playing,
    go: (n: number) => setState((s) => ({ ...s, step: Math.max(0, Math.min(count - 1, n)), playing: false })),
    toggle: () =>
      setState((s) =>
        s.playing ? { ...s, playing: false } : { ...s, step: s.step >= count - 1 ? 0 : s.step + 1, playing: true },
      ),
  };
}

export interface Step {
  title: string;
  body: ReactNode;
}

export function Coach({ steps, control }: { steps: Step[]; control: ReturnType<typeof useSteps> }) {
  const { step, count, playing, go, toggle } = control;
  return (
    <aside className="panel coach">
      <p className="coach-count">
        Step {step + 1} of {count}
      </p>
      <motion.div key={`${step}-${steps[step].title}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} aria-live="polite">
        <h3>{steps[step].title}</h3>
        <div className="coach-body">{steps[step].body}</div>
      </motion.div>
      <div className="coach-dots">
        {steps.map((s, i) => (
          <button
            key={i}
            type="button"
            className={i === step ? "on" : i < step ? "done" : ""}
            aria-label={`Go to step ${i + 1}: ${s.title}`}
            aria-current={i === step}
            onClick={() => go(i)}
          />
        ))}
      </div>
      <div className="coach-controls">
        <button type="button" className="btn btn-small btn-line" onClick={() => go(step - 1)} disabled={step === 0}>
          Back
        </button>
        <button type="button" className="btn btn-small btn-blue" onClick={toggle}>
          {playing ? "Pause" : step >= count - 1 ? "Replay" : "Play"}
        </button>
        <button type="button" className="btn btn-small btn-line" onClick={() => go(step + 1)} disabled={step === count - 1}>
          Next
        </button>
      </div>
    </aside>
  );
}

/** A two-number payoff with each player's number in that player's colour. */
export const Payoff = ({ v }: { v: Pair }) => (
  <span className="payoff">
    (<b className="u1">{fmt(v[0])}</b>, <b className="u2">{fmt(v[1])}</b>)
  </span>
);

/* ---------- 2x2 matrix ---------- */

const has = (cells: Cell[] | undefined, r: number, c: number) => !!cells?.some(([a, b]) => a === r && b === c);

interface MatrixProps {
  rows: string[];
  cols: string[];
  cells: Pair[][];
  rowTitle: string;
  colTitle: string;
  /** Cells being compared right now. */
  look?: Cell[];
  /** Cells whose first or second number is underlined as a best response. */
  best1?: Cell[];
  best2?: Cell[];
  equilibria?: Cell[];
  selected?: Cell | null;
  dimSecond?: boolean;
  onPick?: (cell: Cell) => void;
}

export function Matrix(p: MatrixProps) {
  return (
    <table className={`matrix${p.dimSecond ? " dim-second" : ""}`}>
      <caption className="sr-only">
        {p.rowTitle} chooses the row and {p.colTitle} chooses the column
      </caption>
      <thead>
        <tr>
          <th rowSpan={2} colSpan={2} />
          <th colSpan={p.cols.length} className="who u2">
            {p.colTitle}
          </th>
        </tr>
        <tr>
          {p.cols.map((c) => (
            <th key={c} scope="col">
              {c}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {p.rows.map((row, r) => (
          <tr key={row}>
            {r === 0 && (
              <th rowSpan={p.rows.length} className="who side u1">
                <span>{p.rowTitle}</span>
              </th>
            )}
            <th scope="row">{row}</th>
            {p.cols.map((col, c) => {
              const classes = [
                has(p.look, r, c) ? "look" : "",
                has(p.equilibria, r, c) ? "eq" : "",
                p.selected && p.selected[0] === r && p.selected[1] === c ? "selected" : "",
              ].join(" ");
              const content = (
                <>
                  <span className={`n u1${has(p.best1, r, c) ? " best" : ""}`}>{fmt(p.cells[r][c][0])}</span>
                  <i>,</i>
                  <span className={`n u2${has(p.best2, r, c) ? " best" : ""}`}>{fmt(p.cells[r][c][1])}</span>
                </>
              );
              return (
                <td key={col} className={classes}>
                  {p.onPick ? (
                    <button type="button" onClick={() => p.onPick!([r, c])} aria-label={`Test outcome ${row}, ${col}`}>
                      {content}
                    </button>
                  ) : (
                    <div>{content}</div>
                  )}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ---------- line chart ---------- */

export interface Series {
  name: string;
  color: string;
  dashed?: boolean;
  points: [number, number][];
}

interface ChartProps {
  label: string;
  series: Series[];
  x: { domain: [number, number]; ticks: number[]; title: string; format?: (v: number) => string };
  y: { domain: [number, number]; ticks: number[]; title: string };
  /** A vertical guide, with a dot on every series. */
  guide?: { x: number; label: string };
}

const W = 720;
const H = 300;
const PAD = { left: 52, right: 18, top: 28, bottom: 46 };

export function LineChart({ label, series, x, y, guide }: ChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const px = (v: number) => PAD.left + ((v - x.domain[0]) / (x.domain[1] - x.domain[0])) * (W - PAD.left - PAD.right);
  const py = (v: number) => H - PAD.bottom - ((v - y.domain[0]) / (y.domain[1] - y.domain[0])) * (H - PAD.top - PAD.bottom);
  const nearest = (points: [number, number][], at: number) =>
    points.reduce((a, b) => (Math.abs(b[0] - at) < Math.abs(a[0] - at) ? b : a));
  const format = x.format ?? ((v: number) => fmt(v));
  const at = hover ?? guide?.x ?? null;
  const reach = (s: Series) => s.points.length > 0 && at !== null && at <= s.points[s.points.length - 1][0] + 1e-9;

  return (
    <figure className="chart">
      <figcaption>
        {series.map((s) => (
          <span key={s.name}>
            <i style={{ borderTopColor: s.color, borderTopStyle: s.dashed ? "dashed" : "solid" }} />
            {s.name}
            {at !== null && reach(s) && <b>{fmt(nearest(s.points, at)[1], 3)}</b>}
          </span>
        ))}
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const v = x.domain[0] + ((((e.clientX - box.left) / box.width) * W - PAD.left) / (W - PAD.left - PAD.right)) * (x.domain[1] - x.domain[0]);
          setHover(Math.max(x.domain[0], Math.min(x.domain[1], v)));
        }}
        onPointerLeave={() => setHover(null)}
      >
        {y.ticks.map((t) => (
          <g key={t}>
            <line className="grid" x1={PAD.left} x2={W - PAD.right} y1={py(t)} y2={py(t)} />
            <text x={PAD.left - 10} y={py(t) + 4} textAnchor="end">
              {fmt(t)}
            </text>
          </g>
        ))}
        {x.ticks.map((t) => (
          <text key={t} x={px(t)} y={H - PAD.bottom + 20} textAnchor="middle">
            {format(t)}
          </text>
        ))}
        <text x={(W + PAD.left) / 2} y={H - 6} textAnchor="middle">
          {x.title}
        </text>
        <text x={4} y={14}>
          {y.title}
        </text>
        {series.map((s) => (
          <path
            key={s.name}
            className="line"
            d={s.points.map(([a, b], i) => `${i ? "L" : "M"} ${px(a)} ${py(Math.min(y.domain[1], b))}`).join(" ")}
            stroke={s.color}
            strokeDasharray={s.dashed ? "7 6" : undefined}
          />
        ))}
        {at !== null && (
          <g>
            <line className="guide" x1={px(at)} x2={px(at)} y1={PAD.top} y2={H - PAD.bottom} />
            <text className="guide-label" x={Math.max(PAD.left + 30, Math.min(W - PAD.right - 30, px(at)))} y={PAD.top - 8} textAnchor="middle">
              {hover === null && guide ? guide.label : format(at)}
            </text>
            {series.filter(reach).map((s) => {
              const [a, b] = nearest(s.points, at);
              return b <= y.domain[1] ? <circle key={s.name} cx={px(a)} cy={py(b)} r="5.5" fill={s.color} /> : null;
            })}
          </g>
        )}
      </svg>
    </figure>
  );
}
