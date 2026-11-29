# Fair Access to Shared EV Chargers

Multi-Agent Game Theory Simulation and Empirical Study of Idle Penalties, Congestion, and Heterogeneous Drivers.

## 📌 Project Overview
Shared Electric Vehicle (EV) charging facilities face a severe congestion bottleneck when drivers who finish charging keep stalls occupied for parking. This project investigates whether financial idle penalties reduce waiting time and how they affect heterogeneous drivers (Urgent vs. Flexible).

- **Simulated Infrastructure**: 1 site, 6 identical 6 kW chargers, 16 half-hour slots per day (08:00–16:00).
- **Population**: 40 heterogeneous drivers (Urgent vs. Flexible) across 60 simulated days.
- **Policies Compared**:
  - **P0**: First-Come, First-Served (FCFS) with no penalty ($F = 0$).
  - **P1**: FCFS with an idle penalty of 2 utility points per slot ($F = 2$).
- **Experimental Scope**: 30 main runs (2 policies × 3 demand levels × 5 seeds) + 10 limit-check runs (fixed inelastic hold behavior).

---

## 🚀 Quick Start

### 1. Environment Setup
```powershell
# Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt
```

### 2. Run Verification Checks & Mini-Case
```powershell
# Validate the 1-charger 3-driver mini case against expected arithmetic
python run_mini_case.py
```

### 3. Run Analytical Game Theory Models
```powershell
# Solves Normal/Extensive form, Memory trees, Repeated games, Bayesian BNE, and Replicator dynamics
python run_theory.py
```

### 4. Run Batch Simulation Experiments (40 Runs)
```powershell
# Executes 30 main runs + 10 limit checks and outputs summary metrics
python run_experiments.py
```

### 5. Run Automated Tests
```powershell
pytest -v
```

### 6. Generate Publication Figures
```powershell
python generate_figures.py
```

### 7. Explore the Interactive Dashboard
```powershell
streamlit run app.py
```

The dashboard reads the experiment summaries and visit-level logs in `outputs/`.
If those files are missing, run `python run_experiments.py` first. Use the
scenario, policy, seed, day, and visit controls to compare outcomes and inspect
the recorded driver decision for an individual session.

---

## 📂 Project Architecture

```
├── data/                    <- Generated seed datasets (seeds 0 through 4)
├── outputs/                 <- Visit-level CSV logs and comparison tables
│   ├── visits/              <- 40 detailed session-by-session CSV files
│   ├── summary_runs.csv     <- Run-by-run metrics across all 40 runs
│   └── policy_comparisons.csv <- Pairwise P1 vs P0 delta analysis
├── reports/                 <- Course deliverables and documentation
│   ├── proposal.md          <- Checkpoint 1: One-Page Proposal
│   ├── final_report.md      <- 6–8 Page Final Semester Project Report
│   └── figures/             <- Publication-quality visualization charts
├── src/                     <- Modular simulation and game theory package
│   ├── models.py            <- Data classes (Driver, SessionRequest, Charger, Policy)
│   ├── driver_rules.py      <- Decision heuristics (Release, Hold, Reciprocal, Fee-Aware)
│   ├── data_loader.py       <- CSV parsing into structured models
│   ├── simulator.py         <- Discrete-time event loop & utility accounting
│   ├── metrics.py           <- Statistical aggregation & delta metrics
│   ├── theory.py            <- Analytical solvers for Sections 3, 4, 5
│   └── experiments.py       <- Batch experiment execution pipeline
├── tests/                   <- Test suite
│   ├── test_mini_case.py    <- Asserts 100% arithmetic match on mini case
│   ├── test_theory.py       <- Verifies game-theoretic mathematical proofs
│   └── test_experiments.py  <- Tests batch runner and export integrity
├── run_mini_case.py         <- Interactive runner for the mini-case
├── run_theory.py            <- Interactive runner for theoretical models
├── run_experiments.py       <- Interactive runner for the 40 simulation runs
├── generate_figures.py      <- Script generating report figures
├── requirements.txt         <- Pinned Python dependencies
└── pytest.ini               <- Pytest path configuration
```

---

## 📊 Summary of Findings
1. **Waiting Time Reduction**: Policy P1 reduces queuing delay by **0.14 to 0.24 half-hour slots (up to 14.4%)** across all demand levels.
2. **Turnover & Completion**: Eliminates over **260 idle slots** per 60-day run, improving full-service completion rates by **+1.8% to +3.5%**.
3. **Distributional Equity**:
   - **Urgent Drivers** gain heavily (**+0.94 utility points** at medium demand) due to shorter queues.
   - **Flexible Drivers** lose utility under unconstrained low demand (**-1.13 points**), where chargers are not congested and fees act as a deadweight tax.
4. **Behavioral Inelasticity (Limit Check)**: When driver behavior is fixed, fees fail to alter congestion and decrease utility by **-1.45 points** as a pure tax.
