import { useSearchParams } from "react-router-dom";
import { Extensive, MemoryTrees, NormalForm } from "../games/TreeGames";
import { Bayesian, Evolution, Mixed, Repeated } from "../games/ValueGames";
import "../games/games.css";

const GAMES = [
  { id: "normal", name: "Normal form", question: "How is the Nash equilibrium found?", result: "(H, H) pays (1, 1)", view: NormalForm },
  { id: "extensive", name: "Extensive form", question: "What changes when one driver moves first?", result: "Backward induction: {H, HH}", view: Extensive },
  { id: "memory", name: "Memory trees", question: "What if a player forgets?", result: "Full information: L, L, R", view: MemoryTrees },
  { id: "mixed", name: "Mixed vs behavioral", question: "Toss the coin once, or every time?", result: "1.5 against 4.25", view: Mixed },
  { id: "repeated", name: "Repeated game", question: "Can the future make drivers cooperate?", result: "Yes if δ ≥ 0.4", view: Repeated },
  { id: "bayesian", name: "Bayesian game", question: "How do you choose without knowing their type?", result: "Urgent releases, flexible holds", view: Bayesian },
  { id: "evolution", name: "Evolutionary game", question: "Which habit spreads through the population?", result: "A fee of 2 favors releasing", view: Evolution },
] as const;

export function Games() {
  const [params, setParams] = useSearchParams();
  const index = Math.max(0, GAMES.findIndex((g) => g.id === params.get("game")));
  const game = GAMES[index];
  const View = game.view;
  const open = (i: number) => setParams({ game: GAMES[i].id }, { replace: true });

  return (
    <div className="page games">
      <header className="page-head games-head">
        <h1>Games</h1>
        <p>Games and scenarios from our worked notes. Step through each one to see how every decision is made.</p>
      </header>

      <nav className="game-picker" aria-label="Games">
        {GAMES.map((g, i) => (
          <button key={g.id} type="button" aria-current={i === index} onClick={() => open(i)}>
            <b>{g.name}</b>
            <small>{g.result}</small>
          </button>
        ))}
      </nav>

      <section aria-labelledby="game-title" className="game">
        <div className="game-head">
          <h2 id="game-title">{game.question}</h2>
          <p className="game-key">
            <span>C releases the stall, H holds it.</span> <span className="u1">First number: P1.</span>{" "}
            <span className="u2">Second number: P2.</span>
          </p>
        </div>
        <View key={game.id} />
      </section>

      <div className="game-nav">
        <button type="button" className="btn btn-small btn-line" disabled={index === 0} onClick={() => open(index - 1)}>
          Previous game
        </button>
        <button
          type="button"
          className="btn btn-small btn-line"
          disabled={index === GAMES.length - 1}
          onClick={() => open(index + 1)}
        >
          Next game
        </button>
      </div>
    </div>
  );
}
