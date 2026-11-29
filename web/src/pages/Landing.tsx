import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { CHECKPOINT_LIST } from "../landing/Checkpoints";
import { drawScene, makeSprite, type Scene } from "../landing/drawRoad";
import { buildKeys, buildLayout, distanceFrom, frameAt, samplePath, type Reading, type Sample } from "../landing/road";
import { useSmoothScroll } from "../landing/useSmoothScroll";
import "../landing/landing.css";

const TEAM = ["Syed Ali Haider Naqvi", "Abdulhaseeb", "Asad Akbar", "Syed Muhammad Alyun"];

/**
 * The hero and the five checkpoints. A sticky canvas behind the content draws one car on one road.
 * Each card pins in place to be read; the car drives only while the cards change over.
 */
function Journey() {
  const wrap = useRef<HTMLDivElement>(null);
  const word = useRef<SVGSVGElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [carImage, setCarImage] = useState<HTMLImageElement | null>(null);
  const world = useRef<{
    scene: Scene;
    samples: Sample[];
    keys: ReturnType<typeof buildKeys>;
    readings: Reading[];
    cards: HTMLElement[];
    top: number;
    ratio: number;
  } | null>(null);
  const [reached, setReached] = useState(0);
  const reduce = useReducedMotion();
  const intro = useMotionValue(reduce ? 0 : 1);

  const paint = useCallback(() => {
    const state = world.current;
    const context = canvas.current?.getContext("2d");
    if (!state || !context) return;
    const { scene, samples, keys, readings, cards, top, ratio } = state;
    const { layout } = scene;
    const scroll = window.scrollY - top;
    const frame = frameAt(layout, samples, keys, scroll);

    let focus = 0;
    readings.forEach((reading, i) => {
      const away = distanceFrom(reading, scroll);
      focus = Math.max(focus, 1 - Math.min(1, away / (layout.viewport * 0.4)));
      // Only the card being read is at full strength, so two cards never compete.
      cards[i].style.opacity = reduce ? "1" : String(Math.max(0, Math.min(1, 1.25 - away / (layout.viewport * 0.46))));
    });
    drawScene(context, scene, frame, ratio, focus, intro.get());
    setReached(layout.stops.filter((y) => frame.worldY >= y - 80).length);
  }, [intro, reduce]);

  useEffect(() => {
    const image = new Image();
    image.src = "/cars/ev-blue.png";
    image.decode().then(() => setCarImage(image));
  }, []);

  useLayoutEffect(() => {
    if (!carImage) return;
    const node = wrap.current!;
    const measure = () => {
      const width = node.clientWidth;
      const viewport = window.innerHeight;
      const journey = node.getBoundingClientRect();
      const box = word.current!.getBoundingClientRect();
      const layout = buildLayout(width, viewport, box.top - journey.top, box.height);

      // Shrink a card slightly rather than let it overflow a short screen.
      const cards = [...node.querySelectorAll<HTMLElement>(".stop-card")];
      cards.forEach((card) => {
        card.style.zoom = "";
        const room = viewport * (layout.compact ? 0.74 : 0.94);
        card.style.zoom = String(Math.max(0.76, Math.min(1, room / card.offsetHeight)));
      });

      const readings = [...node.querySelectorAll<HTMLElement>(".stop")].map((stop) => {
        const from = stop.getBoundingClientRect().top - node.getBoundingClientRect().top;
        return { from, to: from + Math.max(0, stop.offsetHeight - viewport) };
      });

      const ratio = Math.min(1.5, window.devicePixelRatio || 1);
      const screen = canvas.current!;
      screen.width = Math.round(width * ratio);
      screen.height = Math.round(viewport * ratio);
      screen.style.height = `${viewport}px`;

      const samples = samplePath(layout.path);
      world.current = {
        scene: {
          layout,
          road: new Path2D(layout.path),
          length: samples[samples.length - 1].length,
          car: carImage,
          sprite: makeSprite(carImage, layout.carWidth, ratio),
        },
        samples,
        keys: buildKeys(layout, readings, node.offsetHeight - viewport),
        readings,
        cards,
        top: node.getBoundingClientRect().top + window.scrollY,
        ratio,
      };
      paint();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [carImage, paint]);

  // Road, car and cards update in the same frame the page moves.
  useSmoothScroll(!reduce, paint);
  useMotionValueEvent(intro, "change", paint);

  useEffect(() => {
    if (reduce) {
      intro.set(0);
      return;
    }
    if (!carImage) return;
    const controls = animate(intro, 0, { delay: 0.2, duration: 1.1, ease: [0.2, 0.75, 0.15, 1] });
    return () => controls.stop();
  }, [intro, reduce, carImage]);

  return (
    <div className="journey" ref={wrap}>
      {/* The track is exactly as tall as the journey, so the pinned road can never spill past it. */}
      <div className="stage-track" aria-hidden="true">
        <canvas ref={canvas} className="stage" />
      </div>

      <section className="masthead" aria-labelledby="masthead-title">
        <h1 id="masthead-title" className="sr-only">
          Current: fair access to shared EV chargers
        </h1>
        <motion.svg
          ref={word}
          className="wordmark"
          viewBox="0 0 1000 176"
          aria-hidden="true"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.9 }}
        >
          <text x="0" y="166" textLength="1000" lengthAdjust="spacingAndGlyphs">
            CURRENT
          </text>
        </motion.svg>
        <div className="corner corner-left">
          <strong>40</strong>
          <p>Drivers share six chargers. Every full battery forces a choice: leave, or stay.</p>
        </div>
        <div className="corner corner-right">
          <b>Riverside Charging Hub</b>
          <span>Scroll to drive the study</span>
        </div>
      </section>

      <ol className="stops" id="project">
        {CHECKPOINT_LIST.map((checkpoint, i) => (
          <li key={checkpoint.title} className={`stop ${i % 2 ? "stop-right" : "stop-left"}`}>
            <div className="stop-pin">
              <article className={i < reached ? "stop-card is-reached" : "stop-card"}>
                <h2>{checkpoint.title}</h2>
                <p className="stop-text">{checkpoint.text}</p>
                {checkpoint.visual}
                {checkpoint.link && <p className="stop-link">{checkpoint.link}</p>}
              </article>
            </div>
          </li>
        ))}
      </ol>

      {/* room for the car to drive on and park */}
      <div className="park-run" />
    </div>
  );
}

export function Landing() {
  const { hash } = useLocation();

  // Links such as /#team arrive before the road has been measured, so scroll once it has.
  useEffect(() => {
    if (!hash) return;
    const timer = setTimeout(() => document.querySelector(hash)?.scrollIntoView(), 250);
    return () => clearTimeout(timer);
  }, [hash]);

  return (
    <div className="landing">
      <Journey />

      <section id="team" className="team" aria-labelledby="team-title">
        <h2 id="team-title">The people behind it</h2>
        <ul>
          {TEAM.map((name, i) => (
            <motion.li
              key={name}
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.09, duration: 0.6 }}
            >
              {name}
            </motion.li>
          ))}
        </ul>
      </section>

    </div>
  );
}
