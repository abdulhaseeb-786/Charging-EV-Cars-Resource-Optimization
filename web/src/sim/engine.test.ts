import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { assignStalls, buildTimeline, explain, legalHold, tally } from "./engine";
import { route, sample, restingPose, SPOTS_PER_ROW } from "./geometry";
import type { Place, Visit } from "./types";

function loadRun(seed: number, policy: string, scenario: string): Visit[] {
  const url = new URL(`../../../outputs/visits/main_seed${seed}_${policy}_${scenario}.csv`, import.meta.url);
  const [head, ...lines] = readFileSync(url, "utf-8").trim().split(/\r?\n/);
  const keys = head.split(",");
  const text = new Set(["request_id", "driver_id", "scenario", "driver_type", "driver_strategy", "action"]);
  return lines.map((line) => {
    const row: Record<string, unknown> = {};
    line.split(",").forEach((cell, i) => {
      row[keys[i]] = text.has(keys[i]) ? cell : cell === "" ? null : Number.isNaN(Number(cell)) ? cell : Number(cell);
    });
    const full = String(row.fully_served).toLowerCase();
    row.fully_served = full === "1" || full === "true";
    return row as unknown as Visit;
  });
}

const runs = [0, 1, 2, 3, 4].flatMap((seed) =>
  ["P0", "P1"].flatMap((policy) => ["low", "medium", "high"].map((scenario) => ({ seed, policy, scenario }))),
);

describe("parking lot engine on every recorded main run", () => {
  it("never double-books a stall or a waiting spot, and two rows always fit", () => {
    let days = 0;
    for (const run of runs) {
      const all = loadRun(run.seed, run.policy, run.scenario);
      for (let day = 1; day <= 60; day++) {
        const visits = assignStalls(all.filter((v) => v.day === day));
        const { frames, spotsNeeded } = buildTimeline(visits);
        expect(spotsNeeded).toBeLessThanOrEqual(2 * SPOTS_PER_ROW);
        for (const frame of frames) {
          const taken = [...frame.values()].map((p) => JSON.stringify(p));
          expect(new Set(taken).size).toBe(taken.length);
        }
        const end = tally(visits, frames[16], 16);
        expect(end.served + end.lost).toBe(visits.length);
        expect(frames[16].size).toBe(0);
        days++;
      }
    }
    expect(days).toBe(1800);
  });

  it("has a driving route for every move, ending where the car parks", () => {
    for (const run of runs.filter((r) => r.scenario === "high" && r.seed === 0)) {
      const all = loadRun(run.seed, run.policy, run.scenario);
      for (let day = 1; day <= 60; day++) {
        const { frames } = buildTimeline(assignStalls(all.filter((v) => v.day === day)));
        const last = new Map<string, Place>();
        for (const frame of frames) {
          for (const id of new Set([...last.keys(), ...frame.keys()])) {
            const from: Place = last.get(id) ?? { kind: "gate" };
            const to: Place = frame.get(id) ?? { kind: "gone" };
            if (JSON.stringify(from) !== JSON.stringify(to)) {
              const path = sample(route(from, to));
              expect(path.length, `${from.kind} to ${to.kind}`).toBeGreaterThan(1);
              if (to.kind !== "gone") {
                expect(path.at(-1)!.x).toBeCloseTo(restingPose(to).x, 3);
                expect(path.at(-1)!.y).toBeCloseTo(restingPose(to).y, 3);
              }
            }
            if (to.kind === "gone") last.delete(id);
            else last.set(id, to);
          }
        }
      }
    }
  });
});

describe("decision explanations agree with the recorded actions", () => {
  it("matches reciprocal and fee-aware outcomes on every seed 0 run", () => {
    let checked = 0;
    for (const run of runs.filter((r) => r.seed === 0)) {
      const all = loadRun(run.seed, run.policy, run.scenario).sort((a, b) => a.day - b.day);
      const fee = run.policy === "P1" ? 2 : 0;
      const previous = new Map<string, Visit>();
      for (const v of all) {
        if (v.fully_served && legalHold(v) > 0 && ["reciprocal", "fee_aware"].includes(v.driver_strategy)) {
          const text = explain(v, fee, previous.get(v.driver_id) ?? null);
          const saysHold = /so it holds|it holds 1 slot/.test(text);
          expect(saysHold, `${run.policy} ${run.scenario} ${v.request_id}: ${text}`).toBe(v.action !== "release");
          checked++;
        }
        previous.set(v.driver_id, v);
      }
    }
    expect(checked).toBeGreaterThan(100);
  });
});
