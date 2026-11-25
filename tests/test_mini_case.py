"""Unit test verifying the simulation engine against mini_case_expected.json."""
import json
from pathlib import Path
import pytest

from src.models import Charger, Policy
from src.data_loader import load_drivers, load_sessions
from src.simulator import SimulationDay

ROOT = Path(__file__).resolve().parent.parent
STARTER_DATA = ROOT / "starter_data"

def test_mini_case_all_release():
    drivers = load_drivers(STARTER_DATA / "mini_case_private.csv")
    requests = load_sessions(STARTER_DATA / "mini_case_public.csv")
    chargers = [Charger(charger_id="C01", power_kw=6.0)]
    policy = Policy(policy_id="P0", name="First come first served", fee_per_idle_slot=0.0)

    with open(STARTER_DATA / "mini_case_expected.json", "r", encoding="utf-8") as f:
        expected = json.load(f)["all_release"]

    sim_day = SimulationDay(
        day=1,
        scenario="mini_case",
        requests=requests,
        chargers=chargers,
        drivers=drivers,
        policy=policy,
        end_boundary=6,
        slot_minutes=30,
        forced_strategy="release"
    )
    results = sim_day.run()
    by_driver = {r.driver_id: r for r in results}

    assert len(results) == 3
    # Check driver A
    assert by_driver["A"].start_slot == expected["A"]["start"]
    assert by_driver["A"].finish_slot == expected["A"]["finish"]
    assert by_driver["A"].release_slot == expected["A"]["release"]
    assert by_driver["A"].waiting_slots == expected["A"]["wait_slots"]
    assert by_driver["A"].utility == expected["A"]["utility"]

    # Check driver B
    assert by_driver["B"].start_slot == expected["B"]["start"]
    assert by_driver["B"].finish_slot == expected["B"]["finish"]
    assert by_driver["B"].release_slot == expected["B"]["release"]
    assert by_driver["B"].waiting_slots == expected["B"]["wait_slots"]
    assert by_driver["B"].utility == expected["B"]["utility"]

    # Check driver C
    assert by_driver["C"].start_slot == expected["C"]["start"]
    assert by_driver["C"].finish_slot == expected["C"]["finish"]
    assert by_driver["C"].release_slot == expected["C"]["release"]
    assert by_driver["C"].waiting_slots == expected["C"]["wait_slots"]
    assert by_driver["C"].utility == expected["C"]["utility"]

    # Aggregate checks
    total_wait = sum(r.waiting_slots for r in results)
    total_utility = sum(r.utility for r in results)
    total_delivered = sum(r.delivered_kwh for r in results)

    assert total_wait == expected["total_wait_slots"]
    assert total_utility == expected["total_utility"]
    assert total_delivered == expected["delivered_kwh"]


def test_mini_case_a_holds_one_slot():
    drivers = load_drivers(STARTER_DATA / "mini_case_private.csv")
    requests = load_sessions(STARTER_DATA / "mini_case_public.csv")
    chargers = [Charger(charger_id="C01", power_kw=6.0)]
    policy = Policy(policy_id="P0", name="First come first served", fee_per_idle_slot=0.0)

    with open(STARTER_DATA / "mini_case_expected.json", "r", encoding="utf-8") as f:
        expected = json.load(f)["A_holds_one_slot"]

    sim_day = SimulationDay(
        day=1,
        scenario="mini_case",
        requests=requests,
        chargers=chargers,
        drivers=drivers,
        policy=policy,
        end_boundary=6,
        slot_minutes=30,
        forced_strategy=None,
        driver_fixed_actions={"A": "hold_1", "B": "release", "C": "release"}
    )
    results = sim_day.run()
    by_driver = {r.driver_id: r for r in results}

    assert len(results) == 3
    # Check driver A
    assert by_driver["A"].start_slot == expected["A"]["start"]
    assert by_driver["A"].finish_slot == expected["A"]["finish"]
    assert by_driver["A"].release_slot == expected["A"]["release"]
    assert by_driver["A"].waiting_slots == expected["A"]["wait_slots"]
    assert by_driver["A"].utility == expected["A"]["utility"]

    # Check driver B
    assert by_driver["B"].start_slot == expected["B"]["start"]
    assert by_driver["B"].finish_slot == expected["B"]["finish"]
    assert by_driver["B"].release_slot == expected["B"]["release"]
    assert by_driver["B"].waiting_slots == expected["B"]["wait_slots"]
    assert by_driver["B"].utility == expected["B"]["utility"]

    # Check driver C
    assert by_driver["C"].start_slot == expected["C"]["start"]
    assert by_driver["C"].finish_slot == expected["C"]["finish"]
    assert by_driver["C"].release_slot == expected["C"]["release"]
    assert by_driver["C"].waiting_slots == expected["C"]["wait_slots"]
    assert by_driver["C"].utility == expected["C"]["utility"]

    # Aggregate checks
    total_wait = sum(r.waiting_slots for r in results)
    total_utility = sum(r.utility for r in results)
    total_delivered = sum(r.delivered_kwh for r in results)

    assert total_wait == expected["total_wait_slots"]
    assert total_utility == expected["total_utility"]
    assert total_delivered == expected["delivered_kwh"]
