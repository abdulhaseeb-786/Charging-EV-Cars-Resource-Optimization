"""Core discrete-time EV queue simulator."""
from typing import List, Dict, Optional, Tuple
from src.models import Driver, SessionRequest, Charger, Policy, VisitResult
from src.driver_rules import decide_hold_slots

class SimulationDay:
    def __init__(
        self,
        day: int,
        scenario: str,
        requests: List[SessionRequest],
        chargers: List[Charger],
        drivers: Dict[str, Driver],
        policy: Policy,
        end_boundary: int = 16,
        slot_minutes: int = 30,
        forced_strategy: Optional[str] = None,
        driver_fixed_actions: Optional[Dict[str, str]] = None
    ):
        self.day = day
        self.scenario = scenario
        self.requests = sorted(requests, key=lambda r: (r.arrival_slot, r.driver_id))
        self.chargers = chargers
        self.drivers = drivers
        self.policy = policy
        self.end_boundary = end_boundary
        self.slot_minutes = slot_minutes
        self.forced_strategy = forced_strategy
        self.driver_fixed_actions = driver_fixed_actions or {}
        
        self.nominal_slot_kwh = (6.0 * (slot_minutes / 60.0))  # 3.0 kWh for 6 kW in 30 min
        self.waiting_queue: List[SessionRequest] = []
        self.completed_visits: List[VisitResult] = []

    def run(self) -> List[VisitResult]:
        # Reset daily charger states (chargers start day free)
        for c in self.chargers:
            c.clear()
        self.waiting_queue = []
        self.completed_visits = []

        for t in range(self.end_boundary + 1):
            self._step_boundary(t)

        return self.completed_visits

    def _step_boundary(self, t: int):
        # -------------------------------------------------------------
        # Step 1: Process energy from previous slot [t-1, t) & Departures
        # -------------------------------------------------------------
        if t > 0:
            # 1a: Deliver energy to actively charging cars in [t-1, t)
            for c in self.chargers:
                if c.state == "charging":
                    req = c.current_request
                    needed = req.requested_kwh - c.delivered_kwh
                    deliver = min(self.nominal_slot_kwh, needed)
                    c.delivered_kwh += deliver

                    if c.delivered_kwh >= req.requested_kwh - 1e-9:
                        c.finish_slot = t

            # 1b: Check expiring holds from previous steps
            for c in self.chargers:
                if c.state == "holding" and c.release_slot == t:
                    self._finalize_served_driver(c, t)

            # 1c: Check departure deadlines arriving at t for charging cars
            for c in self.chargers:
                if c.state == "charging":
                    req = c.current_request
                    if req.departure_slot == t:
                        # Departure arrived! Must leave now.
                        self._finalize_served_driver(c, t)

        # 1d: Check unserved drivers in queue whose departure has arrived
        remaining_queue = []
        for req in self.waiting_queue:
            if req.departure_slot == t:
                # Driver departed without ever starting service
                self._finalize_unserved_driver(req, t)
            else:
                remaining_queue.append(req)
        self.waiting_queue = remaining_queue

        # -------------------------------------------------------------
        # Step 2: Post-charge decisions for newly completed drivers
        # -------------------------------------------------------------
        for c in self.chargers:
            if c.state == "charging" and c.finish_slot == t:
                req = c.current_request
                driver = self.drivers.get(req.driver_id)
                # If finish == departure, forced release already handled or max_legal_hold == 0
                max_legal_hold = min(2, req.departure_slot - t)
                
                if max_legal_hold > 0:
                    # Decide hold
                    if req.driver_id in self.driver_fixed_actions:
                        fixed_act = self.driver_fixed_actions[req.driver_id]
                        if fixed_act == "hold_1":
                            chosen_hold = 1 if max_legal_hold >= 1 else 0
                        elif fixed_act == "hold_2":
                            chosen_hold = 2 if max_legal_hold >= 2 else max_legal_hold
                        elif fixed_act == "hold":
                            chosen_hold = max_legal_hold
                        else:
                            chosen_hold = 0
                    else:
                        chosen_hold = decide_hold_slots(
                            driver=driver,
                            max_legal_hold=max_legal_hold,
                            fee_per_idle_slot=self.policy.fee_per_idle_slot,
                            forced_strategy=self.forced_strategy
                        )

                    if chosen_hold > 0:
                        c.state = "holding"
                        c.release_slot = t + chosen_hold
                    else:
                        # Immediate release at t
                        c.release_slot = t
                        self._finalize_served_driver(c, t)
                else:
                    # No hold can fit before departure: forced release
                    c.release_slot = t
                    self._finalize_served_driver(c, t)

        # Stop if at end boundary (no charging interval after boundary 16)
        if t == self.end_boundary:
            # Final cleanup of any still waiting drivers
            for req in self.waiting_queue:
                self._finalize_unserved_driver(req, t)
            self.waiting_queue = []
            return

        # -------------------------------------------------------------
        # Step 3: Ingest new arrivals and allocate free chargers
        # -------------------------------------------------------------
        new_arrivals = [r for r in self.requests if r.arrival_slot == t]
        self.waiting_queue.extend(new_arrivals)
        # Sort queue: arrival_slot ascending, then driver_id ascending
        self.waiting_queue.sort(key=lambda r: (r.arrival_slot, r.driver_id))

        # Allocate free chargers
        free_chargers = [c for c in self.chargers if c.is_free()]
        free_chargers.sort(key=lambda c: c.charger_id)

        while free_chargers and self.waiting_queue:
            req = self.waiting_queue.pop(0)
            charger = free_chargers.pop(0)
            
            charger.current_driver_id = req.driver_id
            charger.current_request = req
            charger.delivered_kwh = 0.0
            charger.start_slot = t
            charger.finish_slot = None
            charger.release_slot = None
            charger.state = "charging"

    def _finalize_served_driver(self, charger: Charger, current_t: int):
        req = charger.current_request
        driver = self.drivers.get(req.driver_id)
        
        start_slot = charger.start_slot
        finish_slot = charger.finish_slot
        release_slot = charger.release_slot if charger.release_slot is not None else current_t
        delivered_kwh = charger.delivered_kwh
        fully_served = (delivered_kwh >= req.requested_kwh - 1e-9)
        waiting_slots = start_slot - req.arrival_slot

        if fully_served:
            idle_slots = release_slot - finish_slot
            if idle_slots == 0:
                action = "release"
            elif idle_slots == 1:
                action = "hold_1"
            elif idle_slots == 2:
                action = "hold_2"
            else:
                action = f"hold_{idle_slots}"
        else:
            idle_slots = 0
            action = "incomplete"

        v = driver.value_per_kwh if driver else 2.0
        w = driver.wait_cost_per_slot if driver else 1.0
        h = driver.idle_benefit_per_slot if driver else 2.0
        F = self.policy.fee_per_idle_slot

        penalty = F * idle_slots
        utility_before_penalty = (v * delivered_kwh) - (w * waiting_slots) + (h * idle_slots)
        utility = utility_before_penalty - penalty

        # Update driver history for reciprocal rule
        if driver:
            driver.last_visit_fully_served = fully_served
            driver.last_visit_wait_slots = waiting_slots

        result = VisitResult(
            request_id=req.request_id,
            driver_id=req.driver_id,
            day=self.day,
            scenario=self.scenario,
            arrival_slot=req.arrival_slot,
            departure_slot=req.departure_slot,
            requested_kwh=req.requested_kwh,
            start_slot=start_slot,
            finish_slot=finish_slot,
            release_slot=release_slot,
            delivered_kwh=delivered_kwh,
            waiting_slots=waiting_slots,
            action=action,
            idle_slots=idle_slots,
            penalty=penalty,
            utility=utility,
            utility_before_penalty=utility_before_penalty,
            fully_served=fully_served,
            driver_type=driver.private_type if driver else "unknown",
            driver_strategy=driver.private_strategy if driver else "unknown"
        )
        self.completed_visits.append(result)
        charger.clear()

    def _finalize_unserved_driver(self, req: SessionRequest, current_t: int):
        driver = self.drivers.get(req.driver_id)
        waiting_slots = req.departure_slot - req.arrival_slot
        w = driver.wait_cost_per_slot if driver else 1.0
        utility = - (w * waiting_slots)

        if driver:
            driver.last_visit_fully_served = False
            driver.last_visit_wait_slots = waiting_slots

        result = VisitResult(
            request_id=req.request_id,
            driver_id=req.driver_id,
            day=self.day,
            scenario=self.scenario,
            arrival_slot=req.arrival_slot,
            departure_slot=req.departure_slot,
            requested_kwh=req.requested_kwh,
            start_slot=None,
            finish_slot=None,
            release_slot=None,
            delivered_kwh=0.0,
            waiting_slots=waiting_slots,
            action="unserved",
            idle_slots=0,
            penalty=0.0,
            utility=utility,
            utility_before_penalty=utility,
            fully_served=False,
            driver_type=driver.private_type if driver else "unknown",
            driver_strategy=driver.private_strategy if driver else "unknown"
        )
        self.completed_visits.append(result)


class EVSimulator:
    """Manages multi-day charging simulations."""
    def __init__(
        self,
        chargers: List[Charger],
        drivers: Dict[str, Driver],
        policy: Policy,
        end_boundary: int = 16,
        slot_minutes: int = 30
    ):
        self.chargers = chargers
        self.drivers = drivers
        self.policy = policy
        self.end_boundary = end_boundary
        self.slot_minutes = slot_minutes

    def reset_driver_histories(self):
        for d in self.drivers.values():
            d.reset_history()

    def run_simulation(
        self,
        requests: List[SessionRequest],
        scenario: str = "custom",
        forced_strategy: Optional[str] = None,
        driver_fixed_actions: Optional[Dict[str, str]] = None
    ) -> List[VisitResult]:
        # Group requests by day
        days = sorted(list({r.day for r in requests}))
        all_results: List[VisitResult] = []

        for d in days:
            day_requests = [r for r in requests if r.day == d]
            day_sim = SimulationDay(
                day=d,
                scenario=scenario,
                requests=day_requests,
                chargers=self.chargers,
                drivers=self.drivers,
                policy=self.policy,
                end_boundary=self.end_boundary,
                slot_minutes=self.slot_minutes,
                forced_strategy=forced_strategy,
                driver_fixed_actions=driver_fixed_actions
            )
            day_results = day_sim.run()
            all_results.extend(day_results)

        return all_results
