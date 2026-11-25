"""Data loading utilities."""
import csv
from pathlib import Path
from typing import Dict, List
from src.models import Driver, SessionRequest, Charger, Policy

def load_drivers(csv_path: Path) -> Dict[str, Driver]:
    drivers = {}
    with open(csv_path, mode="r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            d_id = row["driver_id"]
            drivers[d_id] = Driver(
                driver_id=d_id,
                private_type=row["private_type"],
                value_per_kwh=float(row["value_per_kwh"]),
                wait_cost_per_slot=float(row["wait_cost_per_slot"]),
                idle_benefit_per_slot=float(row["idle_benefit_per_slot"]),
                private_strategy=row.get("private_strategy", "release")
            )
    return drivers

def load_sessions(csv_path: Path, scenario_filter: str = None) -> List[SessionRequest]:
    sessions = []
    with open(csv_path, mode="r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            if scenario_filter and row.get("scenario") != scenario_filter:
                continue
            sessions.append(SessionRequest(
                request_id=row["request_id"],
                driver_id=row["driver_id"],
                arrival_slot=int(row["arrival_slot"]),
                departure_slot=int(row["departure_slot"]),
                requested_kwh=float(row["requested_kwh"]),
                day=int(row.get("day", 1)),
                scenario=row.get("scenario", "custom")
            ))
    return sessions

def load_chargers(csv_path: Path) -> List[Charger]:
    chargers = []
    with open(csv_path, mode="r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            chargers.append(Charger(
                charger_id=row["charger_id"],
                power_kw=float(row.get("power_kw", 6.0))
            ))
    return chargers

def load_policies(csv_path: Path) -> Dict[str, Policy]:
    policies = {}
    with open(csv_path, mode="r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            p_id = row["policy_id"]
            policies[p_id] = Policy(
                policy_id=p_id,
                name=row["name"],
                fee_per_idle_slot=float(row["fee_per_idle_slot"]),
                use_history=bool(int(row.get("use_history", 0)))
            )
    return policies
