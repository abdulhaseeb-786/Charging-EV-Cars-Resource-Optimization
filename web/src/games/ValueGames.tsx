/* Notes pages 5-8: mixed vs behavioral, repeated games, the Bayesian game and replicator dynamics. */
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { Segmented } from "../components/Segmented";
import { GameTree, type EdgeState } from "./GameTree";
import {
  bayesValues, cooperateForever, deviateNow, expected, EXTRA_HOLD, fitness, fmt, GENERATIONS, isBayesNash,
  MEMORY_TREE, planOdds, PLANS, PRIOR_URGENT, PROPOSED, replicate, STEP, THRESHOLD, typePayoffs,
  WHEN_P2_PLAYS_L, type Plan, type Urgency,
} from "./solvers";
import { Coach, LineChart, useSteps, type Step } from "./widgets";

const BLUE = "#0b54d6";
const EMBER = "#e5603b";
const TEAL = "#059669";

/* ---------- 4. mixed vs behavioral ---------- */

/** The leaf each plan ends on when P2 plays L. */
const LEAF_OF: Record<Plan, string> = { LL: "LLL", LR: "LLR", RL: "RLL", RR: "RLR" };

const draw = (odds: Record<Plan, number>): Plan => {
  let r = Math.random();
  return PLANS.find((plan) => (r -= odds[plan]) <= 0) ?? "RR";
};

export function Mixed() {
  const [mode, setMode] = useState<"mixed" | "behavioral">("mixed");
  const [p, setP] = useState(0.5);
  const odds = planOdds(mode, p);
  const value = expected(odds);
  const [tally, setTally] = useState({ plays: 0, total: 0 });
  const [play, setPlay] = useState<{ key: number; ids: string[] } | null>(null);
  const control = useSteps(4, mode);
  const { step } = control;

  useEffect(() => {
    setTally({ plays: 0, total: 0 });
    setPlay(null);
  }, [mode, p]);

  const run = (times: number) => {
    let total = 0;
    let last: Plan = "LL";
    for (let i = 0; i < times; i++) {
      last = draw(odds);
      total += WHEN_P2_PLAYS_L[last];
    }
    setTally((t) => ({ plays: t.plays + times, total: t.total + total }));
    const leaf = LEAF_OF[last];
    setPlay({ key: Date.now(), ids: ["", leaf.slice(0, 1), leaf.slice(0, 2), leaf] });
  };

  const edges: Record<string, EdgeState> = {};
  ["LR", "RR", "LRL", "LRR", "RRL", "RRR"].forEach((id) => (edges[id] = "off"));
  const notes: Record<string, string> = {};
  PLANS.forEach((plan) => {
    const leaf = LEAF_OF[plan];
    if (step >= 2) notes[leaf] = `chance ${fmt(odds[plan])}`;
    if (step >= 2 && odds[plan] > 0) [leaf.slice(0, 1), leaf.slice(0, 2), leaf].forEach((id) => (edges[id] = "pick"));
    if (step >= 2 && odds[plan] === 0) edges[leaf] = "off";
  });

  const reached = PLANS.filter((plan) => odds[plan] > 0);
  const sum = reached.map((plan) => `${fmt(odds[plan])}(${WHEN_P2_PLAYS_L[plan]})`).join(" + ");
  const steps: Step[] = [
    { title: "P2 is fixed to L", body: <p>Only four endings are possible for P1: LL pays <b>1</b>, LR pays <b>8</b>, RL pays <b>6</b> and RR pays <b>2</b>.</p> },
    mode === "mixed"
      ? { title: "A mixed strategy tosses once", body: <p>P1 picks a whole plan before the game: <b>always L</b> or <b>always R</b>, half the time each. The same choice then applies at both moves.</p> }
      : { title: "A behavioral strategy tosses every time", body: <p>P1 makes a <b>fresh 50-50 draw at each move</b>, so the second move can differ from the first.</p> },
    { title: "Which endings can happen", body: <p>{mode === "mixed" ? "Only LL and RR can occur. The paths to 8 and 6 are never taken." : "All four endings can occur, each with chance one quarter."}</p> },
    { title: "Expected payoff", body: <><p className="formula">E = {sum} = <b>{fmt(value)}</b></p><p>{mode === "mixed" ? "Switch to behavioral to see what a fresh draw adds." : "That beats the mixed strategy’s 1.5, because it can reach 8 and 6."}</p></> },
  ];

  return (
    <div className="lesson">
      <div className="panel board">
        <Segmented
          label="Kind of randomising"
          value={mode}
          options={[{ value: "mixed", label: "Mixed" }, { value: "behavioral", label: "Behavioral" }] as const}
          onChange={setMode}
        />
        <GameTree tree={MEMORY_TREE} label="P1's randomised choices when P2 plays L" edges={edges} leafNotes={notes} play={play} />
        <div className="trial">
          <div className="trial-buttons">
            <button type="button" className="btn btn-small btn-blue" onClick={() => run(1)}>Play once</button>
            <button type="button" className="btn btn-small btn-line" onClick={() => run(500)}>Play 500 times</button>
          </div>
          <dl>
            <div><dt>Games played</dt><dd>{tally.plays.toLocaleString("en-US")}</dd></div>
            <div><dt>Average so far</dt><dd>{tally.plays ? (tally.total / tally.plays).toFixed(2) : "–"}</dd></div>
            <div><dt>Expected</dt><dd className="u1">{fmt(value)}</dd></div>
          </dl>
        </div>
        <label className="explore">
          <span>
            Go further than the notes: chance of L at each toss <b>{fmt(p)}</b>
            {mode === "behavioral" && <> (the best is 0.45, paying {fmt(expected(planOdds("behavioral", 5 / 11)))})</>}
          </span>
          <input type="range" min={0} max={1} step={0.05} value={p} onChange={(e) => setP(Number(e.target.value))} />
        </label>
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}

/* ---------- 5. repeated games ---------- */

const DELTAS = Array.from({ length: 81 }, (_, i) => i / 100);

function Finite() {
  const control = useSteps(5);
  const { step } = control;
  const steps: Step[] = [
    { title: "Three rounds, and both know it", body: <p>The release-or-hold game is played three times. Start at the end, because the last round has no future to protect.</p> },
    { title: "Round 3", body: <p>No turns remain, so both play their dominant strategy: <b>(H, H)</b>.</p> },
    { title: "Round 2", body: <p>Round 3 is already settled whatever happens now. Cooperating earns nothing later, so both play <b>(H, H)</b>.</p> },
    { title: "Round 1", body: <p>The same argument applies again: <b>(H, H)</b>.</p> },
    { title: "Cooperation unravels", body: <p>Each driver earns <b>1 + 1 + 1 = 3</b>. Cooperating throughout would have earned 12.</p> },
  ];
  return (
    <div className="lesson">
      <div className="panel board">
        <ol className="rounds">
          {[1, 2, 3].map((round) => {
            // step 1 solves round 3, step 2 round 2, step 3 round 1
            const on = step >= 4 - round;
            return (
              <li key={round} className={step === 4 - round ? "now" : on ? "locked" : ""}>
                <span>Round {round}</span>
                <motion.strong key={String(on)} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}>{on ? "H, H" : "?"}</motion.strong>
                <small>{on ? "pays 1 each" : "not solved yet"}</small>
              </li>
            );
          })}
        </ol>
        <p className="solve-arrow">Solved from round 3 back to round 1</p>
        <p className="big-sum">{step >= 4 ? "Total 3 each" : " "}</p>
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}

function Infinite() {
  const [delta, setDelta] = useState(0.5);
  const control = useSteps(5);
  const { step } = control;
  const cooperate = cooperateForever(delta);
  const deviate = deviateNow(delta);
  const holds = cooperate >= deviate - 1e-9;

  // the worked values from the notes are shown on their own steps
  useEffect(() => {
    if (step === 3) setDelta(0.2);
    if (step === 4) setDelta(0.5);
    if (step === 2) setDelta(0.4);
  }, [step]);

  const steps: Step[] = [
    { title: "No final round", body: <><p>Each future round is worth δ times the one before. Cooperating forever pays:</p><p className="formula">4 / (1 − δ)</p></> },
    { title: "The temptation", body: <><p>Deviate once for 6, then both hold forever after:</p><p className="formula">6 + δ / (1 − δ)</p></> },
    { title: "Find the break-even δ", body: <><p className="formula">4 / (1 − δ) ≥ 6 + δ / (1 − δ)<br />4 − δ ≥ 6 − 6δ<br />5δ ≥ 2<br /><b>δ ≥ 2/5 = {fmt(THRESHOLD)}</b></p><p>Cooperation can last only if drivers care enough about the future.</p></> },
    { title: "At δ = 0.2", body: <p>Cooperate pays <b>{fmt(cooperateForever(0.2))}</b>; deviate pays <b>{fmt(deviateNow(0.2))}</b>. <b>Cooperation fails.</b></p> },
    { title: "At δ = 0.5", body: <p>Cooperate pays <b>{fmt(cooperateForever(0.5))}</b>; deviate pays <b>{fmt(deviateNow(0.5))}</b>. <b>Cooperation is sustainable.</b></p> },
  ];

  return (
    <div className="lesson">
      <div className="panel board">
        <LineChart
          label={`Value of cooperating and deviating by discount factor; they cross at ${fmt(THRESHOLD)}`}
          series={[
            { name: "Cooperate forever", color: BLUE, points: DELTAS.map((d) => [d, cooperateForever(d)]) },
            { name: "Deviate now", color: EMBER, points: DELTAS.map((d) => [d, deviateNow(d)]) },
          ]}
          x={{ domain: [0, 0.8], ticks: [0, 0.2, 0.4, 0.6, 0.8], title: "discount factor δ" }}
          y={{ domain: [0, 20], ticks: [0, 5, 10, 15, 20], title: "total value" }}
          guide={{ x: delta, label: `δ = ${fmt(delta)}` }}
        />
        <label className="explore">
          <span>Discount factor <b>δ = {fmt(delta)}</b></span>
          <input type="range" min={0} max={0.8} step={0.01} value={delta} onChange={(e) => setDelta(Number(e.target.value))} />
        </label>
        <p className={`verdict ${holds ? "yes" : "no"}`}>
          {Math.abs(delta - THRESHOLD) < 1e-9 ? "Break-even: both pay the same." : holds ? "Cooperation is sustainable." : "Cooperation fails: deviating pays more."}{" "}
          <span>Cooperate {fmt(cooperate)}, deviate {fmt(deviate)}</span>
        </p>
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}

export function Repeated() {
  const [mode, setMode] = useState<"finite" | "infinite">("finite");
  return (
    <>
      <Segmented
        label="Horizon"
        value={mode}
        options={[{ value: "finite", label: "Three known rounds" }, { value: "infinite", label: "Repeated forever" }] as const}
        onChange={setMode}
      />
      {mode === "finite" ? <Finite /> : <Infinite />}
    </>
  );
}

/* ---------- 6. Bayesian game ---------- */

const TYPES = [{ value: "urgent", label: "You are urgent" }, { value: "flexible", label: "You are flexible" }] as const;

export function Bayesian() {
  const [type, setType] = useState<Urgency>("urgent");
  const [fee, setFee] = useState(1.5);
  const control = useSteps(6, type);
  const { step } = control;
  const u = typePayoffs(type, fee);
  const v = bayesValues(type, fee);
  const best = v.C >= v.H ? "C" : "H";
  const extra = EXTRA_HOLD[type];
  const max = 6;

  const steps: Step[] = [
    { title: "A hidden type", body: <p>The other driver is <b>urgent</b> with chance {PRIOR_URGENT} or <b>flexible</b> with chance {fmt(1 - PRIOR_URGENT)}. You know your own type, not theirs.</p> },
    { title: "The plan to test", body: <p>Suppose urgent drivers <b>release (C)</b> and flexible drivers <b>hold (H)</b>. So your opponent releases 30% of the time and holds 70%.</p> },
    { title: `Your payoffs as ${type === "urgent" ? "an urgent" : "a flexible"} driver`, body: <p>Releasing pays 4 or 0. Holding pays the usual 6 or 1, minus the fee of {fmt(fee)}{extra ? `, plus ${extra} extra for flexible drivers` : ""}.</p> },
    { title: "Value of releasing", body: <p className="formula">E(C) = 0.3({u.C.C}) + 0.7({u.C.H}) = <b>{fmt(v.C)}</b></p> },
    { title: "Value of holding", body: <p className="formula">E(H) = 0.3({fmt(u.H.C)}) + 0.7({fmt(u.H.H)}) = <b>{fmt(v.H)}</b></p> },
    {
      title: `${type === "urgent" ? "An urgent" : "A flexible"} driver chooses ${best}`,
      body: (
        <p>
          {fmt(Math.max(v.C, v.H))} beats {fmt(Math.min(v.C, v.H))}, so the best response is <b>{best}</b>, {best === PROPOSED[type] ? "matching" : "not matching"} the plan.{" "}
          {isBayesNash(fee)
            ? "Both types follow the plan, so it is a Bayesian Nash equilibrium."
            : "At this fee at least one type wants to switch, so the plan is not an equilibrium."}
        </p>
      ),
    },
  ];

  return (
    <div className="lesson">
      <div className="panel board">
        <Segmented label="Your type" value={type} options={TYPES} onChange={setType} />
        <div className="nature">
          <div className="nature-root">Nature picks the other driver</div>
          <div className="nature-branches">
            {([["Urgent", PRIOR_URGENT, "C"], ["Flexible", 1 - PRIOR_URGENT, "H"]] as const).map(([name, chance, move]) => (
              <div key={name} className="nature-branch" style={{ flexGrow: 0.5 + chance }}>
                <span className="chance">{fmt(chance)}</span>
                <strong>{name}</strong>
                <small>{step >= 1 ? `plays ${move}` : "?"}</small>
              </div>
            ))}
          </div>
        </div>
        <table className="types">
          <caption className="sr-only">Your payoff by your action and the opponent's action</caption>
          <thead><tr><th>Your payoff</th><th>They play C</th><th>They play H</th><th>Expected</th></tr></thead>
          <tbody>
            {(["C", "H"] as const).map((move) => {
              const shown = step >= (move === "C" ? 3 : 4);
              return (
                <tr key={move} className={step >= 5 && best === move ? "chosen" : ""}>
                  <th scope="row">You play {move}</th>
                  <td>{step >= 2 ? fmt(u[move].C) : "–"}</td>
                  <td>{step >= 2 ? fmt(u[move].H) : "–"}</td>
                  <td className="ev">
                    <span className="ev-bar">
                      <motion.i
                        className={v[move] < 0 ? "neg" : ""}
                        initial={false}
                        animate={{ width: shown ? `${(Math.min(max, Math.abs(v[move])) / max) * 100}%` : "0%" }}
                      />
                    </span>
                    <b>{shown ? fmt(v[move]) : "–"}</b>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <label className="explore">
          <span>
            Go further than the notes: fee <b>{fmt(fee)}</b> (the notes use 1.5). The plan is an equilibrium for fees from 1.3 to 2.3:{" "}
            <b>{isBayesNash(fee) ? "it holds here" : "it breaks here"}</b>.
          </span>
          <input type="range" min={0} max={3} step={0.1} value={fee} onChange={(e) => setFee(Number(Number(e.target.value).toFixed(1)))} />
        </label>
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}

/* ---------- 7. replicator dynamics ---------- */

export function Evolution() {
  const [fee, setFee] = useState(0);
  const [generation, setGeneration] = useState(0);
  const [running, setRunning] = useState(false);
  const shares = useMemo(() => replicate(fee), [fee]);
  const reference = useMemo(() => ({ none: replicate(0), two: replicate(2) }), []);
  const control = useSteps(6);
  const { step } = control;
  const x = shares[generation];
  const f = fitness(x, fee);
  const releasing = Math.round(x * 100);
  const first = fitness(0.5, 0);

  useEffect(() => {
    if (!running) return;
    if (generation >= GENERATIONS) {
      setRunning(false);
      return;
    }
    const timer = setTimeout(() => setGeneration((g) => g + 1), 180);
    return () => clearTimeout(timer);
  }, [running, generation]);

  // the hand check from the notes uses no fee and the first generation
  useEffect(() => {
    if (step >= 1 && step <= 3) { setFee(0); setGeneration(step === 3 ? 1 : 0); setRunning(false); }
    if (step === 4) { setFee(0); setGeneration(0); setRunning(true); }
    if (step === 5) { setFee(2); setGeneration(0); setRunning(true); }
  }, [step]);

  const steps: Step[] = [
    { title: "A population, not two players", body: <><p>x is the share who release. Each strategy’s fitness depends on that share:</p><p className="formula">f<sub>C</sub> = 4x<br />f<sub>H</sub> = (6 − F)x + (1 − F)(1 − x)</p></> },
    { title: "Start at half, no fee", body: <p className="formula">f<sub>C</sub> = 4(0.5) = <b>{fmt(first.release)}</b><br />f<sub>H</sub> = 6(0.5) + 1(0.5) = <b>{fmt(first.hold)}</b></p> },
    { title: "Who is fitter", body: <><p className="formula">f<sub>C</sub> − f<sub>H</sub> = <b>−1.5</b></p><p>Holding does better, so the releasing share will shrink.</p></> },
    { title: "One generation later", body: <><p className="formula">x<sub>1</sub> = x + {STEP}·x(1 − x)(f<sub>C</sub> − f<sub>H</sub>)<br />= 0.5 + {STEP}(0.5)(0.5)(−1.5)<br />= <b>{replicate(0)[1]}</b></p><p>This matches the hand check in the notes.</p></> },
    { title: "With no fee, releasing fades", body: <p>After {GENERATIONS} generations only <b>{(reference.none[GENERATIONS] * 100).toFixed(1)}%</b> still release.</p> },
    { title: "A fee of 2 reverses it", body: <p>Now f<sub>C</sub> − f<sub>H</sub> = 1 − x, which is positive, so releasing grows to <b>{(reference.two[GENERATIONS] * 100).toFixed(1)}%</b> and keeps rising.</p> },
  ];

  const settles = fee <= 1 ? "releasing dies out in the long run" : fee >= 2 ? "everyone ends up releasing in the long run" : `the share settles at ${fmt(fee - 1)} in the long run`;
  const upTo = (list: number[]) => list.map((v, g): [number, number] => [g, v]);

  return (
    <div className="lesson">
      <div className="panel board">
        <div className="evo">
          <div>
            <div className="people" role="img" aria-label={`${releasing} of 100 drivers release`}>
              {Array.from({ length: 100 }, (_, i) => <i key={i} className={i < releasing ? "release" : "hold"} />)}
            </div>
            <p className="people-key"><span><i className="release" /> release {releasing}</span><span><i className="hold" /> hold {100 - releasing}</span></p>
          </div>
          <dl className="evo-now">
            <div><dt>Generation</dt><dd>{generation}</dd></div>
            <div><dt>Share releasing, x</dt><dd>{x.toFixed(5)}</dd></div>
            <div><dt>Release fitness</dt><dd>{f.release.toFixed(2)}</dd></div>
            <div><dt>Hold fitness</dt><dd>{f.hold.toFixed(2)}</dd></div>
          </dl>
        </div>
        <LineChart
          label={`Share of drivers releasing over ${GENERATIONS} generations`}
          series={[
            { name: `Your fee, ${fmt(fee)}`, color: BLUE, points: upTo(running || generation > 0 ? shares.slice(0, generation + 1) : shares) },
            { name: "No fee", color: EMBER, dashed: true, points: upTo(reference.none) },
            { name: "Fee of 2", color: TEAL, dashed: true, points: upTo(reference.two) },
          ]}
          x={{ domain: [0, GENERATIONS], ticks: [0, 5, 10, 15, 20, 25, 30], title: "generation", format: (g) => String(Math.round(g)) }}
          y={{ domain: [0, 1], ticks: [0, 0.25, 0.5, 0.75, 1], title: "share releasing" }}
          guide={generation > 0 ? { x: generation, label: `gen ${generation}` } : undefined}
        />
        <div className="trial-buttons">
          <button type="button" className="btn btn-small btn-blue" onClick={() => { if (generation >= GENERATIONS) setGeneration(0); setRunning((r) => !r); }}>
            {running ? "Pause" : "Run generations"}
          </button>
          <button type="button" className="btn btn-small btn-line" onClick={() => { setRunning(false); setGeneration(0); }}>Reset</button>
        </div>
        <label className="explore">
          <span>Fee <b>{fmt(fee)}</b>: {settles}.</span>
          <input type="range" min={0} max={3} step={0.1} value={fee} onChange={(e) => { setRunning(false); setGeneration(0); setFee(Number(Number(e.target.value).toFixed(1))); }} />
        </label>
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}
