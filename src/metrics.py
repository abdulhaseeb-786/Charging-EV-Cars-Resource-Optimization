"""Metrics calculation and statistical aggregation for EV simulation runs."""
from typing import List, Dict, Any
import numpy as np
from src.models import VisitResult

def compute_run_metrics(results: List[VisitResult]) -> Dict[str, Any]:
    """Computes all required summary metrics for a single simulation run."""
    total_requests = len(results)
    if total_requests == 0:
        return {}

    urgent_results = [r for r in results if r.driver_type == "urgent"]
    flexible_results = [r for r in results if r.driver_type == "flexible"]

    # Completion rates
    fully_served = sum(1 for r in results if r.fully_served)
    share_fully_served = fully_served / total_requests

    urgent_served = sum(1 for r in urgent_results if r.fully_served)
    urgent_share_served = (urgent_served / len(urgent_results)) if urgent_results else 0.0

    flex_served = sum(1 for r in flexible_results if r.fully_served)
    flex_share_served = (flex_served / len(flexible_results)) if flexible_results else 0.0

    # Waiting slots (includes unserved drivers as required by brief Page 3)
    avg_wait = float(np.mean([r.waiting_slots for r in results]))
    urgent_avg_wait = float(np.mean([r.waiting_slots for r in urgent_results])) if urgent_results else 0.0
    flex_avg_wait = float(np.mean([r.waiting_slots for r in flexible_results])) if flexible_results else 0.0

    # Energy and Idle
    total_energy = float(sum(r.delivered_kwh for r in results))
    total_idle_slots = int(sum(r.idle_slots for r in results))
    total_penalties = float(sum(r.penalty for r in results))

    # Utility before and after penalties
    avg_utility = float(np.mean([r.utility for r in results]))
    avg_utility_before_pen = float(np.mean([r.utility_before_penalty for r in results]))

    urgent_avg_utility = float(np.mean([r.utility for r in urgent_results])) if urgent_results else 0.0
    flex_avg_utility = float(np.mean([r.utility for r in flexible_results])) if flexible_results else 0.0

    urgent_avg_util_before = float(np.mean([r.utility_before_penalty for r in urgent_results])) if urgent_results else 0.0
    flex_avg_util_before = float(np.mean([r.utility_before_penalty for r in flexible_results])) if flexible_results else 0.0

    # Action counts
    actions = {}
    for r in results:
        actions[r.action] = actions.get(r.action, 0) + 1

    return {
        "total_requests": total_requests,
        "fully_served_count": fully_served,
        "share_fully_served": share_fully_served,
        "urgent_count": len(urgent_results),
        "urgent_share_served": urgent_share_served,
        "flexible_count": len(flexible_results),
        "flexible_share_served": flex_share_served,
        "avg_waiting_slots": avg_wait,
        "urgent_avg_waiting_slots": urgent_avg_wait,
        "flexible_avg_waiting_slots": flex_avg_wait,
        "total_delivered_kwh": total_energy,
        "total_idle_slots": total_idle_slots,
        "total_penalty_points": total_penalties,
        "avg_utility": avg_utility,
        "avg_utility_before_penalty": avg_utility_before_pen,
        "urgent_avg_utility": urgent_avg_utility,
        "flexible_avg_utility": flex_avg_utility,
        "urgent_avg_utility_before_penalty": urgent_avg_util_before,
        "flexible_avg_utility_before_penalty": flex_avg_util_before,
        "actions": actions
    }
