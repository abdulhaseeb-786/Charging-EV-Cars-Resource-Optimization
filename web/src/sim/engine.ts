import type { Place, PlacedVisit, Visit } from "./types";

export const STALLS = 6;
export const LAST_SLOT = 16;
export const KWH_PER_SLOT = 3;

export const slotTime = (slot: number) => {
  const minutes = 480 + slot * 30;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
};

/** Slot at which a charging car gives up its stall. */
export const releaseOf = (v: Visit) => v.release_slot ?? v.departure_slot;

/** Same first-free-charger assignment as the API's /api/operations endpoint. */
export function assignStalls(visits: Visit[]): PlacedVisit[] {
  const freeAt: number[] = Array(STALLS).fill(0);
  const stallOf = new Map<string, number>();
  visits
    .filter((v) => v.start_slot !== null)
    .sort(
      (a, b) =>
        a.start_slot! - b.start_slot! || a.arrival_slot - b.arrival_slot || a.request_id.localeCompare(b.request_id),
    )
    .forEach((v) => {
      const i = freeAt.findIndex((ready) => ready <= v.start_slot!);
      if (i < 0) throw new Error(`No free charger for ${v.request_id}`);
      stallOf.set(v.request_id, i);
      freeAt[i] = releaseOf(v);
    });
  return visits.map((v) => ({ ...v, stall: stallOf.get(v.request_id) ?? null }));
}

export interface Timeline {
  /** frames[slot] maps driver id to where that car is at the slot. */
  frames: Map<string, Place>[];
  /** Highest waiting-spot index used, plus one. */
  spotsNeeded: number;
}

export function buildTimeline(visits: PlacedVisit[]): Timeline {
  const spotOf = new Map<string, number>();
  const frames: Map<string, Place>[] = [];
  let spotsNeeded = 0;
  for (let slot = 0; slot <= LAST_SLOT; slot++) {
    const places = new Map<string, Place>();
    const waiting = visits
      .filter(
        (v) =>
          v.arrival_slot <= slot && slot < v.departure_slot && (v.start_slot === null || v.start_slot > slot),
      )
      .sort((a, b) => a.arrival_slot - b.arrival_slot || a.driver_id.localeCompare(b.driver_id));
    const stillWaiting = new Set(waiting.map((v) => v.driver_id));
    for (const id of [...spotOf.keys()]) if (!stillWaiting.has(id)) spotOf.delete(id);
    // A car keeps its parking spot for as long as it waits.
    for (const v of waiting) {
      if (!spotOf.has(v.driver_id)) {
        const used = new Set(spotOf.values());
        let k = 0;
        while (used.has(k)) k++;
        spotOf.set(v.driver_id, k);
      }
      const i = spotOf.get(v.driver_id)!;
      spotsNeeded = Math.max(spotsNeeded, i + 1);
      places.set(v.driver_id, { kind: "spot", i });
    }
    for (const v of visits) {
      if (v.start_slot !== null && v.start_slot <= slot && slot < releaseOf(v)) {
        places.set(v.driver_id, { kind: "stall", i: v.stall! });
      }
    }
    frames.push(places);
  }
  return { frames, spotsNeeded };
}

export const isHolding = (v: Visit, slot: number) =>
  v.start_slot !== null && v.finish_slot !== null && slot >= v.finish_slot && slot < releaseOf(v);

export const deliveredAt = (v: Visit, slot: number) =>
  v.start_slot === null ? 0 : Math.min(v.requested_kwh, Math.max(0, slot - v.start_slot) * KWH_PER_SLOT);

/* ---------- explaining decisions ---------- */

export const RULE_NAME = {
  release: "Release",
  hold: "Always hold",
  reciprocal: "Reciprocal",
  fee_aware: "Fee-aware",
} as const;

/** Idle benefit per slot, from drivers_private.csv. */
export const IDLE_BENEFIT = { urgent: 1, flexible: 2 } as const;

/** Longest hold the driver could legally choose after finishing. */
export const legalHold = (v: Visit) =>
  v.finish_slot === null ? 0 : Math.max(0, Math.min(2, v.departure_slot - v.finish_slot));

/**
 * Plain-language reason for a finished driver's hold or release.
 * `previous` is the driver's visit before this one; only the reciprocal rule uses it.
 */
export function explain(v: Visit, fee: number, previous?: Visit | null): string {
  if (legalHold(v) === 0) return "Finished at its departure time, so there was no time to hold.";
  switch (v.driver_strategy) {
    case "release":
      return "Release rule: leaves as soon as charging ends.";
    case "hold":
      return "Always-hold rule: takes the longest hold allowed. The idle fee does not change it.";
    case "reciprocal": {
      if (previous === undefined) return "Reciprocal rule: releases after a good last visit, otherwise holds 1 slot.";
      if (previous === null) return "Reciprocal rule: this is the first visit, so it releases.";
      const good = previous.fully_served && previous.waiting_slots <= 2;
      const what = previous.fully_served
        ? `got a full charge after waiting ${previous.waiting_slots} slots`
        : "did not get a full charge";
      return `Reciprocal rule: on day ${previous.day} it ${what}. ${
        good ? "That was a good visit, so it releases." : "That was a bad visit, so it holds 1 slot."
      }`;
    }
    case "fee_aware": {
      const benefit = IDLE_BENEFIT[v.driver_type];
      return benefit > fee
        ? `Fee-aware rule: staying is worth ${benefit} a slot and the fee is ${fee}, so it holds.`
        : `Fee-aware rule: staying is worth ${benefit} a slot and the fee is ${fee}, so it releases.`;
    }
  }
}

export interface SimEvent {
  slot: number;
  tone: "hold" | "release" | "lost";
  title: string;
  detail: string;
  driver: string;
}

export function eventsAt(visits: PlacedVisit[], slot: number, fee: number): SimEvent[] {
  const events: SimEvent[] = [];
  for (const v of visits) {
    const stall = v.stall === null ? "" : `C0${v.stall + 1}`;
    const held = v.action.startsWith("hold");
    const base = { slot, driver: v.driver_id };
    if (v.start_slot !== null && v.finish_slot === slot && held) {
      const cost = v.penalty ? `, fee ${v.penalty} pts` : "";
      events.push({
        ...base,
        tone: "hold",
        title: `${v.driver_id} holds ${stall}`,
        detail: `${RULE_NAME[v.driver_strategy]} rule. Stays ${v.idle_slots * 30} min${cost}.`,
      });
    }
    if (v.start_slot !== null && releaseOf(v) === slot) {
      if (v.action === "release") {
        events.push({ ...base, tone: "release", title: `${v.driver_id} releases ${stall}`, detail: explain(v, fee) });
      } else if (v.action === "incomplete") {
        events.push({
          ...base,
          tone: "lost",
          title: `${v.driver_id} leaves ${stall}`,
          detail: "Departure time reached before a full charge.",
        });
      } else {
        events.push({ ...base, tone: "release", title: `${v.driver_id} frees ${stall}`, detail: "The hold is over." });
      }
    }
    if (v.start_slot === null && v.departure_slot === slot) {
      events.push({
        ...base,
        tone: "lost",
        title: `${v.driver_id} gives up`,
        detail: "Departure time reached while still waiting.",
      });
    }
  }
  return events;
}

export function tally(visits: PlacedVisit[], places: Map<string, Place>, slot: number) {
  return {
    waiting: [...places.values()].filter((p) => p.kind === "spot").length,
    holding: visits.filter((v) => isHolding(v, slot)).length,
    served: visits.filter((v) => v.start_slot !== null && releaseOf(v) <= slot && v.action !== "incomplete").length,
    lost: visits.filter(
      (v) =>
        (v.start_slot === null && v.departure_slot <= slot) || (v.action === "incomplete" && releaseOf(v) <= slot),
    ).length,
  };
}
