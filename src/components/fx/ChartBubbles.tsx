import { useState } from "react";

const TILE_WIDTH = 170;
const TILE_HEIGHT = 160;

/** x, start offset (0..1), radius, seconds per rise */
const BUBBLES: readonly [number, number, number, number][] = [
  [8, 0.1, 4.5, 6],
  [20, 0.62, 2.5, 9],
  [31, 0.33, 3.5, 7.5],
  [42, 0.86, 2, 11],
  [52, 0.48, 5, 6.5],
  [63, 0.05, 2.5, 10],
  [74, 0.72, 4, 7],
  [85, 0.24, 2, 12],
  [95, 0.95, 3, 8.5],
  [106, 0.55, 2, 9.5],
  [117, 0.16, 5, 5.5],
  [128, 0.8, 3, 8],
  [138, 0.4, 2.5, 10.5],
  [147, 0.68, 4.5, 6.8],
  [156, 0.28, 2, 9],
  [164, 0.9, 3.5, 7.8],
];

/**
 * SVG pattern of rising bubbles. Used as the fill of a chart area, so the bubbles stay inside
 * the juice. Users who prefer reduced motion get the same bubbles standing still.
 */
export function ChartBubbles({ id }: { id: string }) {
  const [still] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );

  return (
    <pattern id={id} width={TILE_WIDTH} height={TILE_HEIGHT} patternUnits="userSpaceOnUse">
      {BUBBLES.map(([x, offset, r, seconds]) => (
        <circle key={x} cx={x} cy={offset * TILE_HEIGHT} r={r} fill="#ffffff" fillOpacity={0.35}>
          {!still && (
            // Travels from below the tile to above it, so the repeat is invisible.
            <animate
              attributeName="cy"
              from={TILE_HEIGHT + r}
              to={-r}
              dur={`${seconds}s`}
              begin={`-${(1 - offset) * seconds}s`}
              repeatCount="indefinite"
            />
          )}
        </circle>
      ))}
    </pattern>
  );
}
