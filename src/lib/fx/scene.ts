/** A small canvas animation that can come to rest. */
export type Scene = {
  /** Advance one frame. Returns false once nothing moves any more. */
  step(): boolean;
  draw(ctx: CanvasRenderingContext2D): void;
  pointer?(x: number, y: number, dx: number): void;
  leave?(): void;
  tap?(x: number, y: number): void;
};

export const TAU = Math.PI * 2;

export function random(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function circle(ctx: CanvasRenderingContext2D, radius: number, color: string, x = 0, y = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fill();
}
