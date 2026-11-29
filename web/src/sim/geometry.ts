import type { Place } from "./types";

/* All coordinates are in lot units; the lot is drawn 1040 wide and scaled to fit. */
export const LOT_WIDTH = 1040;
export const SPOTS_PER_ROW = 13;
export const ROW_PITCH = 240;

export const CAR_W = 58;
export const CAR_H = 120;

export const STALL_Y = 140;
const IN_Y = 365; // entrance lane
const OUT_Y = 290; // exit lane
const GATE_IN = -90;
const GATE_OUT = 1130;
const LINK_X = 48; // connector between the entrance lane and the second-row lane

export const stallX = (i: number) => 195 + i * 130;
export const spotX = (i: number) => 131 + (i % SPOTS_PER_ROW) * 70;
export const spotRow = (i: number) => Math.floor(i / SPOTS_PER_ROW);
export const spotY = (i: number) => 505 + spotRow(i) * ROW_PITCH;
/** Lane that serves a waiting row. */
export const laneY = (row: number) => IN_Y + row * (ROW_PITCH + 20);
export const lotHeight = (rows: number) => 640 + (rows - 1) * ROW_PITCH;

export type Point = [number, number];
interface Segment {
  p: [Point, Point, Point, Point];
  reverse: boolean;
}

const curve = (a: Point, b: Point, c: Point, d: Point, reverse = false): Segment => ({ p: [a, b, c, d], reverse });
const line = (a: Point, d: Point): Segment =>
  curve(
    a,
    [a[0] + (d[0] - a[0]) / 3, a[1] + (d[1] - a[1]) / 3],
    [a[0] + ((d[0] - a[0]) * 2) / 3, a[1] + ((d[1] - a[1]) * 2) / 3],
    d,
  );

/** Cubic segments for a move. `reverse` means the car backs up along that segment. */
export function route(from: Place, to: Place): Segment[] {
  if (from.kind === "gate" && to.kind === "stall") {
    const x = stallX(to.i);
    return [line([GATE_IN, IN_Y], [x - 90, IN_Y]), curve([x - 90, IN_Y], [x, IN_Y], [x, OUT_Y], [x, STALL_Y])];
  }

  if (from.kind === "gate" && to.kind === "spot") {
    const x = spotX(to.i);
    const row = spotRow(to.i);
    const lane = laneY(row);
    const backIn = curve([x + 68, lane], [x, lane], [x, lane + 60], [x, spotY(to.i)], true);
    if (row === 0) return [line([GATE_IN, lane], [x + 68, lane]), backIn];
    return [
      curve([GATE_IN, IN_Y], [20, IN_Y], [LINK_X, IN_Y + 15], [LINK_X, IN_Y + 75]),
      line([LINK_X, IN_Y + 75], [LINK_X, lane - 60]),
      curve([LINK_X, lane - 60], [LINK_X, lane], [70, lane], [110, lane]),
      line([110, lane], [x + 68, lane]),
      backIn,
    ];
  }

  if (from.kind === "spot" && to.kind === "stall") {
    const a = spotX(from.i);
    const b = stallX(to.i);
    const y = spotY(from.i);
    const row = spotRow(from.i);
    const intoStall = (x: number) => curve([x, IN_Y], [b, IN_Y], [b, 300], [b, STALL_Y]);
    if (row === 0) {
      if (Math.abs(b - a) < 170) return [curve([a, y], [a, 330], [b, 340], [b, STALL_Y])];
      const d = Math.sign(b - a);
      return [
        curve([a, y], [a, 410], [a + d * 20, IN_Y], [a + d * 80, IN_Y]),
        line([a + d * 80, IN_Y], [b - d * 80, IN_Y]),
        intoStall(b - d * 80),
      ];
    }
    const lane = laneY(row);
    const turn = Math.max(a - 80, 110);
    return [
      curve([a, y], [a, lane + 40], [a - 20, lane], [turn, lane]),
      line([turn, lane], [110, lane]),
      curve([110, lane], [70, lane], [LINK_X, lane - 25], [LINK_X, lane - 65]),
      line([LINK_X, lane - 65], [LINK_X, IN_Y + 65]),
      curve([LINK_X, IN_Y + 65], [LINK_X, IN_Y], [70, IN_Y], [110, IN_Y]),
      line([110, IN_Y], [b - 80, IN_Y]),
      intoStall(b - 80),
    ];
  }

  if (from.kind === "stall" && to.kind === "gone") {
    const x = stallX(from.i);
    return [
      curve([x, STALL_Y], [x, 240], [x - 10, OUT_Y], [x - 75, OUT_Y], true),
      line([x - 75, OUT_Y], [GATE_OUT, OUT_Y]),
    ];
  }

  if (from.kind === "spot" && to.kind === "gone") {
    const a = spotX(from.i);
    const y = spotY(from.i);
    const row = spotRow(from.i);
    if (row === 0) {
      return [curve([a, y], [a, 370], [a + 20, OUT_Y], [a + 100, OUT_Y]), line([a + 100, OUT_Y], [GATE_OUT, OUT_Y])];
    }
    const lane = laneY(row);
    return [
      curve([a, y], [a, lane + 40], [a - 20, lane], [Math.max(a - 80, 110), lane]),
      line([Math.max(a - 80, 110), lane], [110, lane]),
      curve([110, lane], [70, lane], [LINK_X, lane - 25], [LINK_X, lane - 65]),
      line([LINK_X, lane - 65], [LINK_X, 440]),
      curve([LINK_X, 440], [LINK_X, 300], [60, OUT_Y], [130, OUT_Y]),
      line([130, OUT_Y], [GATE_OUT, OUT_Y]),
    ];
  }
  return [];
}

export interface Pose {
  x: number;
  y: number;
  /** Heading in degrees, clockwise from "nose up". */
  r: number;
}
export interface PathPoint extends Pose {
  length: number;
}

export function sample(segments: Segment[], steps = 30): PathPoint[] {
  const points: PathPoint[] = [];
  let length = 0;
  let previous: Point | null = null;
  for (const { p, reverse } of segments) {
    const [a, b, c, d] = p;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps;
      const u = 1 - t;
      const at = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k];
      const slope = (k: 0 | 1) => 3 * u * u * (b[k] - a[k]) + 6 * u * t * (c[k] - b[k]) + 3 * t * t * (d[k] - c[k]);
      const x = at(0);
      const y = at(1);
      let tx = slope(0);
      let ty = slope(1);
      if (Math.hypot(tx, ty) < 1e-6) {
        tx = d[0] - a[0];
        ty = d[1] - a[1];
      }
      if (reverse) {
        tx = -tx;
        ty = -ty;
      }
      if (previous) length += Math.hypot(x - previous[0], y - previous[1]);
      previous = [x, y];
      points.push({ x, y, r: (Math.atan2(tx, -ty) * 180) / Math.PI, length });
    }
  }
  return points;
}

export function along(points: PathPoint[], fraction: number): Pose {
  const want = fraction * points[points.length - 1].length;
  let i = 1;
  while (i < points.length - 1 && points[i].length < want) i++;
  const a = points[i - 1];
  const b = points[i];
  const k = (want - a.length) / (b.length - a.length || 1);
  const turn = ((((b.r - a.r + 180) % 360) + 360) % 360) - 180;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, r: a.r + turn * k };
}

export function restingPose(place: Place): Pose {
  if (place.kind === "stall") return { x: stallX(place.i), y: STALL_Y, r: 0 };
  if (place.kind === "spot") return { x: spotX(place.i), y: spotY(place.i), r: 0 };
  return { x: GATE_IN, y: IN_Y, r: 90 };
}
