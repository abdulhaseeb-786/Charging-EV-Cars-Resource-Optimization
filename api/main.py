"""HTTP API and static frontend for the EV charging platform."""

import csv
import json
import statistics
import uuid
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from src.data_loader import load_chargers, load_drivers, load_policies, load_sessions
from src.metrics import compute_run_metrics
from src.models import VisitResult
from src.simulator import EVSimulator


ROOT = Path(__file__).resolve().parents[1]
DATA_ROOT = ROOT / "data"
OUTPUT_ROOT = ROOT / "outputs"
VISITS_ROOT = OUTPUT_ROOT / "visits"
RUNS_ROOT = OUTPUT_ROOT / "interactive_runs"
FRONTEND_ROOT = ROOT / "web" / "dist"
SCENARIOS = ("low", "medium", "high")
POLICIES = ("P0", "P1")
SEEDS = (0, 1, 2, 3, 4)
SUMMARY_FIELDS = (
    "total_requests", "fully_served_count", "share_fully_served",
    "avg_waiting_slots", "total_idle_slots", "total_delivered_kwh",
    "total_penalty_points", "avg_utility", "urgent_avg_utility",
    "flexible_avg_utility", "urgent_avg_waiting_slots",
    "flexible_avg_waiting_slots",
)

app = FastAPI(
    title="Current EV Charging Platform",
    description="Explore EV charging simulations and station operations.",
    version="1.0.0",
)
# The React app is built with `npm run build` in web/. check_dir=False lets the API start without a build.
app.mount("/assets", StaticFiles(directory=FRONTEND_ROOT / "assets", check_dir=False), name="assets")
app.mount("/cars", StaticFiles(directory=FRONTEND_ROOT / "cars", check_dir=False), name="cars")


class SimulationRequest(BaseModel):
    scenario: Literal["low", "medium", "high"] = "medium"
    policy_id: Literal["P0", "P1"] = "P1"
    seed: int = Field(default=0, ge=0, le=4)
    limit_check: bool = False


def _read_csv(path: Path, label: str) -> list[dict[str, str]]:
    if not path.is_file():
        raise HTTPException(
            status_code=503,
            detail=f"{label} is missing. Run `python run_experiments.py` to generate project data.",
        )
    with path.open("r", newline="", encoding="utf-8") as file:
        return list(csv.DictReader(file))


def _summary_rows() -> list[dict[str, Any]]:
    rows = _read_csv(OUTPUT_ROOT / "summary_runs.csv", "Experiment summary")
    for row in rows:
        row["seed"] = int(row["seed"])
        row["is_limit_check"] = row["is_limit_check"].strip().lower() in ("true", "1")
        for field in SUMMARY_FIELDS:
            row[field] = float(row[field])
    return rows


def _comparison_rows() -> list[dict[str, Any]]:
    rows = _read_csv(OUTPUT_ROOT / "policy_comparisons.csv", "Policy comparisons")
    for row in rows:
        row["seed"] = int(row["seed"])
        for key, value in row.items():
            if key.startswith("delta_"):
                row[key] = float(value)
    return rows


def _number(value: str, *, integer: bool = False) -> int | float | None:
    if value == "":
        return None
    return int(value) if integer else float(value)


def _visit_rows(seed: int, policy_id: str, scenario: str) -> list[dict[str, Any]]:
    path = VISITS_ROOT / f"main_seed{seed}_{policy_id}_{scenario}.csv"
    rows = _read_csv(path, "Visit-level results")
    integer_fields = (
        "day", "arrival_slot", "departure_slot", "start_slot", "finish_slot",
        "release_slot", "waiting_slots", "idle_slots",
    )
    float_fields = (
        "requested_kwh", "delivered_kwh", "penalty", "utility",
        "utility_before_penalty",
    )
    for row in rows:
        for field in integer_fields:
            row[field] = _number(row[field], integer=True)
        for field in float_fields:
            row[field] = _number(row[field])
        row["fully_served"] = row["fully_served"].strip().lower() in ("true", "1")
    return rows


def _validate_selection(scenario: str, policy_id: str, seed: int) -> None:
    if scenario not in SCENARIOS or policy_id not in POLICIES or seed not in SEEDS:
        raise HTTPException(status_code=422, detail="Choose a supported scenario, policy, and seed.")


def _public_metrics(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "totalRequests": int(row["total_requests"]),
        "fullyServed": int(row["fully_served_count"]),
        "completionRate": row["share_fully_served"],
        "avgWaitSlots": row["avg_waiting_slots"],
        "totalIdleSlots": int(row["total_idle_slots"]),
        "totalEnergyKwh": row["total_delivered_kwh"],
        "totalPenaltyPoints": row["total_penalty_points"],
        "avgUtility": row["avg_utility"],
        "urgentAvgUtility": row["urgent_avg_utility"],
        "flexibleAvgUtility": row["flexible_avg_utility"],
        "urgentAvgWaitSlots": row["urgent_avg_waiting_slots"],
        "flexibleAvgWaitSlots": row["flexible_avg_waiting_slots"],
    }


def _mean(values: list[float]) -> float:
    return statistics.fmean(values) if values else 0.0


def _minutes(slot: int) -> str:
    total = 8 * 60 + slot * 30
    return f"{total // 60:02d}:{total % 60:02d}"


@app.get("/api/health")
def health() -> dict[str, Any]:
    required = (
        OUTPUT_ROOT / "summary_runs.csv",
        OUTPUT_ROOT / "policy_comparisons.csv",
        DATA_ROOT / "data_seed_0" / "chargers.csv",
    )
    return {
        "status": "ok",
        "dataAvailable": all(path.is_file() for path in required),
        "service": "Current EV Charging Platform",
    }


@app.get("/api/metadata")
def metadata() -> dict[str, Any]:
    chargers_path = DATA_ROOT / "data_seed_0" / "chargers.csv"
    chargers = _read_csv(chargers_path, "Station charger inventory")
    return {
        "scenarios": [
            {"id": "low", "name": "Low demand"},
            {"id": "medium", "name": "Medium demand"},
            {"id": "high", "name": "High demand"},
        ],
        "policies": [
            {"id": "P0", "name": "No idle fee", "fee": 0},
            {"id": "P1", "name": "Idle fee · 2 pts / slot", "fee": 2},
        ],
        "seeds": list(SEEDS),
        "days": 60,
        "slotsPerDay": 16,
        "slotMinutes": 30,
        "chargers": [
            {
                "id": row["charger_id"],
                "powerKw": float(row.get("power_kw", 6)),
            }
            for row in chargers
        ],
    }


@app.get("/api/overview")
def overview(
    scenario: Literal["low", "medium", "high"] = "medium",
    policy_id: Literal["P0", "P1"] = Query(default="P1", alias="policy"),
    seed: int = Query(default=0, ge=0, le=4),
) -> dict[str, Any]:
    rows = _summary_rows()
    comparisons = _comparison_rows()
    selected = next(
        (
            row for row in rows
            if row["scenario"] == scenario
            and row["policy_id"] == policy_id
            and row["seed"] == seed
            and not row["is_limit_check"]
        ),
        None,
    )
    if selected is None:
        raise HTTPException(status_code=404, detail="No results match the selected experiment.")

    pair = next(
        (
            row for row in comparisons
            if row["experiment"] == "main"
            and row["scenario"] == scenario
            and row["seed"] == seed
        ),
        None,
    )
    scenario_outlook = []
    for scenario_id in SCENARIOS:
        matching = [
            row for row in comparisons
            if row["experiment"] == "main" and row["scenario"] == scenario_id
        ]
        scenario_outlook.append({
            "scenario": scenario_id,
            "waitSlotsSaved": -_mean([row["delta_wait_slots"] for row in matching]),
            "completionGain": _mean([row["delta_completion_rate"] for row in matching]),
            "idleSlotsSaved": -_mean([row["delta_idle_slots"] for row in matching]),
            "urgentUtilityChange": _mean([row["delta_urgent_utility"] for row in matching]),
            "flexibleUtilityChange": _mean([row["delta_flexible_utility"] for row in matching]),
        })

    return {
        "selection": {"scenario": scenario, "policy": policy_id, "seed": seed},
        "metrics": _public_metrics(selected),
        "policyDelta": pair,
        "scenarioOutlook": scenario_outlook,
        "sampleSize": 5,
    }


@app.get("/api/operations")
def operations(
    scenario: Literal["low", "medium", "high"] = "medium",
    policy_id: Literal["P0", "P1"] = Query(default="P1", alias="policy"),
    seed: int = Query(default=0, ge=0, le=4),
    day: int = Query(default=1, ge=1, le=60),
    slot: int = Query(default=8, ge=0, le=16),
) -> dict[str, Any]:
    _validate_selection(scenario, policy_id, seed)
    visits = [row for row in _visit_rows(seed, policy_id, scenario) if row["day"] == day]
    charger_rows = _read_csv(DATA_ROOT / f"data_seed_{seed}" / "chargers.csv", "Station charger inventory")
    chargers = [
        {"id": row["charger_id"], "powerKw": float(row.get("power_kw", 6))}
        for row in charger_rows
    ]
    availability = [0] * len(chargers)

    assigned: dict[str, str] = {}
    scheduled = sorted(
        (row for row in visits if row["start_slot"] is not None),
        key=lambda row: (row["start_slot"], row["arrival_slot"], row["request_id"]),
    )
    for row in scheduled:
        start = row["start_slot"]
        available_index = next(
            (index for index, ready_at in enumerate(availability) if ready_at <= start),
            None,
        )
        if available_index is None:
            raise HTTPException(
                status_code=500,
                detail="Recorded visits exceed the station's configured charger capacity.",
            )
        assigned[row["request_id"]] = chargers[available_index]["id"]
        availability[available_index] = row["release_slot"] or row["departure_slot"]

    active_by_charger: dict[str, dict[str, Any]] = {}
    for row in scheduled:
        start = row["start_slot"]
        release = row["release_slot"] or row["departure_slot"]
        if start <= slot < release:
            state = "charging" if row["finish_slot"] is None or slot < row["finish_slot"] else "holding"
            power = next(item["powerKw"] for item in chargers if item["id"] == assigned[row["request_id"]])
            delivered = min(
                row["requested_kwh"],
                max(0, slot - start) * power * 0.5,
            )
            active_by_charger[assigned[row["request_id"]]] = {
                "requestId": row["request_id"],
                "driverId": row["driver_id"],
                "driverType": row["driver_type"],
                "state": state,
                "startTime": _minutes(start),
                "finishTime": _minutes(row["finish_slot"]) if row["finish_slot"] is not None else None,
                "requestedKwh": row["requested_kwh"],
                "deliveredKwh": delivered,
                "strategy": row["driver_strategy"],
            }

    charger_state = [
        {
            **charger,
            "state": active_by_charger.get(charger["id"], {}).get("state", "available"),
            "session": active_by_charger.get(charger["id"]),
        }
        for charger in chargers
    ]
    queue = [
        {
            "requestId": row["request_id"],
            "driverId": row["driver_id"],
            "driverType": row["driver_type"],
            "arrivalTime": _minutes(row["arrival_slot"]),
            "departureTime": _minutes(row["departure_slot"]),
            "requestedKwh": row["requested_kwh"],
            "waitSlots": max(0, slot - row["arrival_slot"]),
        }
        for row in visits
        if row["arrival_slot"] <= slot < row["departure_slot"]
        and (row["start_slot"] is None or row["start_slot"] > slot)
    ]
    queue.sort(key=lambda row: (row["arrivalTime"], row["requestId"]))

    charging_count = sum(item["state"] == "charging" for item in charger_state)
    holding_count = sum(item["state"] == "holding" for item in charger_state)
    return {
        "station": {"id": "SITE-01", "name": "Riverside Charging Hub", "address": "Simulation site"},
        "selection": {
            "scenario": scenario, "policy": policy_id, "seed": seed, "day": day,
            "slot": slot, "time": _minutes(slot),
        },
        "summary": {
            "chargerCount": len(charger_state),
            "charging": charging_count,
            "holding": holding_count,
            "available": len(charger_state) - charging_count - holding_count,
            "queueLength": len(queue),
            "utilization": (charging_count + holding_count) / len(charger_state) if charger_state else 0,
        },
        "chargers": charger_state,
        "queue": queue,
    }


@app.get("/api/sessions")
def sessions(
    scenario: Literal["low", "medium", "high"] = "medium",
    policy_id: Literal["P0", "P1"] = Query(default="P1", alias="policy"),
    seed: int = Query(default=0, ge=0, le=4),
    day: int | None = Query(default=None, ge=1, le=60),
    status: Literal["all", "completed", "incomplete", "unserved"] = "all",
    q: str = Query(default="", max_length=80),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=25, ge=1, le=100),
) -> dict[str, Any]:
    _validate_selection(scenario, policy_id, seed)
    rows = _visit_rows(seed, policy_id, scenario)
    normalized_query = q.strip().casefold()
    matching = []
    for row in rows:
        if day is not None and row["day"] != day:
            continue
        outcome = "completed" if row["fully_served"] else (
            "unserved" if row["action"] == "unserved" else "incomplete"
        )
        if status != "all" and outcome != status:
            continue
        if normalized_query and normalized_query not in " ".join(
            (row["request_id"], row["driver_id"], row["driver_type"], row["action"])
        ).casefold():
            continue
        matching.append({**row, "outcome": outcome})

    matching.sort(key=lambda row: (row["day"], row["arrival_slot"], row["request_id"]))
    total = len(matching)
    start = (page - 1) * page_size
    return {
        "items": matching[start:start + page_size],
        "total": total,
        "page": page,
        "pageSize": page_size,
        "pages": (total + page_size - 1) // page_size,
    }


def _run_simulation(config: SimulationRequest) -> tuple[dict[str, Any], list[VisitResult]]:
    seed_dir = DATA_ROOT / f"data_seed_{config.seed}"
    drivers = load_drivers(seed_dir / "drivers_private.csv")
    requests = load_sessions(seed_dir / "sessions_public.csv", scenario_filter=config.scenario)
    chargers = load_chargers(seed_dir / "chargers.csv")
    policies = load_policies(seed_dir / "policies.csv")
    simulator = EVSimulator(
        chargers=chargers,
        drivers=drivers,
        policy=policies[config.policy_id],
        end_boundary=16,
        slot_minutes=30,
    )
    simulator.reset_driver_histories()
    visits = simulator.run_simulation(
        requests=requests,
        scenario=config.scenario,
        forced_strategy="hold" if config.limit_check else None,
    )
    metrics = compute_run_metrics(visits)
    metrics.update({
        "seed": config.seed,
        "policy_id": config.policy_id,
        "scenario": config.scenario,
        "is_limit_check": config.limit_check,
        "forced_strategy": "hold" if config.limit_check else "none",
    })
    return metrics, visits


@app.post("/api/simulations", status_code=201)
def create_simulation(config: SimulationRequest) -> dict[str, Any]:
    metrics, visits = _run_simulation(config)
    run_id = str(uuid.uuid4())
    RUNS_ROOT.mkdir(parents=True, exist_ok=True)
    run_data = {
        "id": run_id,
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "config": config.model_dump(),
        "metrics": metrics,
        "visits": [asdict(visit) for visit in visits],
    }
    target = RUNS_ROOT / f"{run_id}.json"
    temporary = RUNS_ROOT / f"{run_id}.tmp"
    temporary.write_text(json.dumps(run_data), encoding="utf-8")
    temporary.replace(target)
    return {
        "id": run_id,
        "createdAt": run_data["createdAt"],
        "config": run_data["config"],
        "metrics": metrics,
        "visitCount": len(visits),
        "sampleVisits": run_data["visits"][:12],
    }


@app.get("/api/simulations/{run_id}")
def get_simulation(run_id: str) -> dict[str, Any]:
    try:
        canonical_id = str(uuid.UUID(run_id))
    except ValueError as error:
        raise HTTPException(status_code=404, detail="Simulation run not found.") from error
    path = RUNS_ROOT / f"{canonical_id}.json"
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Simulation run not found.")
    return json.loads(path.read_text(encoding="utf-8"))


# Declared last so every API route above takes priority.
@app.get("/{path:path}", include_in_schema=False)
def web_app(path: str) -> FileResponse:
    """Serve the React app; it handles its own page routes."""
    if path == "api" or path.startswith("api/"):
        raise HTTPException(status_code=404, detail="Unknown API route.")
    index = FRONTEND_ROOT / "index.html"
    if not index.is_file():
        raise HTTPException(
            status_code=503,
            detail="The web app is not built. Run `npm install` and `npm run build` in web/.",
        )
    return FileResponse(index)
