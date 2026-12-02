import { useEffect, useRef, type RefObject } from "react";
import { scrollIntoViewBelowLg } from "@/components/hooks/scrollIntoViewBelowLg";
import type { RideSearchState } from "@/components/hooks/useRideWindowSearch";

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
    scrollIntoViewBelowLg(resultsRef.current);
  }, [resultsRef, state.status]);
}
