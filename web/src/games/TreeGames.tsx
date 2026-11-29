/* Notes pages 1-4: the matrix game, the sequential game and the three memory trees. */
import { useMemo, useState } from "react";
import { Segmented } from "../components/Segmented";
import { GameTree, type EdgeState } from "./GameTree";
import {
  backwardInduction, bestCols, bestRows, fmt, MEMORY_TREE, MOVES, pair, pureNash, stableCells, STAGE, STAGE_TREE,
  type Cell, type Decision, type Pair, type TreeNode,
} from "./solvers";
import { Coach, Matrix, Payoff, useSteps, type Step } from "./widgets";

const STAGE_MATRIX = MOVES.map((a) => MOVES.map((b) => STAGE[a][b]));
const NAME = { C: "release (C)", H: "hold (H)" } as const;

/* ---------- 1. normal form ---------- */

function nashSteps() {
  const checks = [
    ...[0, 1].map((col) => ({ player: 1, fixed: col, look: [[0, col], [1, col]] as Cell[], best: [bestRows(STAGE_MATRIX, col)[0], col] as Cell })),
    ...[0, 1].map((row) => ({ player: 2, fixed: row, look: [[row, 0], [row, 1]] as Cell[], best: [row, bestCols(STAGE_MATRIX, row)[0]] as Cell })),
  ];
  return checks;
}

export function NormalForm() {
  const checks = useMemo(nashSteps, []);
  const equilibria = useMemo(() => pureNash(STAGE_MATRIX), []);
  const control = useSteps(7);
  const { step } = control;
  const [probe, setProbe] = useState<Cell | null>(null);

  const done = checks.slice(0, Math.min(step, 4));
  const current = step >= 1 && step <= 4 ? checks[step - 1] : null;

  const steps: Step[] = [
    { title: "Two drivers choose at once", body: <p>Each can release (C) or hold (H) without knowing the other’s choice. In every cell, the first number is P1’s payoff and the second is P2’s.</p> },
    ...checks.map((c): Step => {
      const other = MOVES[c.fixed];
      const values = c.look.map(([r, col]) => STAGE_MATRIX[r][col][c.player - 1]);
      const winner = MOVES[c.player === 1 ? c.best[0] : c.best[1]];
      return {
        title: `If P${c.player === 1 ? 2 : 1} plays ${other}`,
        body: (
          <p>
            P{c.player} compares <b>C = {values[0]}</b> with <b>H = {values[1]}</b>. The best response is to <b>{NAME[winner]}</b>, so that number is underlined.
          </p>
        ),
      };
    }),
    {
      title: "Where both are best responses",
      body: (
        <p>
          Only the cell with <b>both numbers underlined</b> is a Nash equilibrium: <b>(H, H)</b> with payoffs <Payoff v={STAGE.H.H} />. Neither driver gains by changing alone.
        </p>
      ),
    },
    {
      title: "Why this is a dilemma",
      body: (
        <p>
          Cooperating at <b>(C, C)</b> would pay <Payoff v={STAGE.C.C} />, better for both. But each driver can grab <b>6</b> by holding while the other releases, so both hold and end at <Payoff v={STAGE.H.H} />.
        </p>
      ),
    },
  ];

  let verdict = "Select any cell to test whether it is an equilibrium.";
  if (probe) {
    const [r, c] = probe;
    const moves: string[] = [];
    if (!bestRows(STAGE_MATRIX, c).includes(r)) moves.push(`P1 gains by switching to ${MOVES[1 - r]} (${STAGE_MATRIX[r][c][0]} to ${STAGE_MATRIX[1 - r][c][0]})`);
    if (!bestCols(STAGE_MATRIX, r).includes(c)) moves.push(`P2 gains by switching to ${MOVES[1 - c]} (${STAGE_MATRIX[r][c][1]} to ${STAGE_MATRIX[r][1 - c][1]})`);
    verdict = moves.length ? `(${MOVES[r]}, ${MOVES[c]}) is not stable: ${moves.join(", and ")}.` : `(${MOVES[r]}, ${MOVES[c]}) is a Nash equilibrium: neither player gains by switching alone.`;
  }

  return (
    <div className="lesson">
      <div className="panel board">
        <Matrix
          rows={["C", "H"]}
          cols={["C", "H"]}
          cells={STAGE_MATRIX}
          rowTitle="Player 1"
          colTitle="Player 2"
          look={current?.look ?? (step === 6 ? [[0, 0]] : [])}
          best1={done.filter((d) => d.player === 1).map((d) => d.best)}
          best2={done.filter((d) => d.player === 2).map((d) => d.best)}
          equilibria={step >= 5 ? equilibria : []}
          selected={probe}
          onPick={setProbe}
        />
        <p className="board-note" aria-live="polite">{verdict}</p>
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}

/* ---------- shared: walking a tree backwards ---------- */

function inductionView(tree: TreeNode, decisions: Decision[], path: string[], step: number) {
  // step 0 is the untouched tree, steps 1..n solve one node each, step n+1 traces the path
  const edges: Record<string, EdgeState> = {};
  const values: Record<string, Pair> = {};
  const solved = decisions.slice(0, Math.max(0, Math.min(step, decisions.length)));
  for (const d of solved) {
    values[d.node] = d.value;
    for (const o of d.options) edges[o.id] = o.id === d.chosen ? "pick" : "cut";
  }
  const current = step >= 1 && step <= decisions.length ? decisions[step - 1] : null;
  if (step > decisions.length) {
    for (const id of Object.keys(edges)) if (edges[id] === "pick" && !path.includes(id)) edges[id] = "off";
  }
  return { edges, values, active: current ? [current.node] : [], tree };
}

const historyText = (id: string) =>
  id === "" ? "At the start" : `After ${id.split("").map((a, i) => `${i % 2 ? "P2" : "P1"} plays ${a}`).join(" and ")}`;

function decisionStep(d: Decision): Step {
  const mine = d.player - 1;
  return {
    title: `${historyText(d.node)}, P${d.player} chooses`,
    body: (
      <p>
        P{d.player} reads only the <b className={`u${d.player}`}>{d.player === 1 ? "first" : "second"} number</b>:{" "}
        {d.options.map((o, i) => (
          <span key={o.id}>
            {i > 0 && " against "}
            <b>
              {o.action} = {fmt(o.value[mine])}
            </b>
          </span>
        ))}
        . P{d.player} picks <b>{d.chosen.slice(-1)}</b> and crosses out the other branch. The payoff <Payoff v={d.value} /> moves up to this node.
      </p>
    ),
  };
}

/* ---------- 2. extensive form ---------- */

const SEEN = [
  { value: "seen", label: "P2 sees P1’s move" },
  { value: "hidden", label: "P2 can’t see it" },
] as const;

export function Extensive() {
  const [mode, setMode] = useState<"seen" | "hidden">("seen");
  const solved = useMemo(() => backwardInduction(STAGE_TREE), []);
  const control = useSteps(mode === "seen" ? solved.decisions.length + 2 : 4, mode);
  const { step } = control;

  let steps: Step[];
  let view: { edges: Record<string, EdgeState>; values: Record<string, Pair>; active: string[] };
  let infoSets: string[][] = [];

  if (mode === "seen") {
    view = inductionView(STAGE_TREE, solved.decisions, solved.path, step);
    steps = [
      { title: "P1 moves first", body: <p>P2 sees that move before choosing. We solve it by <b>backward induction</b>: decide the last moves first, then work up.</p> },
      ...solved.decisions.map(decisionStep),
      {
        title: "The equilibrium path",
        body: (
          <>
            <p>The path is <b>P1 plays H, then P2 plays H</b>, with payoffs <Payoff v={solved.payoff} />.</p>
            <dl className="facts">
              <dt>P1’s strategies</dt><dd>{"{C, H}"}</dd>
              <dt>P2’s strategies</dt><dd>{"{CC, CH, HC, HH}"}</dd>
              <dt>Subgame perfect equilibrium</dt><dd>{"{H, HH}"}</dd>
            </dl>
            <p>HH means P2 holds after either move.</p>
          </>
        ),
      },
    ];
  } else {
    infoSets = [["C", "H"]];
    const edges: Record<string, EdgeState> = {};
    if (step >= 2) for (const n of ["C", "H"]) { edges[n + "H"] = "pick"; edges[n + "C"] = "cut"; }
    if (step >= 3) { edges.H = "pick"; edges.C = "cut"; edges.CH = "off"; }
    view = { edges, values: {}, active: step === 1 || step === 2 ? ["C", "H"] : step === 3 ? [""] : [] };
    steps = [
      { title: "P2 can’t see P1’s move", body: <p>The band joins P2’s two nodes into one <b>information set</b>. P2 can’t tell them apart, so there is no separate subgame to solve.</p> },
      { title: "One choice for both nodes", body: <p>P2’s strategies shrink to <b>{"{C, H}"}</b>. This is the same 2×2 game as the matrix.</p> },
      { title: "H wins at either node", body: <p>On the left H pays P2 <b>6</b> rather than 4. On the right it pays <b>1</b> rather than 0. So P2 holds, whatever P1 did.</p> },
      { title: "P1 holds too", body: <p>Against H, P1 gets 1 by holding and 0 by releasing. The result is <b>(H, H)</b> with payoffs <Payoff v={STAGE.H.H} />.</p> },
    ];
  }

  return (
    <div className="lesson">
      <div className="panel board">
        <Segmented label="What P2 knows" value={mode} options={SEEN} onChange={setMode} />
        <GameTree tree={STAGE_TREE} label="Sequential release or hold game" infoSets={infoSets} {...view} />
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}

/* ---------- 3. memory trees ---------- */

const MEMORY = [
  { value: "full", label: "Full information" },
  { value: "action", label: "Forgets own first move" },
  { value: "stage", label: "Forgets the stage" },
] as const;

const WHEN_L: Pair[][] = [[[1, 3], [8, 4]], [[6, 5], [2, 2]]];
const WHEN_R: Pair[][] = [[[6, 1], [0, 2]], [[3, 4], [1, 1]]];
const own = (m: Pair[][]) => m.map((row) => row.map((c) => c[0]));

/** The two tables on notes page 3, read as written or with P1's payoff only. */
function RecallTables({ step }: { step: number }) {
  const [reading, setReading] = useState<"notes" | "own">("notes");
  const tables = [
    { title: "When P2 played L", rows: ["First L", "First R"], histories: ["LL", "RL"], cells: WHEN_L, show: step >= 2 },
    { title: "When P2 played R", rows: ["First L", "First R"], histories: ["LR", "RR"], cells: WHEN_R, show: step >= 3 },
  ];
  return (
    <div className="recall">
      <Segmented
        label="How to read the tables"
        value={reading}
        options={[{ value: "notes", label: "As in the notes" }, { value: "own", label: "P1’s payoff only" }] as const}
        onChange={setReading}
      />
      <div className="recall-tables">
        {tables.map((t) => {
          const eq = reading === "notes" ? pureNash(t.cells) : stableCells(own(t.cells));
          const marked = t.show;
          return (
            <figure key={t.title}>
              <figcaption>{t.title}</figcaption>
              <Matrix
                rows={t.histories}
                cols={["L", "R"]}
                cells={t.cells}
                rowTitle="History"
                colTitle="Second move"
                dimSecond={reading === "own"}
                best1={marked ? [0, 1].map((c): Cell => [bestRows(t.cells, c)[0], c]) : []}
                best2={marked && reading === "notes" ? [0, 1].map((r): Cell => [r, bestCols(t.cells, r)[0]]) : []}
                equilibria={marked ? eq : []}
              />
              <p>{marked ? (eq.length === 0 ? "No NE" : eq.length === 1 ? "1 stable cell" : `${eq.length} NE`) : "Not checked yet"}</p>
            </figure>
          );
        })}
      </div>
      <p className="check-note">
        <b>Worth checking:</b> P1 makes both moves in these tables, and the second number is P2’s payoff. With P1’s payoff
        only, the first table still has 2 stable cells, but the second has 1 (the cell worth 6), where the notes say “No NE”.
      </p>
    </div>
  );
}

export function MemoryTrees() {
  const [mode, setMode] = useState<"full" | "action" | "stage">("full");
  const solved = useMemo(() => backwardInduction(MEMORY_TREE), []);
  const count = mode === "full" ? solved.decisions.length + 2 : mode === "action" ? 4 : 5;
  const control = useSteps(count, mode);
  const { step } = control;

  let steps: Step[];
  let view: { edges: Record<string, EdgeState>; values: Record<string, Pair>; active: string[] } = { edges: {}, values: {}, active: [] };
  let infoSets: string[][] = [];

  if (mode === "full") {
    view = inductionView(MEMORY_TREE, solved.decisions, solved.path, step);
    steps = [
      { title: "Everyone remembers everything", body: <p>P1 moves, P2 answers, then P1 moves again. Each knows the whole history, so we solve from the bottom up.</p> },
      ...solved.decisions.map(decisionStep),
      { title: "The selected path", body: <p>Following the chosen branches from the top gives <b>L, L, R</b>, with payoffs <Payoff v={solved.payoff} />.</p> },
    ];
  } else if (mode === "action") {
    infoSets = [["LL", "RL"], ["LR", "RR"]];
    view.active = step === 1 ? ["LL", "RL", "LR", "RR"] : step === 2 ? ["LL", "RL"] : step === 3 ? ["LR", "RR"] : [];
    steps = [
      { title: "P1 forgets the first move", body: <p>At the third move, P1 still sees what P2 did but not P1’s own opening. The game has <b>imperfect recall</b>.</p> },
      { title: "Which nodes look alike", body: <p>If P2 played L, P1 can’t tell history <b>LL</b> from <b>RL</b>. If P2 played R, <b>LR</b> and <b>RR</b> look the same. One move must serve both nodes in a band.</p> },
      { title: "The table after P2 plays L", body: <p>Rows are P1’s forgotten first move; columns are the second. Two cells survive: <b>(8, 4)</b> and <b>(6, 5)</b>, the notes’ “2 NE”.</p> },
      { title: "The table after P2 plays R", body: <p>Checked the way the notes do it, no cell has both numbers underlined: <b>“No NE”</b>. Switch the table to P1’s payoff only to compare.</p> },
    ];
  } else {
    infoSets = [["", "LL", "LR", "RL", "RR"]];
    const edges: Record<string, EdgeState> = {};
    const off = (ids: string[]) => ids.forEach((id) => (edges[id] = "off"));
    if (step >= 2) off(["LR", "RR", "LRL", "LRR", "RRL", "RRR"]);
    if (step === 2) ["L", "LL", "LLL"].forEach((id) => (edges[id] = "pick"));
    if (step === 3) ["R", "RL", "RLR"].forEach((id) => (edges[id] = "pick"));
    view = { edges, values: {}, active: step === 1 ? ["", "LL", "LR", "RL", "RR"] : step === 2 ? ["", "LL"] : step === 3 ? ["", "RL"] : [] };
    steps = [
      { title: "P1 forgets the stage", body: <p>As drawn in the notes, one band covers the opening node and all four final nodes. P1 can’t tell whether this is the first move or the last.</p> },
      { title: "One rule everywhere", body: <p>Because the nodes look alike, P1 needs a rule that works the same at every one of them. For the comparison that follows, P2 always plays <b>L</b>.</p> },
      { title: "Always L", body: <p>The play goes L, L, L and pays P1 <b>{pair([1, 3])}</b>: just <b className="u1">1</b>.</p> },
      { title: "Always R", body: <p>The play goes R, L, R and pays <b>{pair([2, 2])}</b>: P1 gets <b className="u1">2</b>. A fixed plan can never reach the payoffs of 8 or 6.</p> },
      { title: "Randomising changes that", body: <p>A fresh coin toss at each node can mix L and R along one path, which reaches 8 and 6. The next game, <b>Mixed vs behavioral</b>, works this out.</p> },
    ];
  }

  return (
    <div className="lesson">
      <div className="panel board">
        <Segmented label="What P1 remembers" value={mode} options={MEMORY} onChange={setMode} />
        <GameTree tree={MEMORY_TREE} label="Three move memory game" infoSets={infoSets} {...view} />
        {mode === "action" && <RecallTables step={step} />}
      </div>
      <Coach steps={steps} control={control} />
    </div>
  );
}
