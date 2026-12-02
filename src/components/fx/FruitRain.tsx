import { forwardRef, useImperativeHandle } from "react";
import { createFruitScene } from "@/lib/fx/fruit-scene";
import { cn } from "@/lib/utils";
import { useCanvasStage } from "./useCanvasStage";

export type FruitRainHandle = { drop(count: number): void };

/** Decorative fruit that falls, piles up at the bottom and reacts to the pointer. */
export const FruitRain = forwardRef<FruitRainHandle, { initial?: number; className?: string }>(
  function FruitRain({ initial = 16, className }, ref) {
    const { canvasRef, run } = useCanvasStage((w, h) => createFruitScene(w, h, initial));
    useImperativeHandle(ref, () => ({ drop: (count) => run((scene) => scene.drop(count)) }), [run]);

    return (
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={cn("block h-full w-full cursor-pointer touch-pan-y", className)}
      />
    );
  },
);
