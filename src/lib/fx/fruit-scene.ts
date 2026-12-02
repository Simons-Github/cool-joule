import { fruitLimit } from "./math";
import { TAU, circle, random, type Scene } from "./scene";

type Kind = "melon" | "orange" | "kiwi" | "avocado" | "berry";
const KINDS: readonly Kind[] = ["melon", "orange", "kiwi", "avocado", "berry"];

type Fruit = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  kind: Kind;
  lastX: number;
  lastY: number;
};

const CALM_FRAMES = 30;
/** Hard stop in case a pile keeps jittering (about 10 s at 60 fps). */
const MAX_FRAMES = 600;

function drawFruit(ctx: CanvasRenderingContext2D, f: Fruit) {
  const r = f.r;
  ctx.save();
  ctx.translate(f.x, f.y);
  ctx.rotate(f.angle);
  if (f.kind === "melon") {
    const slice = (k: number, color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, -r * 0.35, r * k, 0, Math.PI);
      ctx.fill();
    };
    slice(1.25, "#1fbf75");
    slice(1.1, "#eaffdc");
    slice(0.98, "#ff3b6b");
    for (const i of [-0.45, 0, 0.45]) circle(ctx, r * 0.09, "#2a0a14", i * r, i ? 0 : r * 0.22);
  } else if (f.kind === "orange") {
    circle(ctx, r, "#ff9a2e");
    circle(ctx, r * 0.84, "#ffe3b0");
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = "#ffb347";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, r * 0.74, (i * TAU) / 8 + 0.08, ((i + 1) * TAU) / 8 - 0.08);
      ctx.fill();
    }
  } else if (f.kind === "kiwi") {
    circle(ctx, r, "#8a6a3d");
    circle(ctx, r * 0.86, "#8fd14f");
    circle(ctx, r * 0.3, "#f4fbd9");
    for (let i = 0; i < 10; i++) {
      const a = (i * TAU) / 10;
      circle(ctx, r * 0.07, "#1d2410", Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48);
    }
  } else if (f.kind === "avocado") {
    circle(ctx, r, "#6b8f2a");
    circle(ctx, r * 0.84, "#e5ef9a");
    circle(ctx, r * 0.42, "#7a4a24");
  } else {
    circle(ctx, r, "#5a63d8");
    circle(ctx, r * 0.3, "#2c327f", 0, -r * 0.35);
    circle(ctx, r * 0.2, "rgba(255,255,255,.45)", -r * 0.4, -r * 0.3);
  }
  ctx.restore();
}

export type FruitScene = Scene & { drop(count: number, x?: number): void };

export function createFruitScene(width: number, height: number, initial: number): FruitScene {
  const fruits: Fruit[] = [];
  const limit = fruitLimit(width);
  const scale = Math.min(1, Math.max(0.7, width / 420));
  let spawned = 0;
  let calm = 0;
  let frames = 0;
  let mouse: { x: number; y: number } | null = null;

  const wake = () => {
    calm = 0;
    frames = 0;
  };

  const drop = (count: number, at?: number) => {
    for (let i = 0; i < count; i++) {
      const r = random(17, 30) * scale;
      const x = at === undefined ? random(r, width - r) : at + random(-30, 30);
      const y = -r - i * 36;
      fruits.push({
        x,
        y,
        lastX: x,
        lastY: y,
        vx: random(-2, 2),
        vy: 0,
        r,
        angle: random(0, TAU),
        kind: KINDS[spawned++ % KINDS.length]!,
      });
      if (fruits.length > limit) fruits.shift();
    }
    wake();
  };

  const collide = () => {
    for (let i = 0; i < fruits.length; i++) {
      for (let j = i + 1; j < fruits.length; j++) {
        const a = fruits[i]!;
        const b = fruits[j]!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 1;
        const overlap = a.r + b.r - d;
        if (overlap <= 0) continue;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= (nx * overlap) / 2;
        a.y -= (ny * overlap) / 2;
        b.x += (nx * overlap) / 2;
        b.y += (ny * overlap) / 2;
        const impulse = ((b.vx - a.vx) * nx + (b.vy - a.vy) * ny) * 0.55;
        if (impulse < 0) {
          a.vx += nx * impulse;
          a.vy += ny * impulse;
          b.vx -= nx * impulse;
          b.vy -= ny * impulse;
        }
      }
    }
    for (const f of fruits) {
      if (f.x < f.r) {
        f.x = f.r;
        f.vx *= -0.5;
      }
      if (f.x > width - f.r) {
        f.x = width - f.r;
        f.vx *= -0.5;
      }
      if (f.y > height - f.r) {
        f.y = height - f.r;
        if (f.vy > 0) f.vy *= -0.3;
        f.vx *= 0.95;
      }
    }
  };

  drop(Math.min(initial, limit));

  return {
    drop,
    step() {
      for (const f of fruits) {
        f.lastX = f.x;
        f.lastY = f.y;
        f.vy += 0.36;
        if (mouse) {
          const dx = f.x - mouse.x;
          const dy = f.y - mouse.y;
          const d = Math.hypot(dx, dy);
          if (d > 0 && d < f.r + 40) {
            f.vx += (dx / d) * 1.6;
            f.vy += (dy / d) * 1.6;
            wake();
          }
        }
        f.vx *= 0.985;
        f.vy *= 0.99;
        f.x += f.vx;
        f.y += f.vy;
        f.angle += f.vx / f.r;
      }
      for (let pass = 0; pass < 4; pass++) collide();
      const moved = fruits.some((f) => Math.abs(f.x - f.lastX) + Math.abs(f.y - f.lastY) > 0.35);
      calm = moved ? 0 : calm + 1;
      frames++;
      return calm < CALM_FRAMES && frames < MAX_FRAMES;
    },
    draw(ctx) {
      ctx.clearRect(0, 0, width, height);
      for (const f of fruits) drawFruit(ctx, f);
    },
    pointer(x, y) {
      mouse = { x, y };
      wake();
    },
    leave() {
      mouse = null;
    },
    tap(x) {
      drop(3, x);
    },
  };
}
