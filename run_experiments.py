"""Batch runner and results visualizer for the 30 main runs and 10 limit-check runs.
Usage:
    python run_experiments.py
"""
import sys
import time
from pathlib import Path
import pandas as pd
import numpy as np

from src.experiments import ExperimentRunner

ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
OUTPUT_DIR = ROOT / "outputs"

def print_banner(text: str):
    print("\n" + "=" * 78)
    print(f" {text}")
    print("=" * 78)

def main():
    print_banner("EV CHARGER SIMULATION: RUNNING BATCH EXPERIMENTS (STAGE 4)")
    print("Plan: 30 Main Runs (2 Policies x 3 Demand Levels x 5 Seeds) [60 days each]")
    print("    + 10 Limit-Check Runs (Fixed Hold, Medium Demand, 2 Policies x 5 Seeds)")
    print("Total: 40 Simulation Runs across 72,000 requests.\n")

    start_time = time.time()
    runner = ExperimentRunner(data_root=DATA_DIR, output_root=OUTPUT_DIR)
    
    print("Executing simulations...")
    metrics = runner.run_all_experiments()
    elapsed = time.time() - start_time
    print(f"-> Completed all 40 runs in {elapsed:.2f} seconds!")
    print(f"-> Saved 40 visit-level CSVs to: {OUTPUT_DIR / 'visits'}")
    print(f"-> Saved run summary to: {OUTPUT_DIR / 'summary_runs.csv'}")
    print(f"-> Saved pairwise comparisons to: {OUTPUT_DIR / 'policy_comparisons.csv'}")

    # Load and display clean analysis
    df_comp = pd.read_csv(OUTPUT_DIR / "policy_comparisons.csv")
    df_summary = pd.read_csv(OUTPUT_DIR / "summary_runs.csv")

    # 1. Main runs summary
    print_banner("MAIN EXPERIMENTS (P1 Idle Fee = 2 vs. P0 No Fee)")
    main_comp = df_comp[df_comp["experiment"] == "main"]
    
    grouped = main_comp.groupby("scenario").agg({
        "delta_wait_slots": ["mean", "min", "max"],
        "delta_completion_rate": ["mean", "min", "max"],
        "delta_idle_slots": ["mean", "min", "max"],
        "delta_avg_utility": ["mean", "min", "max"],
        "delta_urgent_utility": ["mean", "min", "max"],
        "delta_flexible_utility": ["mean", "min", "max"]
    })

    print(f"{'Demand':<10}{'Δ Wait Slots':<20}{'Δ Served %':<18}{'Δ Idle Slots':<18}{'Δ Avg Util':<15}")
    print("-" * 78)
    for sc in ["low", "medium", "high"]:
        sub = main_comp[main_comp["scenario"] == sc]
        dw_mean, dw_min, dw_max = sub["delta_wait_slots"].mean(), sub["delta_wait_slots"].min(), sub["delta_wait_slots"].max()
        dc_mean = sub["delta_completion_rate"].mean() * 100.0
        di_mean = sub["delta_idle_slots"].mean()
        du_mean = sub["delta_avg_utility"].mean()
        print(f"{sc:<10}{dw_mean:>+6.2f} [{dw_min:>+5.2f}, {dw_max:>+5.2f}]   {dc_mean:>+6.2f}%            {di_mean:>+8.1f}          {du_mean:>+6.2f}")

    print("-" * 78)
    print("Driver Subgroup Impact (Mean Change P1 vs P0):")
    for sc in ["low", "medium", "high"]:
        sub = main_comp[main_comp["scenario"] == sc]
        u_u = sub["delta_urgent_utility"].mean()
        u_f = sub["delta_flexible_utility"].mean()
        u_w = sub["delta_urgent_wait"].mean()
        f_w = sub["delta_flexible_wait"].mean()
        print(f" - {sc.capitalize():<7} Demand: Urgent Wait: {u_w:>+5.2f} slots, Urgent Util: {u_u:>+5.2f} pts | Flex Wait: {f_w:>+5.2f} slots, Flex Util: {u_f:>+5.2f} pts")

    # 2. Limit check summary
    print_banner("LIMIT CHECK EXPERIMENTS (Fixed Hold Behavior - Programmed Not to Respond)")
    limit_comp = df_comp[df_comp["experiment"] == "limit_check_fixed_hold"]
    dw_lim = limit_comp["delta_wait_slots"].mean()
    di_lim = limit_comp["delta_idle_slots"].mean()
    du_lim = limit_comp["delta_avg_utility"].mean()
    du_b_lim = limit_comp["delta_avg_util_before_pen"].mean()

    print(f"When all drivers follow a fixed 'hold' rule (Medium Demand, 5 seeds):")
    print(f" - Mean Change in Wait Slots:       {dw_lim:>+6.2f} slots (Queues and service times are IDENTICAL)")
    print(f" - Mean Change in Idle Slots:       {di_lim:>+6.2f} slots (Drivers cannot adapt their hold duration)")
    print(f" - Mean Change in Raw Utility:      {du_b_lim:>+6.2f} pts   (Same energy, wait, and idle time)")
    print(f" - Mean Change in Final Utility:    {du_lim:>+6.2f} pts   (Drivers simply incur penalty fees!)")
    print("\nCrucial Insight for Report:")
    print("A penalty only improves station efficiency if drivers have the behavioral agency")
    print("to adjust their departure choices. When behavior is inelastic, penalties act as a pure tax.")
    print("=" * 78 + "\n")

if __name__ == "__main__":
    main()
