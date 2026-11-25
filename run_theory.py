"""Interactive runner for all theoretical game theory solutions (Sections 3, 4, 5).
Run this script to inspect calculations, equilibrium proofs, and replicator steps:
    python run_theory.py
"""
from src.theory import (
    NormalFormGame2x2,
    MemoryTreeGame,
    RepeatedGameSolver,
    BayesianGameSolver,
    EvolutionaryReplicator
)

def print_header(title: str):
    print("\n" + "=" * 70)
    print(f" {title}")
    print("=" * 70)

def main():
    print_header("SECTION 3.A: NORMAL & EXTENSIVE FORM GAMES")
    nf = NormalFormGame2x2()
    ne = nf.pure_nash_equilibria()
    print("Payoff Matrix (C = Release, H = Hold 1 slot):")
    print("        P2: C        P2: H")
    print("P1: C   (4, 4)       (0, 6)")
    print("P1: H   (6, 0)       (1, 1)")
    print("\nBest Response Analysis:")
    print(" - If P2 plays C: P1 compares C(4) vs H(6) -> Best Response: H")
    print(" - If P2 plays H: P1 compares C(0) vs H(1) -> Best Response: H")
    print(f"-> Pure Nash Equilibrium: {ne[0][0]}, {ne[0][1]} with payoffs {ne[0][2]}")
    print("Note: (H, H) gives (1, 1), whereas joint cooperation (C, C) gives (4, 4).")
    print("This is the classic Prisoner's Dilemma caused by uncoordinated self-interest.")

    spe = nf.backward_induction_extensive()
    print("\nExtensive Form Game (P1 moves first, P2 observes):")
    print(f" - P2 subgame strategy: Play {spe['p2_strategy']['after_C']} if P1 plays C; Play {spe['p2_strategy']['after_H']} if P1 plays H.")
    print(f" - P1 anticipates P2: Choosing C gives 0; Choosing H gives 1.")
    print(f" - Subgame Perfect Equilibrium (SPE): P1 chooses {spe['p1_choice']}, resulting in path {spe['path']} and payoffs {spe['payoffs']}.")

    print_header("SECTION 3.B & 3.C: MEMORY TREE & MIXED VS BEHAVIORAL STRATEGIES")
    tree = MemoryTreeGame()
    full = tree.backward_induction_full_info()
    print("Full Information Backward Induction (memory_tree.csv):")
    print(f" - Equilibrium Path: {full['spe_path']}")
    print(f" - Terminal Payoffs (P1, P2): {full['payoffs']}")

    comp = tree.mixed_vs_behavioral_comparison()
    print("\nMixed vs. Behavioral Strategy Comparison (P2 fixed to L):")
    print("Payoffs when P2 plays L: LL=1, LR=8, RL=6, RR=2")
    print(f" 1. Mixed Strategy (50-50 lottery between always L and always R):")
    print(f"    E[U_mixed] = 0.5*(1) + 0.5*(2) = {comp['expected_mixed']:.2f}")
    print(f" 2. Behavioral Strategy (fresh 50-50 draws at each encounter):")
    print(f"    E[U_behavioral] = 0.25*(1 + 8 + 6 + 2) = {comp['expected_behavioral']:.2f}")
    print("Conclusion: With forgotten stage (imperfect recall), behavioral strategies")
    print("reach states LR and RL that the pure-plan lottery cannot, yielding 4.25 vs 1.50.")

    print_header("SECTION 4.A: FINITE & INFINITE REPEATED GAMES")
    rep = RepeatedGameSolver()
    finite = rep.finite_repeated(3)
    print(f"1. Finite Horizon (T = {finite['rounds']} known rounds):")
    print(f"   In round 3, unique NE is (H, H). By backward induction unravelling,")
    print(f"   action in every round is {finite['action_profile_each_round']}, giving total payoff: {finite['total_payoff']:.1f}")

    delta_star = rep.infinite_discount_threshold()
    print(f"\n2. Infinite Horizon (Grim Trigger Strategy):")
    print(f"   Critical discount factor threshold: delta >= {delta_star:.2f} (2/5)")
    for d in [0.20, 0.50]:
        res = rep.evaluate_discount_factor(d)
        status = "SUSTAINABLE" if res["cooperation_sustainable"] else "FAILS (Defection optimal)"
        print(f"   At delta = {d:.2f}: Cooperate Stream = {res['cooperate_stream']:.2f} | Deviate Stream = {res['deviate_stream']:.2f} -> {status}")

    print_header("SECTION 4.B: BAYESIAN GAME WITH PRIVATE URGENCY TYPES")
    bayes = BayesianGameSolver(urgent_prior=0.30, fee=1.5)
    bne = bayes.verify_proposed_bne()
    print(f"Prior: Urgent (pi = {bayes.pi:.2f}), Flexible (1-pi = {1-bayes.pi:.2f}), Fee F = {bayes.fee:.1f}")
    print("Proposed Strategy Profile: Urgent plays C, Flexible plays H")
    print("\nExpected Payoff Check for Player 1:")
    print(f" - Urgent Type:   E[U(C)] = {bne['urgent']['exp_C']:.2f} vs E[U(H)] = {bne['urgent']['exp_H']:.2f} -> Best: {bne['urgent']['best_response']}")
    print(f" - Flexible Type: E[U(C)] = {bne['flexible']['exp_C']:.2f} vs E[U(H)] = {bne['flexible']['exp_H']:.2f} -> Best: {bne['flexible']['best_response']}")
    print(f"-> Is this a Bayesian Nash Equilibrium? {'YES (Confirmed)' if bne['is_bayesian_nash_equilibrium'] else 'NO'}")

    print_header("SECTION 5.A: EVOLUTIONARY GAME (REPLICATOR DYNAMICS)")
    evo = EvolutionaryReplicator(step_size=0.05, generations=30)
    traj_f0 = evo.run_dynamics(fee=0.0, x0=0.5)
    traj_f2 = evo.run_dynamics(fee=2.0, x0=0.5)

    print("Step 1 Check for F = 0 (Starting at x0 = 0.5):")
    print(f" - fC = {traj_f0[0][2]:.2f}, fH = {traj_f0[0][3]:.2f}")
    print(f" - x_1 = {traj_f0[1][1]:.5f} (Target hand check in brief: 0.48125) -> {'MATCHED' if abs(traj_f0[1][1]-0.48125)<1e-6 else 'MISMATCH'}")

    print("\n30-Generation Trajectory Summary:")
    print(f"{'Gen':<6}{'x (F = 0, no fee)':<25}{'x (F = 2, with fee)':<25}")
    print("-" * 55)
    for g in [0, 1, 5, 10, 20, 30]:
        print(f"{g:<6}{traj_f0[g][1]:<25.5f}{traj_f2[g][1]:<25.5f}")
    print("-" * 55)
    print("Observation: Without fee (F=0), cooperation decays towards 0.")
    print("With fee (F=2), cooperation rises steadily towards 1.")
    print("=" * 70 + "\n")

if __name__ == "__main__":
    main()
