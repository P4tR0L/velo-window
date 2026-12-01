import { useEffect, useRef, type RefObject } from "react";
import type { RideSearchState } from "@/components/hooks/useRideWindowSearch";

const BELOW_LG_QUERY = "(max-width: 1023px)";
const REDUCE_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/**
 * Scrolls the results wrapper into view when a search finishes on a phone.
 * Does nothing on mount, while loading, or from the `lg` breakpoint up.
 */
export function useScrollToResults(state: RideSearchState, resultsRef: RefObject<HTMLDivElement | null>) {
  const previousStatus = useRef(state.status);

  useEffect(() => {
    const previous = previousStatus.current;
    previousStatus.current = state.status;
    if (previous === state.status) return;
    if (state.status !== "success" && state.status !== "error") return;
    if (!window.matchMedia(BELOW_LG_QUERY).matches) return;

    const behavior = window.matchMedia(REDUCE_MOTION_QUERY).matches ? "auto" : "smooth";
    resultsRef.current?.scrollIntoView({ block: "start", behavior });
  }, [resultsRef, state.status]);
}
