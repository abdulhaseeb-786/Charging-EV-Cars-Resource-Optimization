"""Interactive runner for the Mini Case validation check.
Run this script to inspect the simulation flow and verify output against mini_case_expected.json.
Usage:
    python run_mini_case.py
"""
import json
from pathlib import Path
from src.models import Charger, Policy
from src.data_loader import load_drivers, load_sessions
from src.simulator import SimulationDay

ROOT = Path(__file__).resolve().parent
STARTER_DATA = ROOT / "starter_data"

def print_separator(title: str):
    print("\n" + "=" * 65)
    print(f" {title}")
    print("=" * 65)

def run_case(case_name: str, forced_strategy=None, driver_fixed_actions=None):
    drivers = load_drivers(STARTER_DATA / "mini_case_private.csv")
    requests = load_sessions(STARTER_DATA / "mini_case_public.csv")
    chargers = [Charger(charger_id="C01", power_kw=6.0)]
    policy = Policy(policy_id="P0", name="First come first served (no fee)", fee_per_idle_slot=0.0)

    with open(STARTER_DATA / "mini_case_expected.json", "r", encoding="utf-8") as f:
        expected = json.load(f)[case_name]

    sim = SimulationDay(
        day=1,
        scenario="mini_case",
        requests=requests,
        chargers=chargers,
        drivers=drivers,
        policy=policy,
        end_boundary=6,
        slot_minutes=30,
        forced_strategy=forced_strategy,
        driver_fixed_actions=driver_fixed_actions
    )
    results = sim.run()
    by_driver = {r.driver_id: r for r in results}

    print_separator(f"SCENARIO: {case_name}")
    print(f"{'Driver':<8}{'Type':<10}{'Arr':<5}{'Start':<7}{'Finish':<8}{'Rel':<6}{'Wait':<6}{'Deliv':<8}{'Idle':<6}{'Utility':<8}")
    print("-" * 65)
    for d_id in ["A", "B", "C"]:
        res = by_driver[d_id]
        exp = expected[d_id]
        match = "✓" if (res.start_slot == exp["start"] and 
                        res.finish_slot == exp["finish"] and 
                        res.release_slot == exp["release"] and 
                        res.waiting_slots == exp["wait_slots"] and 
                        res.utility == exp["utility"]) else "✗"
        print(f"{d_id:<8}{res.driver_type:<10}{res.arrival_slot:<5}{res.start_slot:<7}{res.finish_slot:<8}{res.release_slot:<6}{res.waiting_slots:<6}{res.delivered_kwh:<8.1f}{res.idle_slots:<6}{res.utility:<8.1f} {match}")

    tot_wait = sum(r.waiting_slots for r in results)
    tot_deliv = sum(r.delivered_kwh for r in results)
    tot_util = sum(r.utility for r in results)

    print("-" * 65)
    print(f"Summary: Total Wait = {tot_wait} (Exp: {expected['total_wait_slots']}) | Delivered = {tot_deliv} kWh (Exp: {expected['delivered_kwh']}) | Total Utility = {tot_util} (Exp: {expected['total_utility']})")
    
    if (tot_wait == expected["total_wait_slots"] and 
        tot_deliv == expected["delivered_kwh"] and 
        tot_util == expected["total_utility"]):
        print(">>> VERIFICATION STATUS: PASSED (100% Match with project brief) <<<\n")
    else:
        print(">>> VERIFICATION STATUS: FAILED <<<\n")

if __name__ == "__main__":
    print("\n[EV Charging Multi-Agent Simulator - Mini Case Verification]")
    run_case("all_release", forced_strategy="release")
    run_case("A_holds_one_slot", driver_fixed_actions={"A": "hold_1", "B": "release", "C": "release"})
