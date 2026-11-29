import Lenis from "lenis";
import "lenis/dist/lenis.css";
import { useEffect, useRef } from "react";

/**
 * Turns the 100px steps of a mouse wheel into a continuous glide, and calls
 * `onScroll` in the same frame the page moves. Touch, keyboard and scrollbar
 * scrolling stay native. With `enabled` false (reduced motion) all of it is native.
 */
export function useSmoothScroll(enabled: boolean, onScroll: () => void) {
  const latest = useRef(onScroll);
  latest.current = onScroll;

  useEffect(() => {
    // Lenis and the native event both report the same move; draw it once.
    let drawnAt = -1;
    const notify = () => {
      if (window.scrollY === drawnAt) return;
      drawnAt = window.scrollY;
      latest.current();
    };
    window.addEventListener("scroll", notify, { passive: true });
    const lenis = enabled ? new Lenis({ autoRaf: true, lerp: 0.22, wheelMultiplier: 1, anchors: true }) : null;
    lenis?.on("scroll", notify);
    return () => {
      window.removeEventListener("scroll", notify);
      lenis?.destroy();
    };
  }, [enabled]);
}
