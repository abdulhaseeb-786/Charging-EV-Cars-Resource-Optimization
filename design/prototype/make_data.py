"""Writes data.js for the parking-lot motion prototype: day 5, medium demand, seed 0."""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
from api.main import _visit_rows

out = {}
for policy in ("P0", "P1"):
    rows = [r for r in _visit_rows(0, policy, "medium") if r["day"] == 5]
    free = [0] * 6
    for r in sorted((r for r in rows if r["start_slot"] is not None),
                    key=lambda r: (r["start_slot"], r["arrival_slot"], r["request_id"])):
        i = next(i for i, ready in enumerate(free) if ready <= r["start_slot"])
        r["stall"] = i
        free[i] = r["release_slot"] or r["departure_slot"]
    out[policy] = [{
        "id": r["driver_id"], "type": r["driver_type"], "rule": r["driver_strategy"],
        "arrive": r["arrival_slot"], "start": r["start_slot"], "finish": r["finish_slot"],
        "release": (r["release_slot"] or r["departure_slot"]) if r["start_slot"] is not None else None,
        "depart": r["departure_slot"], "stall": r.get("stall"), "need": r["requested_kwh"],
        "action": r["action"], "idle": r["idle_slots"], "fee": r["penalty"],
    } for r in rows]
Path(__file__).with_name("data.js").write_text("window.SIM = " + json.dumps(out) + ";\n", encoding="utf-8")
for policy, rows in out.items():
    q = [sum(1 for r in rows if r["arrive"] <= s < r["depart"] and (r["start"] is None or r["start"] > s)) for s in range(17)]
    print(policy, "queue", q)
for r in out["P1"]:
    if 9 in (r["start"], r["release"], r["arrive"]) or (r["start"] is None and r["depart"] == 9):
        print(r["id"], r["type"], "arr", r["arrive"], "start", r["start"], "rel", r["release"], "dep", r["depart"], "stall", r["stall"], r["action"])
