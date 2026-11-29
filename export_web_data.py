"""Export the saved results the website needs, so it can be hosted without a backend.

Run after run_experiments.py whenever the saved results change:
    python export_web_data.py
"""
import json
from pathlib import Path

from api.main import POLICIES, SCENARIOS, SEEDS, _visit_rows, overview

OUTPUT = Path(__file__).resolve().parent / "web" / "public" / "data"
SESSION_SEED = 0  # the only seed the Simulation and Sessions pages show (SEED in web/src/api.ts)
VISIT_FIELDS = (
    "request_id", "driver_id", "day", "driver_type", "driver_strategy", "arrival_slot",
    "departure_slot", "requested_kwh", "start_slot", "finish_slot", "release_slot",
    "delivered_kwh", "waiting_slots", "action", "idle_slots", "penalty", "utility",
    "fully_served",
)


def _outcome(row: dict) -> str:
    if row["fully_served"]:
        return "completed"
    return "unserved" if row["action"] == "unserved" else "incomplete"


def _write(name: str, data: object) -> None:
    (OUTPUT / name).write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    _write("overview.json", {
        f"{scenario}-{policy}-{seed}": overview(scenario=scenario, policy_id=policy, seed=seed)
        for scenario in SCENARIOS for policy in POLICIES for seed in SEEDS
    })
    for scenario in SCENARIOS:
        for policy in POLICIES:
            rows = sorted(
                _visit_rows(SESSION_SEED, policy, scenario),
                key=lambda r: (r["day"], r["arrival_slot"], r["request_id"]),
            )
            _write(f"visits-{scenario}-{policy}.json", [
                {**{field: row[field] for field in VISIT_FIELDS}, "outcome": _outcome(row)}
                for row in rows
            ])
    print(f"Exported website data to {OUTPUT}")


if __name__ == "__main__":
    main()
