import { useEffect, useRef, type ReactNode } from "react";
import { createJuiceScene, type JuiceProps } from "@/lib/fx/juice-scene";
import { juiceLevel, macroShares } from "@/lib/fx/math";
import { useT } from "@/lib/i18n/react";
import { cn } from "@/lib/utils";
import { useCanvasStage } from "./useCanvasStage";

function Glass({
  className,
  children,
  ...props
}: JuiceProps & { className?: string; children?: ReactNode }) {
  const propsRef = useRef<JuiceProps>(props);
  propsRef.current = props;
  const { canvasRef, run } = useCanvasStage((w, h) => createJuiceScene(w, h, propsRef.current));
  const key = JSON.stringify(props);
  useEffect(() => {
    run((scene) => scene.update(propsRef.current));
  }, [key, run]);

  return (
    <div className={cn("relative shrink-0", className)}>
      <canvas ref={canvasRef} aria-hidden="true" className="block h-full w-full touch-pan-y" />
      {children && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center text-white [text-shadow:0_1px_10px_rgb(0_0_0/0.6)]">
          {children}
        </div>
      )}
    </div>
  );
}

/** The day's remaining calories as a glass of watermelon juice. */
export function CalorieGlass({
  remaining,
  budget,
  label,
  className = "h-56 w-44",
}: {
  remaining: number;
  budget: number;
  /** Caption under the number while the budget is not exceeded. */
  label?: string;
  className?: string;
}) {
  const t = useT();
  const over = remaining < 0;
  return (
    <Glass level={juiceLevel(remaining, budget)} warn={over} className={className}>
      <span
        className={cn("text-4xl font-black tabular-nums tracking-tight", over && "text-[#ffd23f]")}
      >
        {Math.round(Math.abs(remaining))}
      </span>
      <span className="text-xs font-medium">
        {over ? t("macro.kcalOver") : (label ?? t("macro.kcalLeft"))}
      </span>
    </Glass>
  );
}

/** Daily target split by the calorie share of each macro. */
export function MacroGlass({
  protein,
  carbs,
  fat,
  className = "h-40 w-24",
}: {
  protein: number;
  carbs: number;
  fat: number;
  className?: string;
}) {
  const [p, c, f] = macroShares(protein, carbs, fat);
  return (
    <Glass
      level={p + c + f > 0 ? 0.95 : 0}
      layers={[
        { share: p, color: "#ff5c84" },
        { share: c, color: "#ffb36b" },
        { share: f, color: "#4ee6a8" },
      ]}
      className={className}
    />
  );
}
