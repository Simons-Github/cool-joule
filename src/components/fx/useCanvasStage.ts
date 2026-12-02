import { useCallback, useEffect, useRef } from "react";
import type { Scene } from "@/lib/fx/scene";

/** Frames simulated up front when the user prefers reduced motion. */
const STILL_FRAMES = 400;

/**
 * Runs a canvas scene: sizes it for the device, animates only while it is visible and moving,
 * and shows a single settled frame for users who prefer reduced motion.
 */
export function useCanvasStage<S extends Scene>(create: (width: number, height: number) => S) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const createRef = useRef(create);
  createRef.current = create;
  const apiRef = useRef<{ run(action: (scene: S) => void): void } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let scene: S | null = null;
    let width = 0;
    let height = 0;
    let frame = 0;
    // Assume visible until the observer says otherwise, so the first frames never wait for it.
    let visible = true;

    const settle = () => {
      if (!scene) return;
      for (let i = 0; i < STILL_FRAMES && scene.step(); i++);
      scene.draw(ctx);
    };

    const loop = () => {
      frame = 0;
      if (!scene || !visible || document.hidden) return;
      const moving = scene.step();
      scene.draw(ctx);
      if (moving) frame = requestAnimationFrame(loop);
    };

    const wake = () => {
      if (still) settle();
      else if (!frame) frame = requestAnimationFrame(loop);
    };

    const resize = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (!w || !h || (w === width && h === height)) return;
      width = w;
      height = h;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scene = createRef.current(w, h);
      scene.draw(ctx);
      wake();
    };

    apiRef.current = {
      run(action) {
        if (!scene) return;
        action(scene);
        wake();
      },
    };

    const point = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onMove = (e: PointerEvent) => {
      if (still) return;
      const { x, y } = point(e);
      apiRef.current?.run((s) => s.pointer?.(x, y, e.movementX));
    };
    const onLeave = () => scene?.leave?.();
    const onDown = (e: PointerEvent) => {
      if (still) return;
      const { x, y } = point(e);
      apiRef.current?.run((s) => s.tap?.(x, y));
    };
    const onVisibility = () => {
      if (!document.hidden) wake();
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    canvas.addEventListener("pointerup", onLeave);
    canvas.addEventListener("pointerdown", onDown);
    document.addEventListener("visibilitychange", onVisibility);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);
    const visibilityObserver = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) {
        resize();
        wake();
      }
    });
    visibilityObserver.observe(canvas);
    resize();

    return () => {
      cancelAnimationFrame(frame);
      resizeObserver.disconnect();
      visibilityObserver.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerup", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
      document.removeEventListener("visibilitychange", onVisibility);
      apiRef.current = null;
    };
  }, []);

  const run = useCallback((action: (scene: S) => void) => apiRef.current?.run(action), []);

  return { canvasRef, run };
}
