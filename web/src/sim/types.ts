export type Scenario = "low" | "medium" | "high";
export type PolicyId = "P0" | "P1";
export type DriverType = "urgent" | "flexible";
export type Rule = "release" | "hold" | "reciprocal" | "fee_aware";

/** One recorded visit, as returned by GET /api/sessions. */
export interface Visit {
  request_id: string;
  driver_id: string;
  day: number;
  driver_type: DriverType;
  driver_strategy: Rule;
  arrival_slot: number;
  departure_slot: number;
  requested_kwh: number;
  start_slot: number | null;
  finish_slot: number | null;
  release_slot: number | null;
  delivered_kwh: number;
  waiting_slots: number;
  action: string;
  idle_slots: number;
  penalty: number;
  utility: number;
  fully_served: boolean;
  outcome: "completed" | "incomplete" | "unserved";
}

/** A visit with the stall it used (null if it never started charging). */
export interface PlacedVisit extends Visit {
  stall: number | null;
}

export type Place =
  | { kind: "gate" }
  | { kind: "spot"; i: number }
  | { kind: "stall"; i: number }
  | { kind: "gone" };
