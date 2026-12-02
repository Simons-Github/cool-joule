import { TAU, random, type Scene } from "./scene";

const COLUMNS = 32;
const CALM_FRAMES = 20;

/** Spring-coupled water columns. */
function createWaves() {
  const height = new Array<number>(COLUMNS).fill(0);
  const speed = new Array<number>(COLUMNS).fill(0);
  return {
    height,
    hit(fraction: number, power: number) {
      const i = Math.max(0, Math.min(COLUMNS - 1, Math.floor(fraction * COLUMNS)));
      speed[i]! += Math.max(-6, Math.min(6, power));
    },
    splash(power: number) {
      for (let i = 0; i < COLUMNS; i++) speed[i]! += Math.sin((i / COLUMNS) * TAU) * power;
    },
    /** Returns the remaining motion. */
    step() {
      for (let i = 0; i < COLUMNS; i++) {
        const left = height[i - 1] ?? height[i]!;
        const right = height[i + 1] ?? height[i]!;
        speed[i]! += -0.025 * height[i]! + 0.22 * (left + right - 2 * height[i]!);
        speed[i]! *= 0.96;
      }
      let motion = 0;
      for (let i = 0; i < COLUMNS; i++) {
        height[i]! += speed[i]!;
        motion = Math.max(motion, Math.abs(height[i]!), Math.abs(speed[i]!));
      }
      return motion;
    },
  };
}

export type JuiceLayer = { share: number; color: string };
export type JuiceProps = {
  /** Fill level between 0 and 1. */
  level: number;
  /** Optional stacked colors, bottom first. Shares sum to 1. Without layers the glass holds juice. */
  layers?: JuiceLayer[];
  /** Highlights the rim, e.g. when the budget is exceeded. */
  warn?: boolean;
};

export type JuiceScene = Scene & { update(props: JuiceProps): void };

export function createJuiceScene(width: number, height: number, initial: JuiceProps): JuiceScene {
  const waves = createWaves();
  let props = initial;
  let level = 0;
  let time = 0;
  let calm = 0;
  let lastX = 0;

  const top = 8;
  const bottom = height - 4;
  const left = 4;
  const right = width - 4;
  const inset = width * 0.12;
  const bubbles = Array.from({ length: 14 }, () => ({
    x: random(0.1, 0.9),
    y: random(0, 1),
    r: random(1.5, 3.5),
    speed: random(0.002, 0.006),
  }));

  const glassPath = (ctx: CanvasRenderingContext2D) => {
    ctx.beginPath();
    ctx.moveTo(left, top);
    ctx.lineTo(right, top);
    ctx.lineTo(right - inset, bottom - 16);
    ctx.quadraticCurveTo(right - inset - 2, bottom, right - inset - 20, bottom);
    ctx.lineTo(left + inset + 20, bottom);
    ctx.quadraticCurveTo(left + inset + 2, bottom, left + inset, bottom - 16);
    ctx.closePath();
  };

  const surface = (
    ctx: CanvasRenderingContext2D,
    y: number,
    phase: number,
    fill: string | CanvasGradient,
  ) => {
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i < COLUMNS; i++) {
      const wobble = Math.sin(i * 0.4 + time * 3 + phase) * 3;
      const offset = waves.height[i]! * (phase ? -0.6 : 1);
      ctx.lineTo((i / (COLUMNS - 1)) * width, y + offset + wobble - phase * 3);
    }
    ctx.lineTo(width, height);
    ctx.fillStyle = fill;
    ctx.fill();
  };

  waves.splash(5);

  return {
    update(next) {
      if (next.level !== props.level) waves.splash(6);
      props = next;
      calm = 0;
    },
    step() {
      time += 0.016;
      level += (props.level - level) * 0.06;
      const motion = waves.step();
      const settled = motion < 0.4 && Math.abs(props.level - level) < 0.002;
      calm = settled ? calm + 1 : 0;
      if (calm >= CALM_FRAMES) level = props.level;
      return calm < CALM_FRAMES;
    },
    draw(ctx) {
      ctx.clearRect(0, 0, width, height);
      const full = bottom - top - 14;
      const surfaceY = bottom - level * full;
      ctx.save();
      glassPath(ctx);
      ctx.clip();
      if (level > 0.003) {
        if (props.layers) {
          let above = 1;
          // Draw from the topmost layer down so lower layers paint over it.
          for (let i = props.layers.length - 1; i >= 0; i--) {
            const layer = props.layers[i]!;
            surface(ctx, bottom - level * full * above, i % 3, layer.color);
            above -= layer.share;
          }
        } else {
          surface(ctx, surfaceY, 2, "#ff8fab");
          const gradient = ctx.createLinearGradient(0, surfaceY, 0, bottom);
          gradient.addColorStop(0, "#ff3b6b");
          gradient.addColorStop(1, "#8e0c3a");
          surface(ctx, surfaceY, 0, gradient);
          ctx.fillStyle = "rgba(255,255,255,.3)";
          for (const b of bubbles) {
            b.y -= b.speed;
            if (b.y < 0) b.y = 1;
            ctx.beginPath();
            ctx.arc(
              b.x * width,
              surfaceY + 10 + b.y * Math.max(0, bottom - surfaceY - 14),
              b.r,
              0,
              TAU,
            );
            ctx.fill();
          }
        }
      }
      ctx.restore();
      glassPath(ctx);
      ctx.strokeStyle = props.warn ? "#ffd23f" : "rgba(255,255,255,.6)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.12)";
      ctx.fillRect(left + inset + 6, top + 14, 7, height * 0.6);
    },
    pointer(x) {
      const dx = lastX ? x - lastX : 0;
      lastX = x;
      waves.hit(x / width, dx * 0.25);
      calm = 0;
    },
    leave() {
      lastX = 0;
    },
    tap() {
      waves.splash(6);
      calm = 0;
    },
  };
}
