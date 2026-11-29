import { MotionConfig, motion } from "motion/react";
import { useEffect } from "react";
import { Link, NavLink, Route, Routes, useLocation } from "react-router-dom";
import { SiteFooter } from "./components/SiteFooter";
import { Games } from "./pages/Games";
import { Landing } from "./pages/Landing";
import { Scenarios } from "./pages/Scenarios";
import { Sessions } from "./pages/Sessions";
import { Simulation } from "./pages/Simulation";

const LINKS = [
  { to: "/", label: "Overview" },
  { to: "/games", label: "Games & scenarios" },
  { to: "/simulation", label: "Simulation" },
  { to: "/scenarios", label: "Scenarios" },
  { to: "/sessions", label: "Sessions" },
];

export function App() {
  const { pathname } = useLocation();
  const overview = pathname === "/";
  // The simulation is a single screen: it fits the window and never scrolls the page.
  const fitScreen = pathname === "/simulation";

  useEffect(() => {
    // A new page must start at the top at once.
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [pathname]);

  return (
    <MotionConfig reducedMotion="user">
      <div className={fitScreen ? "app is-fit" : "app"}>
      <header className={overview ? "masthead-nav is-over" : "masthead-nav"}>
        <Link to="/" className="brand">
          Current
        </Link>
        <nav className="masthead-links" aria-label="Main">
          {overview ? (
            <>
              <a href="#project">Project</a>
              <Link to="/games">Games</Link>
              <Link to="/scenarios">Results</Link>
              <a href="#team">Team</a>
            </>
          ) : (
            LINKS.map((link) => (
              <NavLink key={link.to} to={link.to} end>
                {({ isActive }) => (
                  <>
                    {link.label}
                    {isActive && <motion.span layoutId="link-mark" className="link-mark" />}
                  </>
                )}
              </NavLink>
            ))
          )}
        </nav>
        {!fitScreen && (
          <Link className="masthead-cta" to="/simulation?autoplay=1">
            Run simulation
          </Link>
        )}
      </header>
      <motion.main key={pathname} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/games" element={<Games />} />
          <Route path="/simulation" element={<Simulation />} />
          <Route path="/scenarios" element={<Scenarios />} />
          <Route path="/sessions" element={<Sessions />} />
          <Route
            path="*"
            element={
              <div className="page">
                <header className="page-head">
                  <h1>Not found</h1>
                </header>
                <Link to="/">Go to the overview</Link>
              </div>
            }
          />
        </Routes>
      </motion.main>
      {!fitScreen && <SiteFooter slim={!overview} />}
      </div>
    </MotionConfig>
  );
}
