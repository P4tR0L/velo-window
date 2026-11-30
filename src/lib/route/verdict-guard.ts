import type { Verdict, WindowSlot } from "../../types.ts";

/**
 * Share of `maxWindKmh` at which a sustained headwind becomes `caution`.
 * The comparison is "at least": exactly this share is caution.
 */
export const CAUTION_HEADWIND_SHARE = 0.75;

function toRadians(degrees: number): number {
  return (degrees * Math.PI) / 180;
}

/** Wrap any angle in degrees into [0, 360). */
function wrapDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

/**
 * Worst-leg headwind in km/h for an out-and-back whose outbound bearing is `travelBearingDeg`.
 *
 * Wind direction is meteorological "from" degrees. One leg is `speed × cos(windFrom − bearing)`
 * and the return leg flips the sign, so the worse leg is `speed × |cos(windFrom − bearing)|`.
 * An unknown direction is a full headwind.
 */
export function headwindKmh(speedKmh: number, windFromDeg: number | null, travelBearingDeg: number): number {
  if (windFromDeg === null) return speedKmh;
  const deltaRad = toRadians(wrapDegrees(windFromDeg - travelBearingDeg));
  return speedKmh * Math.abs(Math.cos(deltaRad));
}

/**
 * Server cap for one window. Gust headwind strictly above `maxWindKmh` is `no-go`;
 * otherwise a sustained headwind of at least {@link CAUTION_HEADWIND_SHARE} of the limit
 * is `caution`; otherwise `go`. Both speeds use the outbound bearing.
 */
export function verdictCap(slots: readonly WindowSlot[], outboundBearingDeg: number, maxWindKmh: number): Verdict {
  let caution = false;

  for (const slot of slots) {
    if (headwindKmh(slot.gustKmh, slot.windDirectionDeg, outboundBearingDeg) > maxWindKmh) return "no-go";
    if (headwindKmh(slot.windKmh, slot.windDirectionDeg, outboundBearingDeg) >= CAUTION_HEADWIND_SHARE * maxWindKmh) {
      caution = true;
    }
  }

  return caution ? "caution" : "go";
}

/** The worse of two verdicts. Order is `go` < `caution` < `no-go`. */
export function worseVerdict(a: Verdict, b: Verdict): Verdict {
  const rank: Record<Verdict, number> = { go: 0, caution: 1, "no-go": 2 };
  return rank[a] >= rank[b] ? a : b;
}
