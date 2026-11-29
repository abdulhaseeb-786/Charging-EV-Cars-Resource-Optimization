/*
 * The landing journey. Cards lead and the road follows: while a card is pinned for reading the car
 * only creeps, and it drives to the next checkpoint while one card hands over to the next.
 * "World" coordinates describe the road; the camera keeps the car at a fixed height on screen.
 */

export const CHECKPOINTS = 5;
export const CAR_RATIO = 987 / 485; // car image height / width

export interface Layout {
  width: number;
  viewport: number;
  heroHeight: number;
  compact: boolean;
  stops: number[];
  stopX: number[];
  start: { x: number; y: number };
  end: { x: number; y: number };
  roadWidth: number;
  carWidth: number;
  /** Height on screen where the car rides. */
  follow: number;
  path: string;
  /** Hero car pose: centre and width. */
  hero: { x: number; y: number; width: number };
}

export function buildLayout(width: number, viewport: number, wordTop: number, wordHeight: number): Layout {
  const compact = width < 900;
  const heroHeight = Math.max(viewport, compact ? 640 : 700);
  const roadWidth = compact ? 62 : 104;
  const carWidth = compact ? 40 : 66;
  // On phones the cards sit low, so the car rides near the top where it can still be seen.
  const follow = viewport * (compact ? 0.18 : 0.58);

  // The car sits in front of the lower half of the wordmark, like a portrait over a masthead.
  const carTop = wordTop + wordHeight * 0.56;
  const room = heroHeight - carTop - (compact ? 170 : 26);
  const heroCarHeight = Math.max(250, Math.min(room, 640, width * (compact ? 1.05 : 0.62)));
  const hero = { x: width / 2, y: carTop + heroCarHeight / 2, width: heroCarHeight / CAR_RATIO };

  const spacing = Math.max(viewport * 1.3, 900);
  const start = { x: width / 2, y: heroHeight + 60 };
  const stops = Array.from({ length: CHECKPOINTS }, (_, i) => start.y + viewport * 0.9 + spacing * i);
  // The road keeps to the side opposite each card.
  const stopX = stops.map((_, i) => width * (compact ? (i % 2 ? 0.3 : 0.7) : i % 2 ? 0.17 : 0.83));
  const end = { x: width / 2, y: stops[CHECKPOINTS - 1] + spacing * 0.85 };

  const points = [start, ...stops.map((y, i) => ({ x: stopX[i], y })), end];
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const half = (b.y - a.y) / 2;
    // Vertical tangents at both ends give one smooth, continuous wave.
    path += ` C ${a.x} ${a.y + half}, ${b.x} ${b.y - half}, ${b.x} ${b.y}`;
  }

  return { width, viewport, heroHeight, compact, stops, stopX, start, end, roadWidth, carWidth, follow, path, hero };
}

export interface Sample {
  x: number;
  y: number;
  length: number;
}

export function samplePath(d: string, count = 900): Sample[] {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "path");
  node.setAttribute("d", d);
  const total = node.getTotalLength();
  return Array.from({ length: count + 1 }, (_, i) => {
    const length = (total * i) / count;
    const point = node.getPointAtLength(length);
    return { x: point.x, y: point.y, length };
  });
}

/** The path only ever travels downward, so a binary search on y finds the car's position. */
export function atY(samples: Sample[], y: number): Sample {
  let low = 0;
  let high = samples.length - 1;
  while (high - low > 1) {
    const mid = (low + high) >> 1;
    if (samples[mid].y < y) low = mid;
    else high = mid;
  }
  const a = samples[low];
  const b = samples[high];
  const k = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y || 1)));
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, length: a.length + (b.length - a.length) * k };
}

/** Scroll range, measured from the top of the journey, in which a card is pinned. */
export interface Reading {
  from: number;
  to: number;
}

interface Key {
  scroll: number;
  y: number;
  /** True when the stretch that ends at this key is a drive, which eases in and out. */
  drive: boolean;
}

export function buildKeys(layout: Layout, readings: Reading[], lastScroll: number): Key[] {
  const creep = 34;
  const keys: Key[] = [{ scroll: 0, y: layout.follow, drive: false }];
  readings.forEach((reading, i) => {
    keys.push({ scroll: reading.from, y: layout.stops[i] - creep, drive: true });
    keys.push({ scroll: reading.to, y: layout.stops[i] + creep, drive: false });
  });
  keys.push({ scroll: lastScroll, y: layout.end.y, drive: true });
  return keys;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (t: number) => Math.max(0, Math.min(1, t));

function carY(keys: Key[], scroll: number) {
  let i = 1;
  while (i < keys.length - 1 && keys[i].scroll < scroll) i++;
  const a = keys[i - 1];
  const b = keys[i];
  const t = clamp01((scroll - a.scroll) / (b.scroll - a.scroll || 1));
  return a.y + (b.y - a.y) * (b.drive ? smooth(t) : t);
}

/** How far the scroll is outside a card's reading range, in pixels. */
export const distanceFrom = (reading: Reading, scroll: number) =>
  Math.max(0, reading.from - scroll, scroll - reading.to);

export interface Frame {
  /** World y at the top of the screen. */
  camera: number;
  /** Car centre on screen. */
  car: { x: number; y: number; width: number; rotation: number };
  /** World y of the car, used to light checkpoints. */
  worldY: number;
  /** Length of road already driven. */
  driven: number;
}

export function frameAt(layout: Layout, samples: Sample[], keys: Key[], scroll: number): Frame {
  const worldY = carY(keys, scroll);
  const onRoad = Math.max(layout.start.y, Math.min(layout.end.y, worldY));
  const here = atY(samples, onRoad);
  const before = atY(samples, Math.max(layout.start.y, onRoad - 26));
  const after = atY(samples, Math.min(layout.end.y, onRoad + 26));
  const heading = ((Math.atan2(after.x - before.x, -(after.y - before.y)) * 180) / Math.PI + 360) % 360;

  // Over the first part of the scroll the hero car shrinks into its place on the road.
  const handover = clamp01(scroll / (layout.viewport * 0.62));
  const ease = smooth(handover);
  const mix = (a: number, b: number) => a + (b - a) * ease;

  return {
    camera: worldY - layout.follow,
    car: {
      x: mix(layout.hero.x, here.x),
      y: mix(layout.hero.y, layout.follow),
      width: mix(layout.hero.width, layout.carWidth),
      rotation: mix(180, heading),
    },
    worldY,
    driven: worldY > layout.start.y ? here.length : 0,
  };
}
