/* Expected values are the answers written in "multi project games.pdf" (and src/theory.py). */
import { describe, expect, it } from "vitest";
import {
  backwardInduction, bayesValues, cooperateForever, deviateNow, expected, isBayesNash, MEMORY_TREE, MOVES,
  planOdds, pureNash, replicate, stableCells, STAGE, STAGE_TREE, THRESHOLD,
} from "./solvers";

describe("games in the notes", () => {
  it("page 1: the only pure Nash equilibrium is (H, H)", () => {
    expect(pureNash(MOVES.map((a) => MOVES.map((b) => STAGE[a][b])))).toEqual([[1, 1]]);
  });

  it("page 1: backward induction gives SPNE {H, HH} with payoffs (1, 1)", () => {
    const s = backwardInduction(STAGE_TREE);
    expect(s.path).toEqual(["H", "HH"]);
    expect(s.payoff).toEqual([1, 1]);
    expect(s.decisions.filter((d) => d.player === 2).map((d) => d.chosen).sort()).toEqual(["CH", "HH"]);
  });

  it("page 2: full information selects L, L, R with payoffs (8, 4)", () => {
    const s = backwardInduction(MEMORY_TREE);
    expect(s.path).toEqual(["L", "LL", "LLR"]);
    expect(s.payoff).toEqual([8, 4]);
    expect(s.decisions).toHaveLength(7);
  });

  it("page 3: table readings for forgetting your first action", () => {
    // as written, using both numbers
    expect(pureNash([[[1, 3], [8, 4]], [[6, 5], [2, 2]]])).toHaveLength(2);
    expect(pureNash([[[6, 1], [0, 2]], [[3, 4], [1, 1]]])).toHaveLength(0);
    // using only P1's payoff, since P1 makes both choices
    expect(stableCells([[1, 8], [6, 2]])).toEqual([[0, 1], [1, 0]]);
    expect(stableCells([[6, 0], [3, 1]])).toEqual([[0, 0]]);
  });

  it("page 5: mixed gives 1.5 and behavioral gives 4.25", () => {
    expect(expected(planOdds("mixed"))).toBeCloseTo(1.5);
    expect(expected(planOdds("behavioral"))).toBeCloseTo(4.25);
    // exploration shown on the page: the best behavioral rule is p = 5/11
    expect(expected(planOdds("behavioral", 5 / 11))).toBeCloseTo(2 + 25 / 11);
  });

  it("page 6: threshold 0.4 and both worked discount factors", () => {
    expect(THRESHOLD).toBeCloseTo(0.4);
    expect([cooperateForever(0.2), deviateNow(0.2)]).toEqual([5, 6.25]);
    expect([cooperateForever(0.5), deviateNow(0.5)]).toEqual([8, 7]);
  });

  it("page 7: urgent releases, flexible holds, and that is a Bayesian Nash equilibrium", () => {
    expect(bayesValues("urgent", 1.5).C).toBeCloseTo(1.2);
    expect(bayesValues("urgent", 1.5).H).toBeCloseTo(1);
    expect(bayesValues("flexible", 1.5).C).toBeCloseTo(1.2);
    expect(bayesValues("flexible", 1.5).H).toBeCloseTo(2);
    expect(isBayesNash(1.5)).toBe(true);
    expect([1.2, 1.3, 2.3, 2.4].map(isBayesNash)).toEqual([false, true, true, false]);
  });

  it("page 8: the hand-checked first generation, and where each fee leads", () => {
    expect(replicate(0)[1]).toBeCloseTo(0.48125, 10);
    expect(replicate(0)[30]).toBeCloseTo(0.12429, 5);
    expect(replicate(2)[30]).toBeCloseTo(0.6528, 4);
    expect(replicate(1.5, 0.9, 4000).at(-1)).toBeCloseTo(0.5, 3);
  });
});
