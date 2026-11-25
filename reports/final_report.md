# Fair Access to Shared EV Chargers: An Algorithmic Game-Theoretic Study of Idle Penalties, Congestion, and Heterogeneous Drivers

**Course**: Multi-Agent Systems (Semester 7)  
**Project**: Four-Week Semester Project  

---

## Executive Abstract
Public and shared electric vehicle (EV) charging facilities operate under persistent space and power constraints. When drivers finish charging but remain plugged in to use the stall as convenient parking (an "idle hold"), they impose a severe negative waiting externality on other queueing vehicles. Commercial operators attempt to mitigate this congestion by imposing idle fees. However, because drivers possess private, heterogeneous valuations for energy, waiting time, and parking convenience, uniform pricing rules produce complex redistributive effects. 

This report presents a comprehensive game-theoretic and empirical investigation into the mechanics of idle penalties. We formulate a discrete-event queue simulator modeling 40 heterogeneous drivers competing for 6 identical 6 kW chargers across 60 simulated days under three demand scenarios (Low, Medium, High) and five random seeds. We rigorously contrast **Policy P0** (First-Come, First-Served, no penalty) against **Policy P1** (FCFS with an idle penalty of 2 utility points per slot). In parallel, we establish analytical solutions across normal and extensive forms, imperfect information trees, finite/infinite repeated games, Bayesian Nash equilibria, and evolutionary replicator dynamics. 

Our empirical results (covering 40 simulation runs and 72,000 charging requests) demonstrate that an idle penalty significantly mitigates station congestion—reducing average waiting time by up to **0.24 slots (14.4%)** and increasing full-service completion rates by **+3.54%**—while eliminating over 260 idle slots per 60-day run. However, the policy produces sharp welfare disparities: **Urgent drivers** gain substantially (+0.94 utility points at medium demand), whereas **Flexible drivers** suffer net welfare losses under low demand (-1.13 points), where chargers are underutilized and the fee acts as a deadweight tax. Furthermore, our 10-run limit check empirically demonstrates that when driver behavior is inelastic, penalties fail to alter station congestion and reduce driver utility by **-1.45 points** as a pure tax.

---

## 1. Introduction & Related Literature

### 1.1 The Shared Charging Access Bottleneck
As electric vehicle adoption expands, public and workplace charging hubs face mounting demand outstripping available physical stalls. While battery replenishment requires a finite time window, parked vehicles often remain tethered for hours post-completion. This behavior transforms rapid-charging infrastructure into long-term parking stalls, creating substantial queueing deadweight loss [1].

In market environments, commercial networks (e.g., Electrify America [1], Tesla Superchargers) levy recurring "idle fees" (e.g., \$0.40–\$1.00 per minute) once a vehicle has reached full charge. While intuition suggests fees will deter lingering, multi-agent interactions among self-interested drivers create intricate strategic dynamics:
- Drivers possess **private types**: Some are *Urgent* (facing strict travel schedules and high waiting costs), while others are *Flexible* (capable of deferring trips and valuing destination parking).
- Real-world networks cannot observe private utility functions, meaning policy interventions must rely on coarse queuing rules and public fee signals.

### 1.2 Core Research Question
This project addresses the central question:
$$\textbf{Does an idle penalty reduce waiting, and how does it affect drivers with different needs?}$$
Specifically:
1. Under what demand conditions does an idle penalty improve social welfare?
2. Which driver segments benefit, and which suffer a net welfare reduction?
3. What occurs when driver behavior is inelastic and incapable of responding to economic penalties?

### 1.3 Literature Context & Differences
Our modeling integrates theoretical foundations from algorithmic game theory (Shoham & Leyton-Brown [2]) with empirical EV charging datasets (ACN-Data, Lee et al. [3]) and evolutionary distribution models [4]:
- **Multiagent Game Theory [2]**: Provides the formal framework for sequential moves, information sets, repeated interaction, Bayesian type priors, and population learning.
- **ACN-Data [3]**: Real-world workplace charging data from Caltech/JPL demonstrates that connection durations frequently exceed charging durations by factors of 2 to 4. However, as noted in the project brief, empirical traces do not reveal private driver urgency, true required energy, or utility weights. Hence, synthetic controlled experiments are essential.
- **Evolutionary Game Models [4]**: Explores how charging facilities evolve shared behavioral norms. Unlike macro-grid distribution models, our study isolates individual micro-decisions at the charger boundary.

---

## 2. Charging System Architecture & Simulation Mechanics

### 2.1 Discrete-Time Simulator Specifications
The simulation engine models a dedicated charging site operating on a discrete half-hour grid:
- **Horizon**: 16 half-hour intervals per day ($t \in \{0, 1, \dots, 16\}$, representing 08:00 to 16:00). Charging interval $t$ covers $[t, t+1)$. Boundary 16 marks the hard termination of the operating day.
- **Supply**: 6 identical chargers rated at 6 kW. Each delivers up to 3 kWh per 30-minute interval ($\min(3.0, \text{requested\_kwh} - \text{delivered\_kwh})$).
- **Population**: 40 unique drivers ($D001$ to $D040$) drawn into daily active subsets: Low Demand (12 drivers/day), Medium Demand (24 drivers/day), High Demand (36 drivers/day).

### 2.2 Event Scheduling Order
To eliminate execution ambiguities, events at boundary $t$ execute in strict chronological sequence:
1. **Energy Finalization & Departures**: Complete energy delivery for interval $[t-1, t)$. Vehicles reaching requested energy are flagged with $\text{finish\_slot} = t$. Expired holds ($\text{release\_slot} == t$) and vehicles reaching departure deadlines ($\text{departure\_slot} == t$) are removed. Queueing drivers reaching departure are terminated as unserved.
2. **Post-Charge Decision Phase**: Newly completed drivers with remaining time before departure evaluate legal post-charge actions: $\text{Release}$ (0 slots), $\text{Hold 1}$ (1 slot), or $\text{Hold 2}$ (2 slots), subject to $t + \text{hold} \le \text{departure\_slot}$. If hold is 0, the charger is cleared immediately at $t$.
3. **Queue Ingestion & Charger Allocation**: New session requests arriving at $t$ enter the queue. The queue is sorted by $(\text{arrival\_slot} \uparrow, \text{driver\_id} \uparrow)$. Free chargers are assigned to queue heads, initiating charging for $[t, t+1)$.

### 2.3 Payoff & Driver Heuristic Formulations
Driver utility balances delivered energy, waiting delay, idle parking utility, and policy penalties:
$$\text{Utility} = v \cdot \text{delivered\_kWh} - w \cdot \text{waiting\_slots} + (h - F) \cdot \text{idle\_slots}$$
Waiting time is measured as $(\text{start\_slot} - \text{arrival\_slot})$ for served drivers, and $(\text{departure\_slot} - \text{arrival\_slot})$ for unserved drivers. Incomplete charges yield $h=0, \text{idle}=0$.

| Driver Type | Value per kWh ($v$) | Wait Cost per Slot ($w$) | Idle Benefit per Slot ($h$) |
| :--- | :---: | :---: | :---: |
| **Urgent** | 3.0 | 3.0 | 1.0 |
| **Flexible** | 2.0 | 1.0 | 2.0 |

Drivers adopt one of four programmed behavioral heuristics:
- **`release`**: Always releases immediately ($O = 0$).
- **`hold`**: Selects maximum legal hold $\min(2, \text{dep} - t)$.
- **`reciprocal`**: Releases on visit 1. On subsequent visits, releases if last visit was fully served with $\text{wait} \le 2$; otherwise holds 1 slot if legal.
- **`fee_aware`**: Selects $O \in \{0, 1, 2\}$ maximizing $(h - F) \cdot O$, resolving payoff ties by `Release`.

### 2.4 Baseline Verification Gate: The Mini-Case
The simulation engine was validated against the reference benchmark (1 charger, 6 slots, P0 fee 0, Drivers A, B, C):
- **Scenario `all_release`**: Driver A starts 0 (wait 0, util 12), B starts 2 (wait 2, util 3), C starts 3 (wait 2, util 10). **Total Wait = 4 slots, Delivered = 15 kWh, Total Utility = 25.0** (100% exact match).
- **Scenario `A_holds_one_slot`**: Driver A holds 1 slot, starting at 0, releasing at 3 (wait 0, util 14). B starts at 3 (wait 3, util 0). C starts at 4 (wait 3, util 9). **Total Wait = 6 slots, Delivered = 15 kWh, Total Utility = 23.0** (100% exact match).

This confirms the physical realism of negative congestion externalities: Driver A gains $+2.0$ points of private idle benefit, but inflicts $-3.0$ on Driver B and $-1.0$ on Driver C, producing a net social loss of $-2.0$ points.

---

## 3. Analytical Game-Theoretic Foundations

### 3.1 Normal & Extensive Form Games (Section 3.A)
Consider two symmetric drivers facing a shared cycle game with actions $C$ (Release on time) and $H$ (Hold 1 slot):

$$
\begin{array}{c|c|c}
 & P_2: C & P_2: H \\
\hline
P_1: C & (4, 4) & (0, 6) \\
\hline
P_1: H & (6, 0) & (1, 1) \\
\end{array}
$$

- **Best Responses**: If $P_2$ plays $C$, $P_1$ compares $C(4)$ vs $H(6) \implies H$. If $P_2$ plays $H$, $P_1$ compares $C(0)$ vs $H(1) \implies H$. Strategy $H$ strictly dominates $C$ for both players.
- **Pure Nash Equilibrium**: Unique equilibrium at $\mathbf{(H, H)}$ yielding payoffs $(1, 1)$.
- **Prisoner's Dilemma Contrast**: The socially optimal joint outcome is $(C, C)$ with total welfare $8$. However, defection ($H$) is individually rational, trapping both drivers in the Pareto-inferior outcome $(1, 1)$ with welfare $2$.
- **Extensive Form Backward Induction**: If $P_1$ moves first and $P_2$ observes:
  - Subgame after $C$: $P_2$ chooses $H$ ($6 > 4$).
  - Subgame after $H$: $P_2$ chooses $H$ ($1 > 0$).
  - At the root: $P_1$ anticipates $P_2$'s reaction: choosing $C$ yields $0$, while choosing $H$ yields $1$. Thus, $P_1$ plays $H$.
  - **Subgame Perfect Equilibrium (SPE)**: Path is $(H, H)$ with terminal payoffs **$(1, 1)$**.
- **Imperfect Information with Perfect Recall**: If $P_1$'s action is concealed, $P_2$'s two decision nodes merge into a single information set $I_{P_2} = \{h_C, h_H\}$. Information is imperfect because $P_2$ cannot identify the active node, but recall is perfect because neither player forgets their own historical choices.

### 3.2 Information Sets & Memory Trees (Section 3.B)
Using `memory_tree.csv`, we analyze a sequential booking game: $P_1 \to P_2 \to P_1$, where all menus are $\{L, R\}$:
1. **Full Information**: All decision nodes are distinct singletons. Backward induction at Stage 3 yields optimal responses: $(L, L) \to R(8)$, $(L, R) \to L(6)$, $(R, L) \to L(6)$, $(R, R) \to L(3)$. At Stage 2, $P_2$ anticipates these, choosing $L$ after $P_1=L$ ($4 > 1$) and $L$ after $P_1=R$ ($5 > 4$). At the root, $P_1$ compares $L \to 8$ against $R \to 6$. The SPE path is $\mathbf{L \to L \to R}$, yielding terminal payoffs **$(8, 4)$**.
2. **Forget Own First Action**: $P_1$'s later nodes are partitioned by $P_2$'s observed move: $I_1 = \{(L, L), (R, L)\}$ and $I_2 = \{(L, R), (R, R)\}$. $P_1$ knows it is making the final move and observes $P_2$'s action, but cannot condition on its own initial choice.
3. **Forget the Stage (Absent-Minded Driver)**: All five of $P_1$'s nodes (the root and four terminal leaves) are collapsed into a single information set. $P_1$ sees no clock, round counter, or opponent move, and cannot discern visit 1 from visit 2.

### 3.3 Mixed vs. Behavioral Strategies (Section 3.C)
Fixing $P_2$ to play $L$, $P_1$'s terminal payoffs are $LL=1, LR=8, RL=6, RR=2$:
- **Mixed Strategy (Global Pure Plan Lottery)**: A 50–50 lottery between pure strategy "Always $L$" ($LL$) and "Always $R$" ($RR$):
  $$\mathbb{E}[U_{\text{mixed}}] = 0.5(1) + 0.5(2) = \mathbf{1.50}$$
  The mixed lottery cannot reach off-diagonal combinations $LR$ or $RL$.
- **Behavioral Strategy (Independent Local Randomization)**: $P_1$ draws $50/50$ independently at each encounter:
  $$P(LL) = P(LR) = P(RL) = P(RR) = 0.25$$
  $$\mathbb{E}[U_{\text{behavioral}}] = 0.25(1) + 0.25(8) + 0.25(6) + 0.25(2) = \frac{17}{4} = \mathbf{4.25}$$
- **Kuhn's Equivalence Failure**: Under perfect recall, Kuhn's Theorem guarantees that mixed and behavioral strategies achieve identical outcome distributions. However, with a forgotten stage (imperfect recall), behavioral strategies reach lucrative asymmetric states ($LR = 8$) that global pure plans cannot coordinate on, generating $4.25$ vs $1.50$.

---

## 4. Repetition, Private Needs, and Evolutionary Dynamics

### 4.1 Repeated Games (Section 4.A)
- **Finite Horizon ($T = 3$ Known Rounds)**: In round 3, the absence of future retaliation makes defecting ($H$) strictly dominant. In round 2, backward induction unravelling ensures $(H, H)$ is played, propagating back to round 1. Cooperation collapses in all three rounds, yielding $1 + 1 + 1 = \mathbf{3.0}$ points.
- **Infinite Horizon (Grim Trigger)**: Players cooperate ($C$) until defection occurs, triggering eternal punishment ($H$ forever).
  - Cooperate stream: $U_{\text{coop}} = \sum_{t=0}^{\infty} 4\delta^t = \frac{4}{1 - \delta}$.
  - Deviate stream: $U_{\text{dev}} = 6 + \sum_{t=1}^{\infty} 1\delta^t = 6 + \frac{\delta}{1 - \delta}$.
  - Sustainability condition:
    $$\frac{4}{1 - \delta} \ge 6 + \frac{\delta}{1 - \delta} \implies 4 \ge 6 - 5\delta \implies \mathbf{\delta \ge 0.40}$$
  - **Empirical Threshold Check**:
    - At $\delta = 0.20 < 0.40$: $U_{\text{coop}} = 5.00 < U_{\text{dev}} = 6.25 \implies$ Defection is optimal.
    - At $\delta = 0.50 > 0.40$: $U_{\text{coop}} = 8.00 > U_{\text{dev}} = 7.00 \implies$ Cooperation is sustainable.

### 4.2 Bayesian Game with Private Urgency (Section 4.B)
Drivers possess private types: Urgent with prior $\pi = 0.30$, Flexible with prior $1 - \pi = 0.70$. Policy fee is $F = 1.5$. Payoffs adjust the Section 3 table by subtracting $1.5$ from own $H$, and adding $+1.0$ for Flexible drivers.

We test the proposed strategy profile $\sigma^* = (C \text{ if Urgent}, H \text{ if Flexible})$:
- An opponent plays $C$ with probability $0.30$, and $H$ with probability $0.70$.
- **Urgent Driver Payoffs**:
  $$\mathbb{E}[U(C)] = 0.30(4.0) + 0.70(0.0) = \mathbf{1.20}$$
  $$\mathbb{E}[U(H)] = 0.30(6 - 1.5) + 0.70(1 - 1.5) = 0.30(4.5) + 0.70(-0.5) = 1.35 - 0.35 = \mathbf{1.00}$$
  Since $1.20 > 1.00$, Urgent strictly prefers **$C$**.
- **Flexible Driver Payoffs**:
  $$\mathbb{E}[U(C)] = 0.30(4.0) + 0.70(0.0) = \mathbf{1.20}$$
  $$\mathbb{E}[U(H)] = 0.30(6 - 1.5 + 1) + 0.70(1 - 1.5 + 1) = 0.30(5.5) + 0.70(0.5) = 1.65 + 0.35 = \mathbf{2.00}$$
  Since $2.00 > 1.20$, Flexible strictly prefers **$H$**.
- **Conclusion**: Both types strictly optimize against the population distribution. Thus, $\mathbf{\sigma^*}$ **is a Bayesian Nash Equilibrium (BNE)**.

### 4.3 Evolutionary Replicator Dynamics (Section 5.A)
In a population where share $x$ plays $C$ and $1-x$ plays $H$, fitness functions are $f_C = 4x$ and $f_H = (6-F)x + (1-F)(1-x)$. Discrete generation updates follow:
$$x_{t+1} = x_t + 0.05 \cdot x_t(1 - x_t)(f_C - f_H), \quad x_0 = 0.5$$

- **Hand Check ($F = 0$, Step 1)**:
  - $f_C = 4(0.5) = 2.0$, $f_H = 6(0.5) + 1(0.5) = 3.5 \implies f_C - f_H = -1.5$.
  - $x_1 = 0.5 + 0.05(0.25)(-1.5) = 0.5 - 0.01875 = \mathbf{0.48125}$ (100% exact reproduction of brief specification).

```
![Figure 1: Evolutionary Replicator Dynamics](figures/fig1_evolutionary_dynamics.png)
```

As demonstrated in Figure 1:
- Under **$F = 0$**, defection is fitter across all mixtures. Cooperation decays monotonically from $0.50 \to 0.481 \to 0.328 \to 0.124$ by generation 30, collapsing toward the defection sink $x = 0$.
- Under **$F = 2$**, the idle penalty reverses the fitness gradient ($f_C - f_H = +0.50$ at $x_0$). Cooperation expands steadily from $0.50 \to 0.506 \to 0.558 \to 0.653$, demonstrating that policy fees can stabilize cooperative social norms.

---

## 5. Empirical Simulation Results & Analysis

### 5.1 Experimental Setup
The empirical evaluation comprises 40 simulation runs (72,000 charging sessions):
- **30 Main Runs**: 2 Policies ($P0, P1$) $\times$ 3 Demand Scenarios ($\text{Low, Medium, High}$) $\times$ 5 Seeds ($0, 1, 2, 3, 4$), 60 simulated days each.
- **10 Limit-Check Runs**: Medium demand, all drivers locked into fixed inelastic `hold`, 2 Policies $\times$ 5 Seeds.

```
![Figure 2: Empirical Policy Comparison Metrics](figures/fig2_policy_comparison_metrics.png)
```

### 5.2 Aggregate Policy Performance
Table 1 and Figure 2 summarize the pairwise performance deltas ($\text{P1} - \text{P0}$) across identical seeds:

**Table 1: Main Simulation Results (Pairwise Means and Ranges across 5 Seeds)**
| Demand Scenario | $\Delta$ Wait Slots [Min, Max] | $\Delta$ Full Service Rate | $\Delta$ Total Idle Slots | $\Delta$ Average Utility | Total Delivered Energy |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Low** (12 req/day) | **$-0.14$** $[-0.16, -0.12]$ | **$+1.81\%$** | **$-275.8$** | **$-0.99$** | $26,052 \text{ kWh}$ ($+1.8\%$) |
| **Medium** (24 req/day) | **$-0.24$** $[-0.25, -0.22]$ | **$+3.54\%$** | **$-263.6$** | **$+0.30$** | $50,148 \text{ kWh}$ ($+2.3\%$) |
| **High** (36 req/day) | **$-0.16$** $[-0.17, -0.13]$ | **$+2.44\%$** | **$-222.4$** | **$+0.34$** | $62,910 \text{ kWh}$ ($+1.4\%$) |

#### Core Empirical Observations:
1. **Congestion Mitigation**: The idle penalty successfully discourages post-charge holding, cutting 220–276 idle slots per run. This directly reduces queuing delays across all demand regimes (average wait drops by up to $-0.24$ slots, or $-14.4\%$).
2. **Throughput Expansion**: Higher charger turnover unlocks capacity, enabling an additional $+1.8\%$ to $+3.5\%$ of arriving drivers to complete their energy requests before departure.

```
![Figure 3: Subgroup Welfare Impact](figures/fig3_subgroup_welfare.png)
```

### 5.3 Heterogeneous Welfare: Who Gains and Who Loses?
Figure 3 decomposes driver welfare across urgency classes:
- **Urgent Drivers Gain Heavily Under Congestion**: In Medium and High demand, Urgent drivers experience welfare gains of **$+0.94$** and **$+0.75$ points**. Because their waiting penalty is severe ($w = 3$), queue reductions dominate minor parking losses.
- **Flexible Drivers Suffer at Low Demand**: At Low Demand, Flexible driver utility drops by **$-1.13$ points** (pulling the station-wide average down by $-0.99$). At low station utilization, chargers frequently sit idle regardless of whether a car remains plugged in. Penalizing Flexible drivers for idling when nobody is waiting eliminates valuable parking utility ($h = 2$) and levies penalties without generating queueing benefits.

**When the Fee Fails**: Idle penalties fail to improve social welfare when stations are unconstrained (low demand), where fees act as pure deadweight taxes.

```
![Figure 4: Inelastic Driver Behavior (Limit Check)](figures/fig4_limit_check_inelastic.png)
```

### 5.4 The Limit Check: Inelastic Driver Behavior
In the 10 limit-check runs, all drivers followed a rigid `hold` rule (Figure 4):
- $\Delta \text{Wait Slots} = \mathbf{0.00}$ (queues progressed identically).
- $\Delta \text{Idle Slots} = \mathbf{0.00}$ (charging duration and holds were unchanged).
- $\Delta \text{Delivered Energy} = \mathbf{0.00 \text{ kWh}}$.
- $\Delta \text{Utility Before Fee} = \mathbf{0.00 \text{ points}}$.
- $\Delta \text{Final Utility} = \mathbf{-1.45 \text{ points}}$ (due entirely to collected penalties).

**Fundamental Economic Insight**: Pricing mechanisms only improve system efficiency if agents possess the behavioral agency and elasticity to modify their actions. When drivers face rigid departure schedules or automated charging profiles, idle fees fail to clear chargers and simply function as an punitive tax.

---

## 6. Critical Discussion & Study Limitations

While our multi-agent model provides rigorous game-theoretic insights, several practical limitations must be acknowledged:
1. **Synthetic Assumptions vs. Real-World Charging Traces**: The utility weights ($v, w, h$) and demand arrivals are synthetic teaching parameters. Real-world EV charging logs (such as Caltech's ACN-Data [3]) show continuous power tapering (current drops as State of Charge approaches 100%), whereas our model assumes constant 3 kWh/slot delivery.
2. **Unobservability of Private Preferences**: Station operators cannot observe whether an arriving driver is Urgent or Flexible. A uniform fee cannot distinguish between a driver idling for convenience versus a driver facing an unavoidable delay.
3. **Queue Discipline Constraints**: Our simulator evaluated FCFS (P0 vs P1). Advanced mechanisms—such as dynamic congestion pricing, reservation auctions, or priority credits—could further mitigate deadweight loss during off-peak hours.

---

## 7. Conclusion
This study provides clear answers to the semester project's central research questions:
1. **Does an idle penalty reduce waiting?** Yes. Introducing an idle penalty of 2 points under Policy P1 reduces queuing delays by up to 14.4% and increases service completion by up to 3.54%, successfully curtailing post-charge charger occupation.
2. **How does it affect drivers with different needs?** The policy creates distinct distributional winners and losers. Urgent drivers gain substantial welfare under congested conditions. Flexible drivers, however, are penalized during off-peak periods when their lingering imposes zero queueing externality.
3. **Policy Recommendation**: Operators should implement **state-dependent idle fees** that activate only when queue congestion exceeds a critical threshold, rather than imposing blanket penalties across all demand regimes.

---

## References
- [1] Electrify America, "What are idle fees and how do they work?", Charging FAQ, 2024.
- [2] Shoham, Y., & Leyton-Brown, K., *Multiagent Systems: Algorithmic, Game-Theoretic, and Logical Foundations*, Cambridge University Press, 2008.
- [3] Lee, Z. J., Li, T. X., & Low, S. H., "ACN-Data: Analysis and Applications of an Open EV Charging Dataset", *ACM e-Energy*, 2019.
- [4] "Evolutionary Game Analysis of Electric Vehicle Distribution Entities with Shared Charging Facilities", *Mathematics*, 12(21), 3413, 2024.
