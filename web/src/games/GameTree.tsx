import { motion } from "motion/react";
import { useEffect, useRef } from "react";
import { walk, type Pair, type TreeNode, fmt } from "./solvers";

export type EdgeState = "pick" | "look" | "cut" | "off";

interface Props {
  tree: TreeNode;
  label: string;
  /** State of the edge leading into each node, keyed by node id. */
  edges?: Record<string, EdgeState>;
  /** Nodes currently deciding. */
  active?: string[];
  /** Payoffs carried back up to a node once it has been solved. */
  values?: Record<string, Pair>;
  /** Each group of node ids is one information set: the player cannot tell them apart. */
  infoSets?: string[][];
  /** Small text under a leaf, such as its probability. */
  leafNotes?: Record<string, string>;
  /** A play to animate: the ids of the nodes it passes through. */
  play?: { key: number; ids: string[] } | null;
}

const LEAF_GAP = 112;
const LEVEL = 122;
const TOP = 46;

export function layoutTree(tree: TreeNode) {
  const nodes = walk(tree);
  const leaves = nodes.filter((n) => !n.children);
  const at = new Map<string, { x: number; y: number }>();
  leaves.forEach((leaf, i) => at.set(leaf.id, { x: LEAF_GAP * (i + 0.5) + 14, y: TOP + leaf.id.length * LEVEL }));
  [...nodes]
    .filter((n) => n.children)
    .sort((a, b) => b.id.length - a.id.length)
    .forEach((n) => {
      const kids = n.children!.map((c) => at.get(c.id)!);
      at.set(n.id, { x: (kids[0].x + kids[kids.length - 1].x) / 2, y: TOP + n.id.length * LEVEL });
    });
  const depth = Math.max(...leaves.map((l) => l.id.length));
  return { nodes, at, width: leaves.length * LEAF_GAP + 28, height: TOP + depth * LEVEL + 62 };
}

export function GameTree({ tree, label, edges = {}, active = [], values = {}, infoSets = [], leafNotes, play }: Props) {
  const { nodes, at, width, height } = layoutTree(tree);

  // On narrow screens the tree scrolls sideways; start with the opening node in the middle.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
  }, [tree]);

  // Two pairs that interleave along one row are drawn as arcs, one over and one under.
  const interleaved = infoSets.length === 2 && infoSets.every((ids) => ids.length === 2);

  const setOutline = (ids: string[], index: number) => {
    const points = ids.map((id) => at.get(id)!);
    // A set that joins the root to the bottom row loops round the outside, as drawn in the notes.
    if (ids[0] === "" && ids.length > 2) {
      const [root, first, ...rest] = points;
      return `M ${root.x} ${root.y} C ${first.x - 4} ${root.y}, ${first.x - 56} ${first.y - 150}, ${first.x} ${first.y} ${rest
        .map((p) => `L ${p.x} ${p.y}`)
        .join(" ")}`;
    }
    if (interleaved) {
      const [a, b] = points;
      const bend = index === 0 ? -92 : 74;
      return `M ${a.x} ${a.y} C ${a.x + 30} ${a.y + bend}, ${b.x - 30} ${b.y + bend}, ${b.x} ${b.y}`;
    }
    return `M ${points.map((p) => `${p.x} ${p.y}`).join(" L ")}`;
  };

  return (
    <div className="tree-scroll" ref={scroller}>
      <svg className="tree" viewBox={`0 0 ${width} ${height}`} style={{ minWidth: width * 0.68, maxWidth: width * 1.12 }} role="img" aria-label={label}>
        {infoSets.map((ids, i) => (
          <motion.g key={ids.join("|")} className={`info set-${i}${interleaved ? " arc" : ""}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.15 }}>
            <path className="info-band" d={setOutline(ids, i)} />
            <path className="info-line" d={setOutline(ids, i)} />
            {interleaved &&
              ids.map((id) => <circle key={id} className="info-halo" cx={at.get(id)!.x} cy={at.get(id)!.y} r="30" />)}
          </motion.g>
        ))}

        {nodes.map((n) =>
          n.children?.map((c) => {
            const a = at.get(n.id)!;
            const b = at.get(c.id)!;
            const state = edges[c.id];
            const end = c.children ? b.y - 22 : b.y - 20;
            const mx = a.x + (b.x - a.x) * 0.5;
            const my = (a.y + 22 + end) / 2;
            return (
              <g key={c.id} className={`edge ${state ?? ""}`}>
                <line x1={a.x} y1={a.y + 22} x2={b.x} y2={end} />
                {state === "pick" && (
                  <motion.line
                    className="draw"
                    x1={a.x}
                    y1={a.y + 22}
                    x2={b.x}
                    y2={end}
                    initial={{ pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.55, ease: "easeOut" }}
                  />
                )}
                <circle className="edge-tag" cx={mx} cy={my} r="13" />
                <text x={mx} y={my + 5}>
                  {c.id.slice(-1)}
                </text>
                {state === "cut" && <path className="slash" d={`M ${mx - 16} ${my + 14} L ${mx + 16} ${my - 14}`} />}
              </g>
            );
          }),
        )}

        {nodes.map((n) => {
          const p = at.get(n.id)!;
          if (!n.children) {
            const on = edges[n.id] === "pick";
            return (
              <g key={n.id} className={`leaf${on ? " on" : ""}${edges[n.id] === "off" || edges[n.id] === "cut" ? " off" : ""}`}>
                <rect x={p.x - 42} y={p.y - 18} width="84" height="36" rx="8" />
                <text x={p.x} y={p.y + 5}>
                  <tspan>(</tspan>
                  <tspan className="u1">{fmt(n.payoff![0])}</tspan>
                  <tspan>, </tspan>
                  <tspan className="u2">{fmt(n.payoff![1])}</tspan>
                  <tspan>)</tspan>
                </text>
                {leafNotes?.[n.id] && (
                  <text className="leaf-note" x={p.x} y={p.y + 38}>
                    {leafNotes[n.id]}
                  </text>
                )}
              </g>
            );
          }
          const value = values[n.id];
          return (
            <g key={n.id || "root"} className={`node p${n.player}${active.includes(n.id) ? " active" : ""}`}>
              <circle cx={p.x} cy={p.y} r="22" />
              <text x={p.x} y={p.y + 5}>
                P{n.player}
              </text>
              {value && (
                <motion.g initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
                  <rect className="value-box" x={p.x + 26} y={p.y - 30} width="62" height="22" rx="4" />
                  <text className="value-text" x={p.x + 57} y={p.y - 15}>
                    {fmt(value[0])}, {fmt(value[1])}
                  </text>
                </motion.g>
              )}
            </g>
          );
        })}

        {play && (
          <motion.circle
            key={play.key}
            className="marble"
            r="10"
            initial={{ cx: at.get(play.ids[0])!.x, cy: at.get(play.ids[0])!.y }}
            animate={{ cx: play.ids.map((id) => at.get(id)!.x), cy: play.ids.map((id) => at.get(id)!.y) }}
            transition={{ duration: 1.1, ease: "easeInOut" }}
          />
        )}
      </svg>
    </div>
  );
}
