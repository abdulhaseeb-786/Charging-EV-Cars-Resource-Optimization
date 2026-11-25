"""Driver decision heuristics for post-charge hold/release choices."""
from typing import Literal
from src.models import Driver

def decide_hold_slots(
    driver: Driver,
    max_legal_hold: int,
    fee_per_idle_slot: float,
    forced_strategy: str = None
) -> int:
    """
    Determines the number of idle hold slots (0, 1, or 2) chosen by the driver.
    max_legal_hold: min(2, departure_slot - finish_slot)
    forced_strategy: override driver's private_strategy (e.g. for limit checks)
    """
    if max_legal_hold <= 0:
        return 0

    strategy = forced_strategy if forced_strategy is not None else driver.private_strategy

    if strategy == "release":
        return 0

    elif strategy == "hold":
        return max_legal_hold

    elif strategy == "reciprocal":
        # First visit ever: Release
        if driver.last_visit_fully_served is None:
            return 0
        # If previous visit was fully served with at most 2 waiting slots: Release
        if driver.last_visit_fully_served and (driver.last_visit_wait_slots is not None and driver.last_visit_wait_slots <= 2):
            return 0
        else:
            # Otherwise Hold 1 if legal, else Release
            return 1 if max_legal_hold >= 1 else 0

    elif strategy == "fee_aware":
        # Maximize (h - F) * O over legal O in {0, ..., max_legal_hold}
        # Resolve ties by Release (O = 0)
        h = driver.idle_benefit_per_slot
        F = fee_per_idle_slot
        
        best_O = 0
        best_payoff = 0.0  # Payoff for O = 0 is always (h - F) * 0 = 0
        
        # Test legal O > 0. If strictly greater than best_payoff, pick it.
        # Strict inequality ensures tie-breaking goes to O = 0 (Release).
        for O in range(1, max_legal_hold + 1):
            payoff = (h - F) * O
            if payoff > best_payoff:
                best_payoff = payoff
                best_O = O
                
        return best_O

    else:
        raise ValueError(f"Unknown driver strategy: {strategy}")
