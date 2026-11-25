# Project Proposal: Fair Access to Shared EV Chargers

**Course**: Multi-Agent Systems / Algorithmic Game Theory  
**Deliverable**: Checkpoint 1 — One-Page Proposal and Input Checks  

---

### 1. Problem Statement & Research Question
Shared Electric Vehicle (EV) charging facilities face a severe congestion bottleneck: drivers who have finished charging often leave their vehicles plugged in, occupying the charger as a de facto parking space (an "idle hold"). This negative externality imposes delays on subsequent drivers waiting in the queue. 

Real-world commercial charging networks (such as Electrify America [1]) have introduced financial **idle fees** to disincentivize prolonged post-charge occupation. However, drivers exhibit heterogeneous preferences: some have urgent travel requirements and high waiting costs, while others possess flexible schedules and place higher value on idle parking convenience. Consequently, an operational policy that improves aggregate throughput may disproportionately penalize or harm specific driver segments.

**Core Research Question**:  
> *Does an idle penalty reduce waiting, and how does it affect drivers with different needs?*

---

### 2. Required Scope & Experimental Design
The study models a municipal shared charging station operating under discrete half-hour time boundaries ($t \in \{0, \dots, 16\}$, spanning 08:00–16:00):
- **Infrastructure**: One site equipped with six identical 6 kW chargers. Each charger delivers up to 3 kWh per 30-minute slot.
- **Population**: A pool of 40 heterogeneous drivers divided into two private types:
  - *Urgent Drivers* ($v=3, w=3, h=1$): High energy value, severe wait penalty, low idle benefit.
  - *Flexible Drivers* ($v=2, w=1, h=2$): Moderate energy value, low wait penalty, high idle benefit.
- **Policy Comparison**:
  - **Policy P0**: First-Come, First-Served (FCFS) priority queue with zero idle fee ($F = 0$).
  - **Policy P1**: Identical FCFS queue ordering with an idle penalty of 2 utility points per slot ($F = 2$).
- **Experimental Matrix**:
  - 3 Demand Levels: Low (12 req/day), Medium (24 req/day), High (36 req/day).
  - 5 Random Seeds: Seeds 0, 1, 2, 3, and 4 generated via independent random streams.
  - 60 Simulated Days per run: 30 main runs ($2 \text{ policies} \times 3 \text{ demands} \times 5 \text{ seeds}$) + 10 limit-check runs (medium demand with fixed inelastic hold behavior).

---

### 3. Theoretical Framework & Game-Theoretic Models
In addition to the discrete-event queue simulator, the project analyzes driver behavior using formal game-theoretic concepts (Shoham & Leyton-Brown [2]):
1. **Normal and Extensive Form Games**: Modeling the $2 \times 2$ simultaneous and sequential shared-use cycle, identifying pure-strategy Nash equilibria and Subgame Perfect Equilibria (SPE) via backward induction.
2. **Information Sets and Recall**: Formulating booking trees with full information, forgotten own actions, and forgotten stages (absent-minded driver), comparing pure-plan mixed lotteries against behavioral randomization.
3. **Repeated Games**: Analyzing finite unravelling ($T=3$) versus infinite grim-trigger cooperation, deriving the critical discount factor threshold ($\delta^* = 0.40$).
4. **Bayesian Games**: Evaluating asymmetric urgency under prior $\pi = 0.30$ and fee $F = 1.5$, verifying the Bayesian Nash Equilibrium profile $(C \text{ if Urgent}, H \text{ if Flexible})$.
5. **Evolutionary Replicator Dynamics**: Simulating discrete replicator equations over 30 generations to contrast cooperation decay under $F=0$ against evolutionary adoption under $F=2$.

---

### 4. Input Integrity & Verification Gate
All input files have been systematically generated and validated:
- **Seed Datasets**: Datasets for seeds 0–4 (`data_seed_0` to `data_seed_4`) each contain 4,320 sessions across 60 days with valid arrival and departure slots ($0 \le \text{arr} < \text{dep} \le 16$) and energy requests multiples of 3 kWh.
- **Mini-Case Arithmetic Check**: The simulation engine was strictly validated against `mini_case_expected.json` on the 1-charger, 3-driver benchmark:
  - *All Release*: Total Wait = 4 slots, Delivered = 15 kWh, Total Utility = 25 (100% exact match).
  - *A Holds 1 Slot*: Total Wait = 6 slots, Delivered = 15 kWh, Total Utility = 23 (100% exact match).
- **Automated Test Suite**: 8 automated tests in `pytest` verify the queue engine, all game-theoretic derivations, and batch experiment pipelines.

---

### References
- [1] Electrify America, "What are idle fees and how do they work?", Charging FAQ, 2024.
- [2] Shoham, Y., & Leyton-Brown, K., *Multiagent Systems: Algorithmic, Game-Theoretic, and Logical Foundations*, Cambridge University Press, 2008.
