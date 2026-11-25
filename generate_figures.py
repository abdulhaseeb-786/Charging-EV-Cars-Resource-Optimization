"""Generate publication-quality figures for the project report and presentation."""
from pathlib import Path
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from src.theory import EvolutionaryReplicator

ROOT = Path(__file__).resolve().parent
OUTPUT_DIR = ROOT / "reports" / "figures"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# Set clean aesthetic style
plt.style.use("seaborn-v0_8-whitegrid" if "seaborn-v0_8-whitegrid" in plt.style.available else "default")
plt.rcParams.update({
    "font.family": "serif",
    "font.size": 11,
    "axes.labelsize": 12,
    "axes.titlesize": 13,
    "xtick.labelsize": 10,
    "ytick.labelsize": 10,
    "legend.fontsize": 10,
    "figure.titlesize": 14
})

def plot_evolutionary_dynamics():
    """Figure 1: Replicator Dynamics for F=0 and F=2 over 30 updates."""
    rep = EvolutionaryReplicator(step_size=0.05, generations=30)
    traj_f0 = rep.run_dynamics(fee=0.0, x0=0.5)
    traj_f2 = rep.run_dynamics(fee=2.0, x0=0.5)

    gens = [t[0] for t in traj_f0]
    x_f0 = [t[1] for t in traj_f0]
    x_f2 = [t[1] for t in traj_f2]

    fig, ax = plt.subplots(figsize=(7, 4.5), dpi=300)
    ax.plot(gens, x_f0, color="#d95f02", linewidth=2.2, linestyle="-", marker="o", markersize=4, label="No Penalty ($F = 0$)")
    ax.plot(gens, x_f2, color="#1b9e77", linewidth=2.2, linestyle="-", marker="s", markersize=4, label="Idle Penalty ($F = 2$)")

    # Mark starting and hand-check point
    ax.scatter([0], [0.5], color="black", s=50, zorder=5)
    ax.annotate("Initial Share $x_0 = 0.5$", xy=(0, 0.5), xytext=(2, 0.53),
                arrowprops=dict(arrowstyle="->", color="black", lw=1))

    ax.scatter([1], [0.48125], color="#d95f02", s=60, zorder=5)
    ax.annotate("Hand Check $x_1 = 0.48125$", xy=(1, 0.48125), xytext=(4, 0.44),
                arrowprops=dict(arrowstyle="->", color="#d95f02", lw=1))

    ax.set_xlabel("Replicator Generation / Update ($t$)")
    ax.set_ylabel("Share of Population Cooperating ($x$)")
    ax.set_title("Replicator Dynamics: Cooperation vs. Defection under Idle Penalties", fontweight="bold")
    ax.set_ylim(-0.02, 1.02)
    ax.set_xlim(-1, 31)
    ax.legend(loc="center right", frameon=True)
    plt.tight_layout()
    out_path = OUTPUT_DIR / "fig1_evolutionary_dynamics.png"
    fig.savefig(out_path)
    plt.close(fig)
    print(f"Saved: {out_path}")

def plot_empirical_policy_comparison():
    """Figure 2: Performance metrics comparing P0 vs P1 across demand scenarios."""
    df_comp = pd.read_csv(ROOT / "outputs" / "policy_comparisons.csv")
    main = df_comp[df_comp["experiment"] == "main"]

    scenarios = ["low", "medium", "high"]
    scenario_labels = ["Low Demand\n(12 req/day)", "Medium Demand\n(24 req/day)", "High Demand\n(36 req/day)"]

    mean_wait = [main[main["scenario"] == sc]["delta_wait_slots"].mean() for sc in scenarios]
    mean_comp = [main[main["scenario"] == sc]["delta_completion_rate"].mean() * 100.0 for sc in scenarios]
    mean_idle = [main[main["scenario"] == sc]["delta_idle_slots"].mean() for sc in scenarios]
    mean_util = [main[main["scenario"] == sc]["delta_avg_utility"].mean() for sc in scenarios]

    fig, axes = plt.subplots(2, 2, figsize=(9, 7), dpi=300)

    # Subplot A: Wait slots change
    ax = axes[0, 0]
    bars = ax.bar(scenario_labels, mean_wait, color="#7570b3", width=0.5)
    ax.axhline(0, color="black", linewidth=0.8)
    ax.set_ylabel("Change in Waiting Slots (P1 - P0)")
    ax.set_title("(a) Average Wait Time Reduction", fontweight="bold")
    for b in bars:
        ax.annotate(f"{b.get_height():+.2f}", xy=(b.get_x() + b.get_width()/2, b.get_height()),
                    xytext=(0, -14 if b.get_height() < 0 else 3), textcoords="offset points",
                    ha="center", fontweight="bold", fontsize=10)

    # Subplot B: Completion rate change
    ax = axes[0, 1]
    bars = ax.bar(scenario_labels, mean_comp, color="#1b9e77", width=0.5)
    ax.axhline(0, color="black", linewidth=0.8)
    ax.set_ylabel("Change in Fully Served Share (%)")
    ax.set_title("(b) Service Completion Rate Gain", fontweight="bold")
    for b in bars:
        ax.annotate(f"{b.get_height():+.2f}%", xy=(b.get_x() + b.get_width()/2, b.get_height()),
                    xytext=(0, 3), textcoords="offset points", ha="center", fontweight="bold", fontsize=10)

    # Subplot C: Idle slots change
    ax = axes[1, 0]
    bars = ax.bar(scenario_labels, mean_idle, color="#e7298a", width=0.5)
    ax.axhline(0, color="black", linewidth=0.8)
    ax.set_ylabel("Change in Total Idle Slots")
    ax.set_title("(c) Total Idle Slots Avoided", fontweight="bold")
    for b in bars:
        ax.annotate(f"{b.get_height():+.1f}", xy=(b.get_x() + b.get_width()/2, b.get_height()),
                    xytext=(0, -14), textcoords="offset points", ha="center", fontweight="bold", fontsize=10)

    # Subplot D: Net average utility change
    ax = axes[1, 1]
    colors = ["#d95f02" if u < 0 else "#2ca02c" for u in mean_util]
    bars = ax.bar(scenario_labels, mean_util, color=colors, width=0.5)
    ax.axhline(0, color="black", linewidth=0.8)
    ax.set_ylabel("Change in Mean Utility Points")
    ax.set_title("(d) Average Driver Utility Impact", fontweight="bold")
    for b in bars:
        ax.annotate(f"{b.get_height():+.2f}", xy=(b.get_x() + b.get_width()/2, b.get_height()),
                    xytext=(0, -14 if b.get_height() < 0 else 3), textcoords="offset points",
                    ha="center", fontweight="bold", fontsize=10)

    plt.tight_layout()
    out_path = OUTPUT_DIR / "fig2_policy_comparison_metrics.png"
    fig.savefig(out_path)
    plt.close(fig)
    print(f"Saved: {out_path}")

def plot_subgroup_welfare():
    """Figure 3: Welfare impact on Urgent vs. Flexible drivers."""
    df_comp = pd.read_csv(ROOT / "outputs" / "policy_comparisons.csv")
    main = df_comp[df_comp["experiment"] == "main"]

    scenarios = ["low", "medium", "high"]
    scenario_labels = ["Low Demand", "Medium Demand", "High Demand"]
    x = np.arange(len(scenarios))
    width = 0.35

    urgent_util = [main[main["scenario"] == sc]["delta_urgent_utility"].mean() for sc in scenarios]
    flex_util = [main[main["scenario"] == sc]["delta_flexible_utility"].mean() for sc in scenarios]

    fig, ax = plt.subplots(figsize=(7, 4.5), dpi=300)
    bars1 = ax.bar(x - width/2, urgent_util, width, label="Urgent Drivers ($v=3, w=3, h=1$)", color="#d95f02")
    bars2 = ax.bar(x + width/2, flex_util, width, label="Flexible Drivers ($v=2, w=1, h=2$)", color="#386cb0")

    ax.axhline(0, color="black", linewidth=0.8)
    ax.set_ylabel("Change in Average Utility (P1 - P0)")
    ax.set_title("Heterogeneous Welfare Impact: Urgent vs. Flexible Drivers", fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels(scenario_labels)
    ax.legend(frameon=True)

    for bars in [bars1, bars2]:
        for b in bars:
            val = b.get_height()
            ax.annotate(f"{val:+.2f}", xy=(b.get_x() + b.get_width()/2, val),
                        xytext=(0, -14 if val < 0 else 3), textcoords="offset points",
                        ha="center", fontsize=9, fontweight="bold")

    plt.tight_layout()
    out_path = OUTPUT_DIR / "fig3_subgroup_welfare.png"
    fig.savefig(out_path)
    plt.close(fig)
    print(f"Saved: {out_path}")

def plot_limit_check():
    """Figure 4: Inelastic Driver Behavior (Limit Check)."""
    df_comp = pd.read_csv(ROOT / "outputs" / "policy_comparisons.csv")
    limit = df_comp[df_comp["experiment"] == "limit_check_fixed_hold"]

    metrics = [
        "Waiting Time\n(Slots)",
        "Idle Time\n(Slots)",
        "Delivered Energy\n(kWh)",
        "Raw Utility\n(Before Fee)",
        "Final Utility\n(After Fee)"
    ]
    deltas = [
        limit["delta_wait_slots"].mean(),
        limit["delta_idle_slots"].mean(),
        limit["delta_delivered_kwh"].mean(),
        limit["delta_avg_util_before_pen"].mean(),
        limit["delta_avg_utility"].mean()
    ]

    colors = ["#7570b3", "#7570b3", "#7570b3", "#7570b3", "#e41a1c"]
    fig, ax = plt.subplots(figsize=(7.5, 4.2), dpi=300)
    bars = ax.bar(metrics, deltas, color=colors, width=0.45)
    ax.axhline(0, color="black", linewidth=0.8)
    ax.set_ylabel("Mean Difference (P1 - P0)")
    ax.set_title("Limit Check: Impact of Penalty under Inelastic Behavior (Fixed Hold)", fontweight="bold")
    ax.set_ylim(-2.0, 0.8)

    for b in bars:
        val = b.get_height()
        ax.annotate(f"{val:+.2f}", xy=(b.get_x() + b.get_width()/2, val),
                    xytext=(0, -14 if val < 0 else 3), textcoords="offset points",
                    ha="center", fontweight="bold", fontsize=10)

    plt.tight_layout()
    out_path = OUTPUT_DIR / "fig4_limit_check_inelastic.png"
    fig.savefig(out_path)
    plt.close(fig)
    print(f"Saved: {out_path}")

if __name__ == "__main__":
    plot_evolutionary_dynamics()
    plot_empirical_policy_comparison()
    plot_subgroup_welfare()
    plot_limit_check()
