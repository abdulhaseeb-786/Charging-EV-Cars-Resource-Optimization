import { useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { deliveredAt, isHolding, releaseOf, slotTime, STALLS, type Timeline } from "../sim/engine";
import { laneY, LOT_WIDTH, lotHeight, SPOTS_PER_ROW, spotX, spotY, stallX } from "../sim/geometry";
import type { PlacedVisit } from "../sim/types";
import { CarLayer } from "./carLayer";

interface Props {
  visits: PlacedVisit[];
  timeline: Timeline;
  slot: number;
  speed?: number;
  selected?: string | null;
  onSelect?: (driver: string) => void;
  /** Smallest scale before the lot scrolls sideways on narrow screens. */
  minScale?: number;
  /** Scale to fit the parent's width and height, instead of filling its width. */
  fit?: boolean;
}

/** The lot's white kerb adds this much to its width and height. */
const KERB = 8;

export function ParkingLot({
  visits,
  timeline,
  slot,
  speed = 1,
  selected = null,
  onSelect,
  minScale = 0.62,
  fit = false,
}: Props) {
  const reduce = useReducedMotion();
  const wrap = useRef<HTMLDivElement>(null);
  const carRoot = useRef<HTMLDivElement>(null);
  const layer = useRef<CarLayer | null>(null);
  const shown = useRef<{ timeline: Timeline; slot: number } | null>(null);
  const select = useRef(onSelect);
  select.current = onSelect;
  const [scale, setScale] = useState(1);

  const rows = Math.max(1, Math.ceil(timeline.spotsNeeded / SPOTS_PER_ROW));
  const height = lotHeight(rows);
  const places = timeline.frames[slot];

  useEffect(() => {
    const cars = new CarLayer(carRoot.current!, (id) => select.current?.(id));
    layer.current = cars;
    return () => {
      cars.clear();
      shown.current = null;
    };
  }, []);

  useEffect(() => {
    const previous = shown.current;
    const sameDay = previous?.timeline === timeline;
    if (!sameDay) layer.current!.clear();
    // Only a single step forward is driven; any other jump snaps into place.
    const animate = !reduce && sameDay && slot === previous!.slot + 1;
    if (!sameDay || slot !== previous!.slot) layer.current!.show(places, visits, animate, speed);
    shown.current = { timeline, slot };
  }, [timeline, slot, places, visits, speed, reduce]);

  useEffect(() => {
    layer.current?.select(selected);
  }, [selected, slot, timeline]);

  useEffect(() => {
    const node = wrap.current!;
    const observer = new ResizeObserver(([entry]) => {
      const across = (entry.contentRect.width - KERB) / LOT_WIDTH;
      setScale(
        fit
          ? Math.max(0.1, Math.min(across, (entry.contentRect.height - KERB) / height))
          : Math.max(minScale, across),
      );
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [minScale, fit, height]);

  return (
    <div className={fit ? "lot-wrap is-fit" : "lot-wrap"} ref={wrap}>
      {/* The sizer takes the scaled size, so the unscaled lot never widens the page. */}
      <div className="lot-sizer" style={{ width: LOT_WIDTH * scale + KERB, height: height * scale + KERB }}>
      <div className="lot" style={{ width: LOT_WIDTH, height, transform: `scale(${scale})` }}>
        <div className="aisle" style={{ top: 256, height: 146 }} />
        <div className="lane-dash" style={{ top: 327 }} />
        {rows > 1 && <div className="aisle" style={{ top: laneY(1) - 38, height: 76 }} />}

        {Array.from({ length: STALLS }, (_, i) => {
          const visit = visits.find((v) => {
            const place = places.get(v.driver_id);
            return place?.kind === "stall" && place.i === i;
          });
          const holding = !!visit && isHolding(visit, slot);
          const tone = !visit ? "free" : holding ? "hold" : visit.driver_type;
          const got = visit ? deliveredAt(visit, slot) : 0;
          return (
            <div key={i}>
              <div className={`charger tone-${tone}`} style={{ left: stallX(i) - 24 }} aria-hidden="true">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M13 2 3 14h7l-1 8 10-12h-7z" />
                </svg>
              </div>
              <div className={`stall tone-${tone}`} style={{ left: stallX(i) - 60 }}>
                <b>C0{i + 1}</b>
              </div>
              <div className={`stall-card tone-${tone}`} style={{ left: stallX(i) - 60 }}>
                <div className="stall-row">
                  <b>{visit?.driver_id ?? "Open"}</b>
                  <span className="badge">{!visit ? "Free" : holding ? "Holding" : "Charging"}</span>
                </div>
                <span className="stall-status">
                  {!visit
                    ? "Ready for a car"
                    : holding
                      ? `Until ${slotTime(releaseOf(visit))}`
                      : `${got} of ${visit.requested_kwh} kWh`}
                </span>
                <div className="stall-bar">
                  <i style={{ width: visit ? `${(got / visit.requested_kwh) * 100}%` : 0 }} />
                </div>
              </div>
            </div>
          );
        })}

        {Array.from({ length: rows }, (_, row) => {
          const first = row * SPOTS_PER_ROW;
          return (
            <div key={row}>
              {Array.from({ length: SPOTS_PER_ROW + 1 }, (_, k) => (
                <div key={k} className="bay-line" style={{ left: spotX(first) - 36 + k * 70, top: spotY(first) - 77 }} />
              ))}
              <div className="lot-label waiting-label" style={{ top: spotY(first) + 100 }}>
                {rows > 1 ? (row === 0 ? "Waiting area" : "Overflow waiting") : "Waiting area"}
              </div>
            </div>
          );
        })}

        <div className="lot-label" style={{ left: 12, top: 388 }}>
          Entrance →
        </div>
        <div className="lot-label" style={{ left: 984, top: 264 }}>
          Exit →
        </div>
        <div ref={carRoot} className="car-root" />
      </div>
      </div>
    </div>
  );
}
