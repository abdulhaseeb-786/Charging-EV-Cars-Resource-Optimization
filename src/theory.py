"""Analytical game theory solvers for Sections 3, 4, and 5."""
from dataclasses import dataclass
from typing import Dict, List, Tuple

# =====================================================================
# Section 3.A: Normal & Extensive Form Games
# =====================================================================
class NormalFormGame2x2:
    def __init__(self):
        # Payoff matrix: actions ['C', 'H']
        # payoffs[a1][a2] = (p1_payoff, p2_payoff)
        self.payoffs = {
            "C": {"C": (4.0, 4.0), "H": (0.0, 6.0)},
            "H": {"C": (6.0, 0.0), "H": (1.0, 1.0)},
        }

    def best_responses_p1(self, p2_action: str) -> str:
        c_payoff = self.payoffs["C"][p2_action][0]
        h_payoff = self.payoffs["H"][p2_action][0]
        return "H" if h_payoff > c_payoff else "C"

    def best_responses_p2(self, p1_action: str) -> str:
        c_payoff = self.payoffs[p1_action]["C"][1]
        h_payoff = self.payoffs[p1_action]["H"][1]
        return "H" if h_payoff > c_payoff else "C"

    def pure_nash_equilibria(self) -> List[Tuple[str, str, Tuple[float, float]]]:
        equilibria = []
        for a1 in ["C", "H"]:
            for a2 in ["C", "H"]:
                if self.best_responses_p1(a2) == a1 and self.best_responses_p2(a1) == a2:
                    equilibria.append((a1, a2, self.payoffs[a1][a2]))
        return equilibria

    def backward_induction_extensive(self) -> Dict[str, any]:
        # P1 moves first, P2 observes then chooses
        # At subgame after P1 chooses C:
        p2_resp_c = "H" if self.payoffs["C"]["H"][1] > self.payoffs["C"]["C"][1] else "C"
        p1_val_if_c = self.payoffs["C"][p2_resp_c][0]

        # At subgame after P1 chooses H:
        p2_resp_h = "H" if self.payoffs["H"]["H"][1] > self.payoffs["H"]["C"][1] else "C"
        p1_val_if_h = self.payoffs["H"][p2_resp_h][0]

        p1_choice = "H" if p1_val_if_h > p1_val_if_c else "C"
        p2_choice = p2_resp_h if p1_choice == "H" else p2_resp_c
        terminal_payoffs = self.payoffs[p1_choice][p2_choice]

        return {
            "p1_choice": p1_choice,
            "p2_strategy": {"after_C": p2_resp_c, "after_H": p2_resp_h},
            "path": (p1_choice, p2_choice),
            "payoffs": terminal_payoffs,
        }


# =====================================================================
# Section 3.B & 3.C: Memory Tree & Mixed vs Behavioral Strategies
# =====================================================================
class MemoryTreeGame:
    def __init__(self):
        # Leaves from memory_tree.csv: (p1_first, p2_action, p1_second) -> (p1_payoff, p2_payoff)
        self.leaves = {
            ("L", "L", "L"): (1.0, 3.0),
            ("L", "L", "R"): (8.0, 4.0),
            ("L", "R", "L"): (6.0, 1.0),
            ("L", "R", "R"): (0.0, 2.0),
            ("R", "L", "L"): (6.0, 5.0),
            ("R", "L", "R"): (2.0, 2.0),
            ("R", "R", "L"): (3.0, 4.0),
            ("R", "R", "R"): (1.0, 1.0),
        }

    def backward_induction_full_info(self) -> Dict[str, any]:
        # Stage 3: P1 solves at all 4 nodes
        p1_moves = {}
        for a1 in ["L", "R"]:
            for a2 in ["L", "R"]:
                pay_l = self.leaves[(a1, a2, "L")][0]
                pay_r = self.leaves[(a1, a2, "R")][0]
                p1_moves[(a1, a2)] = "L" if pay_l > pay_r else "R"

        # Stage 2: P2 anticipates P1's stage 3 choice
        p2_moves = {}
        for a1 in ["L", "R"]:
            choice_if_l = p1_moves[(a1, "L")]
            p2_pay_l = self.leaves[(a1, "L", choice_if_l)][1]

            choice_if_r = p1_moves[(a1, "R")]
            p2_pay_r = self.leaves[(a1, "R", choice_if_r)][1]

            p2_moves[a1] = "L" if p2_pay_l > p2_pay_r else "R"

        # Stage 1: P1 anticipates P2's choice and subsequent P1 choice
        # If P1 plays L:
        p2_act_l = p2_moves["L"]
        p1_act_l = p1_moves[("L", p2_act_l)]
        val_l = self.leaves[("L", p2_act_l, p1_act_l)][0]

        # If P1 plays R:
        p2_act_r = p2_moves["R"]
        p1_act_r = p1_moves[("R", p2_act_r)]
        val_r = self.leaves[("R", p2_act_r, p1_act_r)][0]

        p1_root = "L" if val_l > val_r else "R"
        path = (p1_root, p2_moves[p1_root], p1_moves[(p1_root, p2_moves[p1_root])])
        payoffs = self.leaves[path]

        return {
            "p1_stage3_moves": p1_moves,
            "p2_stage2_moves": p2_moves,
            "p1_root": p1_root,
            "spe_path": path,
            "payoffs": payoffs,
        }

    def mixed_vs_behavioral_comparison(self) -> Dict[str, float]:
        # P2 is fixed to L after either first move
        # Leaves when P2 = L:
        # LL -> (L, L, L) payoff 1
        # LR -> (L, L, R) payoff 8
        # RL -> (R, L, L) payoff 6
        # RR -> (R, L, R) payoff 2
        p1_payoffs = {
            "LL": self.leaves[("L", "L", "L")][0],  # 1.0
            "LR": self.leaves[("L", "L", "R")][0],  # 8.0
            "RL": self.leaves[("R", "L", "L")][0],  # 6.0
            "RR": self.leaves[("R", "L", "R")][0],  # 2.0
        }

        # 1. Mixed Strategy: 50-50 lottery between always L (LL) and always R (RR)
        # Prob(LL) = 0.5, Prob(RR) = 0.5, Prob(LR) = 0, Prob(RL) = 0
        expected_mixed = 0.5 * p1_payoffs["LL"] + 0.5 * p1_payoffs["RR"]

        # 2. Behavioral Strategy: fresh 50-50 draws at each encounter
        # Prob(LL) = 0.25, Prob(LR) = 0.25, Prob(RL) = 0.25, Prob(RR) = 0.25
        expected_behavioral = 0.25 * (p1_payoffs["LL"] + p1_payoffs["LR"] + p1_payoffs["RL"] + p1_payoffs["RR"])

        return {
            "payoffs": p1_payoffs,
            "expected_mixed": expected_mixed,
            "expected_behavioral": expected_behavioral,
        }


# =====================================================================
# Section 4.A: Finite & Infinite Repeated Games
# =====================================================================
class RepeatedGameSolver:
    def __init__(self):
        # Base payoffs from Section 3
        self.cooperate_payoff = 4.0
        self.temptation_payoff = 6.0
        self.punish_payoff = 1.0
        self.sucker_payoff = 0.0

    def finite_repeated(self, rounds: int = 3) -> Dict[str, any]:
        # In every round, backward induction leaves unique stage-game NE: (H, H)
        per_round = self.punish_payoff
        total = rounds * per_round
        return {
            "rounds": rounds,
            "action_profile_each_round": ("H", "H"),
            "per_round_payoff": per_round,
            "total_payoff": total,
        }

    def infinite_discount_threshold(self) -> float:
        # Cooperate forever: 4 / (1 - delta)
        # Deviate at t=0: 6 + delta / (1 - delta)
        # 4 / (1 - delta) >= 6 + delta / (1 - delta)
        # 4 >= 6 - 6 delta + delta => 5 delta >= 2 => delta >= 0.40
        return (self.temptation_payoff - self.cooperate_payoff) / (self.temptation_payoff - self.punish_payoff)

    def evaluate_discount_factor(self, delta: float) -> Dict[str, float]:
        coop_stream = self.cooperate_payoff / (1.0 - delta)
        deviate_stream = self.temptation_payoff + (delta * self.punish_payoff) / (1.0 - delta)
        return {
            "delta": delta,
            "cooperate_stream": coop_stream,
            "deviate_stream": deviate_stream,
            "cooperation_sustainable": coop_stream >= deviate_stream,
        }


# =====================================================================
# Section 4.B: Bayesian Game with Private Urgency Types
# =====================================================================
class BayesianGameSolver:
    def __init__(self, urgent_prior: float = 0.30, fee: float = 1.5):
        self.pi = urgent_prior
        self.fee = fee
        # Payoff calculations:
        # C payoffs: vs C -> 4.0, vs H -> 0.0
        # H payoffs: base - fee + extra
        # Urgent: extra = 0.0 => vs C -> 6.0 - 1.5 = 4.5; vs H -> 1.0 - 1.5 = -0.5
        # Flexible: extra = 1.0 => vs C -> 6.0 - 1.5 + 1 = 5.5; vs H -> 1.0 - 1.5 + 1 = 0.5
        self.payoffs = {
            "urgent": {
                "C": {"C": 4.0, "H": 0.0},
                "H": {"C": 6.0 - self.fee + 0.0, "H": 1.0 - self.fee + 0.0},
            },
            "flexible": {
                "C": {"C": 4.0, "H": 0.0},
                "H": {"C": 6.0 - self.fee + 1.0, "H": 1.0 - self.fee + 1.0},
            },
        }

    def verify_proposed_bne(self) -> Dict[str, any]:
        # Proposed plan: Opponent plays C if Urgent, H if Flexible
        # Opponent plays C with prob pi, H with prob (1 - pi)
        prob_c = self.pi
        prob_h = 1.0 - self.pi

        # 1. Urgent player's expected payoff
        urgent_exp_c = prob_c * self.payoffs["urgent"]["C"]["C"] + prob_h * self.payoffs["urgent"]["C"]["H"]
        urgent_exp_h = prob_c * self.payoffs["urgent"]["H"]["C"] + prob_h * self.payoffs["urgent"]["H"]["H"]
        urgent_best = "C" if urgent_exp_c > urgent_exp_h else "H"

        # 2. Flexible player's expected payoff
        flex_exp_c = prob_c * self.payoffs["flexible"]["C"]["C"] + prob_h * self.payoffs["flexible"]["C"]["H"]
        flex_exp_h = prob_c * self.payoffs["flexible"]["H"]["C"] + prob_h * self.payoffs["flexible"]["H"]["H"]
        flex_best = "H" if flex_exp_h > flex_exp_c else "C"

        is_bne = (urgent_best == "C" and flex_best == "H")

        return {
            "urgent": {
                "exp_C": urgent_exp_c,
                "exp_H": urgent_exp_h,
                "best_response": urgent_best,
            },
            "flexible": {
                "exp_C": flex_exp_c,
                "exp_H": flex_exp_h,
                "best_response": flex_best,
            },
            "is_bayesian_nash_equilibrium": is_bne,
        }


# =====================================================================
# Section 5.A: Evolutionary Game & Discrete Replicator Dynamics
# =====================================================================
class EvolutionaryReplicator:
    def __init__(self, step_size: float = 0.05, generations: int = 30):
        self.step = step_size
        self.generations = generations

    def run_dynamics(self, fee: float, x0: float = 0.5) -> List[Tuple[int, float, float, float]]:
        # Returns list of tuples: (generation, x, fC, fH)
        trajectory = []
        x = x0

        for g in range(self.generations + 1):
            fC = 4.0 * x
            fH = (6.0 - fee) * x + (1.0 - fee) * (1.0 - x)
            trajectory.append((g, x, fC, fH))

            # Replicator update: x_next = x + step * x * (1 - x) * (fC - fH)
            x_next = x + self.step * x * (1.0 - x) * (fC - fH)
            # Bound check: must remain within [0, 1]
            x_next = max(0.0, min(1.0, x_next))
            x = x_next

        return trajectory
