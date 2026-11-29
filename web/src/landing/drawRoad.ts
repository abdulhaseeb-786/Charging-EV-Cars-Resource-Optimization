import { CAR_RATIO, type Frame, type Layout } from "./road";

/*
 * Draws the visible slice of the road and the car on one screen-sized canvas.
 * Road and car are painted in the same frame, so they can never drift apart,
 * and the cost does not grow with the length of the road.
 */

export interface Scene {
  layout: Layout;
  road: Path2D;
  length: number;
  car: HTMLImageElement;
  /** Pre-scaled copy of the car at road size, which stays crisp when small. */
  sprite: HTMLCanvasElement;
}

export function makeSprite(car: HTMLImageElement, width: number, ratio: number) {
  const sprite = document.createElement("canvas");
  sprite.width = Math.round(width * ratio * 1.5);
  sprite.height = Math.round(sprite.width * CAR_RATIO);
  const context = sprite.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(car, 0, 0, sprite.width, sprite.height);
  return sprite;
}

function stroke(ctx: CanvasRenderingContext2D, path: Path2D, color: string, width: number, dash: number[] = []) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke(path);
}

/**
 * `focus` runs from 0 (driving) to 1 (reading a card). The scene fades back as it rises.
 * `intro` runs from 1 to 0 while the car makes its entrance.
 */
export function drawScene(
  ctx: CanvasRenderingContext2D,
  scene: Scene,
  frame: Frame,
  ratio: number,
  focus: number,
  intro: number,
) {
  const { layout, road, length } = scene;
  const rw = layout.roadWidth;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, layout.width, layout.viewport);

  ctx.save();
  ctx.globalAlpha = 1 - focus * 0.48;
  ctx.translate(0, -frame.camera);
  ctx.lineCap = "round";

  ctx.save();
  ctx.translate(0, 14);
  stroke(ctx, road, "rgba(40,32,18,0.10)", rw + 20);
  ctx.restore();
  stroke(ctx, road, "#fbf9f3", rw + 9);
  stroke(ctx, road, "#26282e", rw);

  // parking bay at the end of the road
  const bayW = rw * 1.44;
  const bayH = layout.carWidth * 2.75;
  ctx.beginPath();
  ctx.roundRect(layout.end.x - bayW / 2, layout.end.y - layout.carWidth * 1.35, bayW, bayH, 20);
  ctx.fillStyle = "#26282e";
  ctx.fill();
  ctx.setLineDash([]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#fbf9f3";
  ctx.stroke();

  stroke(ctx, road, "rgba(255,255,255,0.45)", 3, [18, 22]);
  if (frame.driven > 0) {
    stroke(ctx, road, "rgba(61,139,255,0.24)", 16, [frame.driven, length + 40]);
    stroke(ctx, road, "#3d8bff", 4, [frame.driven, length + 40]);
  }

  // checkpoints: a line across the road and a number on it
  layout.stops.forEach((y, i) => {
    const reached = frame.worldY >= y - 80;
    const x = layout.stopX[i];
    ctx.beginPath();
    ctx.moveTo(x - rw / 2, y);
    ctx.lineTo(x + rw / 2, y);
    ctx.lineCap = "butt";
    ctx.setLineDash([9, 7]);
    ctx.lineWidth = 6;
    ctx.strokeStyle = reached ? "#5aa0ff" : "rgba(251,249,243,0.7)";
    ctx.stroke();

    const post = x + (i % 2 ? 1 : -1) * (rw / 2 + 26);
    ctx.beginPath();
    ctx.arc(post, y, 17, 0, Math.PI * 2);
    ctx.setLineDash([]);
    ctx.fillStyle = reached ? "#0b54d6" : "#e6e1d6";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = reached ? "#ffffff" : "#121316";
    ctx.stroke();
    ctx.fillStyle = reached ? "#ffffff" : "#121316";
    ctx.font = "600 13px 'IBM Plex Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i + 1), post, y + 1);
  });
  ctx.restore();

  const { x, y, width, rotation } = frame.car;
  const height = width * CAR_RATIO;
  ctx.save();
  ctx.globalAlpha = (1 - focus * 0.3) * (1 - intro);
  ctx.translate(x, y - intro * 120);
  ctx.rotate((rotation * Math.PI) / 180);

  ctx.save();
  ctx.scale(width * 0.7, height * 0.55);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0.5, "rgba(24,20,12,0.40)");
  shadow.addColorStop(0.78, "rgba(24,20,12,0.16)");
  shadow.addColorStop(1, "rgba(24,20,12,0)");
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();

  const image = width > layout.carWidth * 1.5 ? scene.car : scene.sprite;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, -width / 2, -height / 2, width, height);
  ctx.restore();
}
