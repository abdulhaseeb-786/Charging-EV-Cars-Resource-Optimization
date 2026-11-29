import { Link } from "react-router-dom";

const LINKS = (
  <>
    <Link to="/">Overview</Link>
    <Link to="/games">Games &amp; scenarios</Link>
    <Link to="/simulation">Simulation</Link>
    <Link to="/scenarios">Scenarios</Link>
    <Link to="/sessions">Sessions</Link>
  </>
);

/** The big closing footer belongs to the Overview; working pages get a single quiet line. */
export function SiteFooter({ slim = false }: { slim?: boolean }) {
  if (slim) {
    return (
      <footer className="slim-foot">
        <p>Current. A game theory semester project on simulated data.</p>
        <nav aria-label="Footer">{LINKS}</nav>
      </footer>
    );
  }
  return (
    <footer className="site-foot">
      <div className="foot-top">
        <p>Fair access to shared EV chargers. A multi-agent game theory study.</p>
        <nav aria-label="Footer">{LINKS}</nav>
      </div>
      <svg className="wordmark foot-word" viewBox="0 0 1000 176" aria-hidden="true">
        <text x="0" y="166" textLength="1000" lengthAdjust="spacingAndGlyphs">
          CURRENT
        </text>
      </svg>
      <p className="foot-fine">Game theory semester project. Results come from simulated data.</p>
    </footer>
  );
}
