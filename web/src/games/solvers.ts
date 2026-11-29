/* Game theory used by the Games page. Every equilibrium shown there is computed here. */

export type Pair = [number, number];

export const fmt = (v: number, decimals = 2) => String(Number(v.toFixed(decimals)));
export const pair = ([a, b]: Pair) => `(${fmt(a)}, ${fmt(b)})`;

/* ---------- 2x2 matrix games ---------- */

export type Move = "C" | "H";
export const MOVES: Move[] = ["C", "H"];

/** The benchmark stage game (starter_data/benchmark_game.csv). C releases the stall, H holds it. */
export const STAGE: Record<Move, Record<Move, Pair>> = {
  C: { C: [4, 4], H: [0, 6] },
  H: { C: [6, 0], H: [1, 1] },
};

export type Matrix = Pair[][]; // [row][column] -> [row player's number, column player's number]
export type Cell = [number, number];

/** Rows that are best for the row player in a column. */
export const bestRows = (m: Matrix, col: number) => {
  const max = Math.max(...m.map((row) => row[col][0]));
  return m.map((row, r) => (row[col][0] === max ? r : -1)).filter((r) => r >= 0);
};
export const bestCols = (m: Matrix, row: number) => {
  const max = Math.max(...m[row].map((c) => c[1]));
  return m[row].map((c, i) => (c[1] === max ? i : -1)).filter((i) => i >= 0);
};
export const pureNash = (m: Matrix): Cell[] =>
  m.flatMap((row, r) =>
    row.map((_, c): Cell => [r, c]).filter(([, c]) => bestRows(m, c).includes(r) && bestCols(m, r).includes(c)),
  );

/**
 * One player making two choices, so both choices earn the same payoff: the cells where
 * changing either choice on its own does not help.
 */
export const stableCells = (u: number[][]): Cell[] =>
  u.flatMap((row, r) =>
    row
      .map((_, c): Cell => [r, c])
      .filter(([, c]) => u.every((other) => other[c] <= u[r][c]) && row.every((v) => v <= u[r][c])),
  );

/* ---------- game trees ---------- */

export interface TreeNode {
  /** The actions taken to reach this node, for example "LR". */
  id: string;
  player?: 1 | 2;
  payoff?: Pair;
  children?: TreeNode[];
}

export function buildTree(actions: string[], players: (1 | 2)[], payoffs: Record<string, Pair>, id = ""): TreeNode {
  if (id.length === players.length) return { id, payoff: payoffs[id] };
  return {
    id,
    player: players[id.length],
    children: actions.map((a) => buildTree(actions, players, payoffs, id + a)),
  };
}

export const walk = (node: TreeNode): TreeNode[] => [node, ...(node.children ?? []).flatMap(walk)];

export const STAGE_TREE = buildTree(
  ["C", "H"],
  [1, 2],
  { CC: STAGE.C.C, CH: STAGE.C.H, HC: STAGE.H.C, HH: STAGE.H.H },
);

/** starter_data/memory_tree.csv: P1, then P2, then P1 again. */
export const MEMORY_LEAVES: Record<string, Pair> = {
  LLL: [1, 3],
  LLR: [8, 4],
  LRL: [6, 1],
  LRR: [0, 2],
  RLL: [6, 5],
  RLR: [2, 2],
  RRL: [3, 4],
  RRR: [1, 1],
};
export const MEMORY_TREE = buildTree(["L", "R"], [1, 2, 1], MEMORY_LEAVES);

export interface Decision {
  node: string;
  player: 1 | 2;
  options: { id: string; action: string; value: Pair }[];
  chosen: string;
  value: Pair;
}

/** Solves from the last movers upward. Decisions come back in the order they are made. */
export function backwardInduction(root: TreeNode) {
  const value = new Map<string, Pair>();
  const decisions: Decision[] = [];
  const nodes = walk(root);
  nodes.filter((n) => n.payoff).forEach((n) => value.set(n.id, n.payoff!));
  const inner = nodes.filter((n) => n.children).sort((a, b) => b.id.length - a.id.length);
  for (const node of inner) {
    const options = node.children!.map((c) => ({ id: c.id, action: c.id.slice(-1), value: value.get(c.id)! }));
    const mine = node.player! - 1;
    const best = options.reduce((a, b) => (b.value[mine] > a.value[mine] ? b : a));
    value.set(node.id, best.value);
    decisions.push({ node: node.id, player: node.player!, options, chosen: best.id, value: best.value });
  }
  const choice = new Map(decisions.map((d) => [d.node, d.chosen]));
  const path: string[] = [];
  for (let at = root.id; choice.has(at); at = choice.get(at)!) path.push(choice.get(at)!);
  return { decisions, path, payoff: value.get(root.id)! };
}

/* ---------- forgetting the stage: one rule for every node ---------- */

/** P1's payoff for each (first, second) pair when P2 always plays L. */
export const WHEN_P2_PLAYS_L = {
  LL: MEMORY_LEAVES.LLL[0],
  LR: MEMORY_LEAVES.LLR[0],
  RL: MEMORY_LEAVES.RLL[0],
  RR: MEMORY_LEAVES.RLR[0],
} as const;
export type Plan = keyof typeof WHEN_P2_PLAYS_L;
export const PLANS: Plan[] = ["LL", "LR", "RL", "RR"];

export const planOdds = (mode: "mixed" | "behavioral", p = 0.5): Record<Plan, number> =>
  mode === "mixed"
    ? { LL: p, LR: 0, RL: 0, RR: 1 - p }
    : { LL: p * p, LR: p * (1 - p), RL: (1 - p) * p, RR: (1 - p) * (1 - p) };

export const expected = (odds: Record<Plan, number>) =>
  PLANS.reduce((sum, plan) => sum + odds[plan] * WHEN_P2_PLAYS_L[plan], 0);

/* ---------- repeated game ---------- */

export const cooperateForever = (delta: number) => STAGE.C.C[0] / (1 - delta);
export const deviateNow = (delta: number) => STAGE.H.C[0] + (delta * STAGE.H.H[0]) / (1 - delta);
export const THRESHOLD = (STAGE.H.C[0] - STAGE.C.C[0]) / (STAGE.H.C[0] - STAGE.H.H[0]);

/* ---------- Bayesian game (starter_data/bayesian_types.csv) ---------- */

export const PRIOR_URGENT = 0.3;
export type Urgency = "urgent" | "flexible";
export const EXTRA_HOLD: Record<Urgency, number> = { urgent: 0, flexible: 1 };

export const typePayoffs = (type: Urgency, fee: number): Record<Move, Record<Move, number>> => ({
  C: { C: 4, H: 0 },
  H: { C: 6 - fee + EXTRA_HOLD[type], H: 1 - fee + EXTRA_HOLD[type] },
});

/** Expected payoff when the opponent releases if urgent and holds if flexible. */
export function bayesValues(type: Urgency, fee: number) {
  const u = typePayoffs(type, fee);
  const value = (mine: Move) => PRIOR_URGENT * u[mine].C + (1 - PRIOR_URGENT) * u[mine].H;
  return { C: value("C"), H: value("H") };
}
export const PROPOSED: Record<Urgency, Move> = { urgent: "C", flexible: "H" };
export const isBayesNash = (fee: number) =>
  (Object.keys(PROPOSED) as Urgency[]).every((type) => {
    const v = bayesValues(type, fee);
    const other: Move = PROPOSED[type] === "C" ? "H" : "C";
    return v[PROPOSED[type]] >= v[other] - 1e-9;
  });

/* ---------- replicator dynamics ---------- */

export const STEP = 0.05;
export const GENERATIONS = 30;

/** x is the share of the population that releases. */
export const fitness = (x: number, fee: number) => ({
  release: 4 * x,
  hold: (6 - fee) * x + (1 - fee) * (1 - x),
});

export function replicate(fee: number, x0 = 0.5, generations = GENERATIONS) {
  const shares = [x0];
  for (let g = 0; g < generations; g++) {
    const x = shares[g];
    const f = fitness(x, fee);
    shares.push(Math.max(0, Math.min(1, x + STEP * x * (1 - x) * (f.release - f.hold))));
  }
  return shares;
}
