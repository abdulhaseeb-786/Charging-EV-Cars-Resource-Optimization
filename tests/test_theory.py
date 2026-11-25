"""Unit tests for the analytical game theory models (Sections 3, 4, 5)."""
import pytest
from src.theory import (
    NormalFormGame2x2,
    MemoryTreeGame,
    RepeatedGameSolver,
    BayesianGameSolver,
    EvolutionaryReplicator
)

def test_section_3a_normal_and_extensive():
    game = NormalFormGame2x2()
    
    # Check best responses: H strictly dominates C for both
    assert game.best_responses_p1("C") == "H"
    assert game.best_responses_p1("H") == "H"
    assert game.best_responses_p2("C") == "H"
    assert game.best_responses_p2("H") == "H"
    
    # Pure Nash equilibrium
    ne = game.pure_nash_equilibria()
    assert len(ne) == 1
    assert ne[0] == ("H", "H", (1.0, 1.0))
    
    # Extensive form backward induction
    spe = game.backward_induction_extensive()
    assert spe["p1_choice"] == "H"
    assert spe["p2_strategy"]["after_C"] == "H"
    assert spe["p2_strategy"]["after_H"] == "H"
    assert spe["path"] == ("H", "H")
    assert spe["payoffs"] == (1.0, 1.0)


def test_section_3b_and_3c_memory_tree():
    tree = MemoryTreeGame()
    
    # Full info backward induction
    full = tree.backward_induction_full_info()
    assert full["p1_root"] == "L"
    assert full["spe_path"] == ("L", "L", "R")
    assert full["payoffs"] == (8.0, 4.0)
    
    # Mixed vs Behavioral strategies
    comp = tree.mixed_vs_behavioral_comparison()
    assert comp["expected_mixed"] == 1.5
    assert comp["expected_behavioral"] == 4.25


def test_section_4a_repeated_games():
    solver = RepeatedGameSolver()
    
    # Finite 3 rounds
    finite = solver.finite_repeated(3)
    assert finite["total_payoff"] == 3.0
    assert finite["action_profile_each_round"] == ("H", "H")
    
    # Infinite discount factor threshold
    delta_star = solver.infinite_discount_threshold()
    assert pytest.approx(delta_star, abs=1e-5) == 0.40
    
    # Check at delta = 0.20 (cooperation fails)
    res_02 = solver.evaluate_discount_factor(0.20)
    assert pytest.approx(res_02["cooperate_stream"], abs=1e-5) == 5.0
    assert pytest.approx(res_02["deviate_stream"], abs=1e-5) == 6.25
    assert res_02["cooperation_sustainable"] is False
    
    # Check at delta = 0.50 (cooperation succeeds)
    res_05 = solver.evaluate_discount_factor(0.50)
    assert pytest.approx(res_05["cooperate_stream"], abs=1e-5) == 8.0
    assert pytest.approx(res_05["deviate_stream"], abs=1e-5) == 7.0
    assert res_05["cooperation_sustainable"] is True


def test_section_4b_bayesian_game():
    bayes = BayesianGameSolver(urgent_prior=0.30, fee=1.5)
    res = bayes.verify_proposed_bne()
    
    # Urgent type
    assert pytest.approx(res["urgent"]["exp_C"], abs=1e-5) == 1.20
    assert pytest.approx(res["urgent"]["exp_H"], abs=1e-5) == 1.00
    assert res["urgent"]["best_response"] == "C"
    
    # Flexible type
    assert pytest.approx(res["flexible"]["exp_C"], abs=1e-5) == 1.20
    assert pytest.approx(res["flexible"]["exp_H"], abs=1e-5) == 2.00
    assert res["flexible"]["best_response"] == "H"
    
    # Bayesian Nash Equilibrium confirmed
    assert res["is_bayesian_nash_equilibrium"] is True


def test_section_5a_evolutionary_replicator():
    rep = EvolutionaryReplicator(step_size=0.05, generations=30)
    
    # F = 0 run
    traj_f0 = rep.run_dynamics(fee=0.0, x0=0.5)
    g0, x0, fC0, fH0 = traj_f0[0]
    g1, x1, fC1, fH1 = traj_f0[1]
    
    assert g0 == 0 and x0 == 0.5
    assert fC0 == 2.0
    assert fH0 == 3.5
    # Strict hand check reproduction: x_1 = 0.48125
    assert pytest.approx(x1, abs=1e-6) == 0.48125
    
    # Check bounds for all 30 generations
    for _, x, _, _ in traj_f0:
        assert 0.0 <= x <= 1.0
        
    # F = 2 run
    traj_f2 = rep.run_dynamics(fee=2.0, x0=0.5)
    g1_f2, x1_f2, fC1_f2, fH1_f2 = traj_f2[1]
    assert pytest.approx(x1_f2, abs=1e-6) == 0.50625
    for _, x, _, _ in traj_f2:
        assert 0.0 <= x <= 1.0
