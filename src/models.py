"""Data models for EV charging simulation."""
from dataclasses import dataclass, field
from typing import Optional, Literal

@dataclass
class Driver:
    driver_id: str
    private_type: Literal["urgent", "flexible"]
    value_per_kwh: float
    wait_cost_per_slot: float
    idle_benefit_per_slot: float
    private_strategy: str  # 'release', 'hold', 'reciprocal', 'fee_aware'
    # State tracking across visits within a simulation run
    last_visit_fully_served: Optional[bool] = None
    last_visit_wait_slots: Optional[int] = None
    
    def reset_history(self):
        self.last_visit_fully_served = None
        self.last_visit_wait_slots = None


@dataclass
class SessionRequest:
    request_id: str
    driver_id: str
    arrival_slot: int
    departure_slot: int
    requested_kwh: float
    day: int = 1
    scenario: str = "custom"


@dataclass
class Charger:
    charger_id: str
    power_kw: float = 6.0
    # Current occupant state
    current_driver_id: Optional[str] = None
    current_request: Optional[SessionRequest] = None
    delivered_kwh: float = 0.0
    start_slot: Optional[int] = None
    finish_slot: Optional[int] = None
    release_slot: Optional[int] = None
    state: Literal["idle", "charging", "holding"] = "idle"

    def is_free(self) -> bool:
        return self.state == "idle"

    def clear(self):
        self.current_driver_id = None
        self.current_request = None
        self.delivered_kwh = 0.0
        self.start_slot = None
        self.finish_slot = None
        self.release_slot = None
        self.state = "idle"


@dataclass
class Policy:
    policy_id: str
    name: str
    fee_per_idle_slot: float = 0.0
    use_history: bool = False


@dataclass
class VisitResult:
    request_id: str
    driver_id: str
    day: int
    scenario: str
    arrival_slot: int
    departure_slot: int
    requested_kwh: float
    start_slot: Optional[int] = None
    finish_slot: Optional[int] = None
    release_slot: Optional[int] = None
    delivered_kwh: float = 0.0
    waiting_slots: int = 0
    action: str = "unserved"  # 'release', 'hold_1', 'hold_2', 'forced_release', 'incomplete', 'unserved'
    idle_slots: int = 0
    penalty: float = 0.0
    utility: float = 0.0
    utility_before_penalty: float = 0.0
    fully_served: bool = False
    driver_type: str = "unknown"
    driver_strategy: str = "unknown"
