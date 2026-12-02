export type MacroColorVar = "protein" | "carbs" | "fat";

/** Progress bar for one macro. Styled for the dark juice panel. */
export function MacroBar({
  label,
  current,
  target,
  colorVar,
}: {
  label: string;
  current: number;
  target: number;
  colorVar: MacroColorVar;
}) {
  const pct = target > 0 ? Math.min(100, (current / target) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-white/65">
          {Math.round(current)} / {target} g
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-white/15">
        <div
          className="h-full rounded-full transition-all duration-700"
          style={{ width: `${pct}%`, backgroundColor: `var(--${colorVar})` }}
        />
      </div>
    </div>
  );
}
