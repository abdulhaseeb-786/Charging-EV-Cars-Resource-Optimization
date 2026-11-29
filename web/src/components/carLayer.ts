import { along, CAR_H, CAR_W, restingPose, route, sample, type PathPoint, type Pose } from "../sim/geometry";
import type { Place, PlacedVisit } from "../sim/types";

const SKINS = ["silver", "white", "blue"];
const MOVE_MS = 1700;

interface Car {
  node: HTMLButtonElement;
  tag: HTMLDivElement;
  place: Place;
  motion: { path: PathPoint[]; start: number; duration: number } | null;
}

const samePlace = (a: Place, b: Place) =>
  a.kind === b.kind && ("i" in a ? a.i : -1) === ("i" in b ? b.i : -1);

/**
 * Owns the moving cars. It writes transforms straight to the DOM so that
 * a frame of animation never re-renders React.
 */
export class CarLayer {
  private cars = new Map<string, Car>();
  private frame = 0;

  constructor(
    private root: HTMLElement,
    private onSelect: (driver: string) => void,
  ) {}

  /** Move every car to its place in `places`; drive there if `animate`, else jump. */
  show(places: Map<string, Place>, visits: PlacedVisit[], animate: boolean, speed: number) {
    const now = performance.now();
    let leaving = 0;
    let entering = 0;
    // The leaver nearest the exit pulls out first, so cars queue in the exit lane.
    const order = (v: PlacedVisit) => {
      const place = this.cars.get(v.driver_id)?.place;
      return place && "i" in place ? place.i : -1;
    };
    for (const visit of [...visits].sort((a, b) => order(b) - order(a))) {
      const id = visit.driver_id;
      const target = places.get(id);
      let car = this.cars.get(id);
      if (!target && !car) continue;

      if (!animate) {
        if (!target) {
          this.remove(id);
          continue;
        }
        car ??= this.create(visit);
        car.place = target;
        car.motion = null;
        this.draw(car, restingPose(target));
        continue;
      }

      if (!car) {
        car = this.create(visit);
        this.draw(car, restingPose({ kind: "gate" }));
      }
      const destination: Place = target ?? { kind: "gone" };
      if (samePlace(car.place, destination)) continue;
      const path = sample(route(car.place, destination));
      // Departures start first so a stall is clear before the next car pulls in.
      const delay =
        (destination.kind === "gone" ? Math.min(leaving++ * 620, 1500) : 800 + Math.min(entering++ * 180, 720)) /
        speed;
      car.place = destination;
      if (path.length > 1) car.motion = { path, start: now + delay, duration: MOVE_MS / speed };
    }
    this.run();
  }

  select(driver: string | null) {
    this.cars.forEach((car, id) => car.node.classList.toggle("is-selected", id === driver));
  }

  clear() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    [...this.cars.keys()].forEach((id) => this.remove(id));
  }

  private create(visit: PlacedVisit): Car {
    const id = visit.driver_id;
    const node = document.createElement("button");
    node.type = "button";
    node.className = "car";
    const skin = SKINS[Number(id.slice(1)) % SKINS.length];
    node.style.setProperty("--skin", `url(/cars/ev-${skin}.png)`);
    node.setAttribute("aria-label", `${id}, ${visit.driver_type} driver`);
    node.addEventListener("click", () => this.onSelect(id));
    const tag = document.createElement("div");
    tag.className = `car-tag ${visit.driver_type}`;
    tag.textContent = id;
    this.root.append(node, tag);
    const car: Car = { node, tag, place: { kind: "gate" }, motion: null };
    this.cars.set(id, car);
    return car;
  }

  private remove(id: string) {
    const car = this.cars.get(id);
    car?.node.remove();
    car?.tag.remove();
    this.cars.delete(id);
  }

  private draw(car: Car, pose: Pose) {
    car.node.style.transform = `translate(${pose.x - CAR_W / 2}px, ${pose.y - CAR_H / 2}px) rotate(${pose.r}deg)`;
    // Parked in a stall, the stall itself shows the driver id.
    const parked = !car.motion;
    const below = parked && car.place.kind === "spot";
    car.tag.style.transform = `translate(${pose.x}px, ${pose.y + (below ? 66 : -9)}px) translateX(-50%)`;
    car.tag.hidden = parked && car.place.kind === "stall";
  }

  private run() {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    let moving = false;
    for (const [id, car] of this.cars) {
      if (!car.motion) continue;
      const { path, start, duration } = car.motion;
      const f = Math.max(0, Math.min(1, (now - start) / duration));
      if (f < 1) {
        moving = true;
        const eased = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
        this.draw(car, along(path, eased));
        continue;
      }
      car.motion = null;
      if (car.place.kind === "gone") this.remove(id);
      else this.draw(car, restingPose(car.place));
    }
    this.frame = moving ? requestAnimationFrame(this.tick) : 0;
  };
}
