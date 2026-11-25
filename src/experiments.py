"""Batch experiment runner for the 30 main runs and 10 limit-check runs."""
import csv
import json
from dataclasses import dataclass, asdict
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple

from src.models import Charger, Policy, VisitResult
from src.data_loader import load_drivers, load_sessions, load_chargers, load_policies
from src.simulator import EVSimulator
from src.metrics import compute_run_metrics

@dataclass
class ExperimentConfig:
    seed: int
    policy_id: str
    scenario: str  # 'low', 'medium', 'high'
    is_limit_check: bool = False
    forced_strategy: Optional[str] = None  # 'hold' for limit check

class ExperimentRunner:
    def __init__(self, data_root: Path, output_root: Path):
        self.data_root = data_root
        self.output_root = output_root
        self.visits_dir = output_root / "visits"
        self.visits_dir.mkdir(parents=True, exist_ok=True)

    def run_single_experiment(self, config: ExperimentConfig) -> Tuple[Dict[str, Any], List[VisitResult]]:
        seed_dir = self.data_root / f"data_seed_{config.seed}"
        drivers = load_drivers(seed_dir / "drivers_private.csv")
        sessions = load_sessions(seed_dir / "sessions_public.csv", scenario_filter=config.scenario)
        chargers = load_chargers(seed_dir / "chargers.csv")
        policies = load_policies(seed_dir / "policies.csv")
        policy = policies[config.policy_id]

        sim = EVSimulator(
            chargers=chargers,
            drivers=drivers,
            policy=policy,
            end_boundary=16,
            slot_minutes=30
        )
        sim.reset_driver_histories()

        results = sim.run_simulation(
            requests=sessions,
            scenario=config.scenario,
            forced_strategy=config.forced_strategy
        )

        metrics = compute_run_metrics(results)
        metrics["seed"] = config.seed
        metrics["policy_id"] = config.policy_id
        metrics["policy_name"] = policy.name
        metrics["fee"] = policy.fee_per_idle_slot
        metrics["scenario"] = config.scenario
        metrics["is_limit_check"] = config.is_limit_check
        metrics["forced_strategy"] = config.forced_strategy or "none"

        # Save visit-level CSV
        prefix = "limit_" if config.is_limit_check else "main_"
        visit_csv_path = self.visits_dir / f"{prefix}seed{config.seed}_{config.policy_id}_{config.scenario}.csv"
        self._export_visits_csv(results, visit_csv_path)

        return metrics, results

    def _export_visits_csv(self, results: List[VisitResult], path: Path):
        fieldnames = [
            "request_id", "driver_id", "day", "scenario", "driver_type", "driver_strategy",
            "arrival_slot", "departure_slot", "requested_kwh", "start_slot", "finish_slot",
            "release_slot", "delivered_kwh", "waiting_slots", "action", "idle_slots",
            "penalty", "utility", "utility_before_penalty", "fully_served"
        ]
        with open(path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            for r in results:
                row = {
                    "request_id": r.request_id,
                    "driver_id": r.driver_id,
                    "day": r.day,
                    "scenario": r.scenario,
                    "driver_type": r.driver_type,
                    "driver_strategy": r.driver_strategy,
                    "arrival_slot": r.arrival_slot,
                    "departure_slot": r.departure_slot,
                    "requested_kwh": r.requested_kwh,
                    "start_slot": "" if r.start_slot is None else r.start_slot,
                    "finish_slot": "" if r.finish_slot is None else r.finish_slot,
                    "release_slot": "" if r.release_slot is None else r.release_slot,
                    "delivered_kwh": r.delivered_kwh,
                    "waiting_slots": r.waiting_slots,
                    "action": r.action,
                    "idle_slots": r.idle_slots,
                    "penalty": r.penalty,
                    "utility": r.utility,
                    "utility_before_penalty": r.utility_before_penalty,
                    "fully_served": int(r.fully_served)
                }
                writer.writerow(row)

    def run_all_experiments(self) -> List[Dict[str, Any]]:
        all_metrics = []

        # 1. 30 Main Runs: 2 policies x 3 demand levels x 5 seeds
        seeds = [0, 1, 2, 3, 4]
        policies = ["P0", "P1"]
        scenarios = ["low", "medium", "high"]

        for s in seeds:
            for p in policies:
                for sc in scenarios:
                    cfg = ExperimentConfig(
                        seed=s,
                        policy_id=p,
                        scenario=sc,
                        is_limit_check=False,
                        forced_strategy=None
                    )
                    metrics, _ = self.run_single_experiment(cfg)
                    all_metrics.append(metrics)

        # 2. 10 Limit-Check Runs: medium demand, forced Hold, 2 policies x 5 seeds
        for s in seeds:
            for p in policies:
                cfg = ExperimentConfig(
                    seed=s,
                    policy_id=p,
                    scenario="medium",
                    is_limit_check=True,
                    forced_strategy="hold"
                )
                metrics, _ = self.run_single_experiment(cfg)
                all_metrics.append(metrics)

        # Export overall summary CSV
        self._export_summary_csv(all_metrics, self.output_root / "summary_runs.csv")
        # Export pairwise comparison CSV
        self._export_comparison_csv(all_metrics, self.output_root / "policy_comparisons.csv")

        return all_metrics

    def _export_summary_csv(self, metrics_list: List[Dict[str, Any]], path: Path):
        fieldnames = [
            "seed", "policy_id", "policy_name", "fee", "scenario", "is_limit_check", "forced_strategy",
            "total_requests", "fully_served_count", "share_fully_served",
            "avg_waiting_slots", "urgent_avg_waiting_slots", "flexible_avg_waiting_slots",
            "total_delivered_kwh", "total_idle_slots", "total_penalty_points",
            "avg_utility", "avg_utility_before_penalty",
            "urgent_avg_utility", "flexible_avg_utility",
            "urgent_avg_utility_before_penalty", "flexible_avg_utility_before_penalty"
        ]
        with open(path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction="ignore")
            writer.writeheader()
            for m in metrics_list:
                writer.writerow(m)

    def _export_comparison_csv(self, metrics_list: List[Dict[str, Any]], path: Path):
        """Calculates pairwise (P1 - P0) deltas for identical seeds and scenarios."""
        # Index runs by (is_limit_check, scenario, seed, policy_id)
        indexed = {}
        for m in metrics_list:
            key = (m["is_limit_check"], m["scenario"], m["seed"], m["policy_id"])
            indexed[key] = m

        comparisons = []
        seeds = [0, 1, 2, 3, 4]
        # Main runs
        for sc in ["low", "medium", "high"]:
            for s in seeds:
                p0 = indexed.get((False, sc, s, "P0"))
                p1 = indexed.get((False, sc, s, "P1"))
                if p0 and p1:
                    comparisons.append({
                        "experiment": "main",
                        "scenario": sc,
                        "seed": s,
                        "delta_wait_slots": p1["avg_waiting_slots"] - p0["avg_waiting_slots"],
                        "delta_completion_rate": p1["share_fully_served"] - p0["share_fully_served"],
                        "delta_delivered_kwh": p1["total_delivered_kwh"] - p0["total_delivered_kwh"],
                        "delta_idle_slots": p1["total_idle_slots"] - p0["total_idle_slots"],
                        "delta_avg_utility": p1["avg_utility"] - p0["avg_utility"],
                        "delta_avg_util_before_pen": p1["avg_utility_before_penalty"] - p0["avg_utility_before_penalty"],
                        "delta_urgent_wait": p1["urgent_avg_waiting_slots"] - p0["urgent_avg_waiting_slots"],
                        "delta_flexible_wait": p1["flexible_avg_waiting_slots"] - p0["flexible_avg_waiting_slots"],
                        "delta_urgent_utility": p1["urgent_avg_utility"] - p0["urgent_avg_utility"],
                        "delta_flexible_utility": p1["flexible_avg_utility"] - p0["flexible_avg_utility"]
                    })

        # Limit check
        for s in seeds:
            p0 = indexed.get((True, "medium", s, "P0"))
            p1 = indexed.get((True, "medium", s, "P1"))
            if p0 and p1:
                comparisons.append({
                    "experiment": "limit_check_fixed_hold",
                    "scenario": "medium",
                    "seed": s,
                    "delta_wait_slots": p1["avg_waiting_slots"] - p0["avg_waiting_slots"],
                    "delta_completion_rate": p1["share_fully_served"] - p0["share_fully_served"],
                    "delta_delivered_kwh": p1["total_delivered_kwh"] - p0["total_delivered_kwh"],
                    "delta_idle_slots": p1["total_idle_slots"] - p0["total_idle_slots"],
                    "delta_avg_utility": p1["avg_utility"] - p0["avg_utility"],
                    "delta_avg_util_before_pen": p1["avg_utility_before_penalty"] - p0["avg_utility_before_penalty"],
                    "delta_urgent_wait": p1["urgent_avg_waiting_slots"] - p0["urgent_avg_waiting_slots"],
                    "delta_flexible_wait": p1["flexible_avg_waiting_slots"] - p0["flexible_avg_waiting_slots"],
                    "delta_urgent_utility": p1["urgent_avg_utility"] - p0["urgent_avg_utility"],
                    "delta_flexible_utility": p1["flexible_avg_utility"] - p0["flexible_avg_utility"]
                })

        fieldnames = [
            "experiment", "scenario", "seed",
            "delta_wait_slots", "delta_completion_rate", "delta_delivered_kwh", "delta_idle_slots",
            "delta_avg_utility", "delta_avg_util_before_pen",
            "delta_urgent_wait", "delta_flexible_wait", "delta_urgent_utility", "delta_flexible_utility"
        ]
        with open(path, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            for c in comparisons:
                writer.writerow(c)
