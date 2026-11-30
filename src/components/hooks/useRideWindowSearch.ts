import { useCallback, useRef, useState } from "react";
import type { RoutePoint } from "@/lib/route/geometry";
import type { ApiErrorCode, RideCriteria, RideWindowSearchResponse, SearchErrorCode } from "@/types";

export interface RideSearchInput {
  criteria: RideCriteria;
  route: { start: RoutePoint; turnaround: RoutePoint };
}

export type RideSearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "success"; response: RideWindowSearchResponse }
  | { status: "error"; code: SearchErrorCode; message: string };

const ERROR_MESSAGES: Record<SearchErrorCode, string> = {
  UNAUTHENTICATED: "Your session has expired. Sign in again to search for ride windows.",
  INVALID_REQUEST: "Something is wrong with the search settings. Check them and try again.",
  WEATHER_UNAVAILABLE: "Weather data is unavailable right now, so we can't show windows. Try again in a moment.",
};

const API_ERROR_CODES: readonly string[] = [
  "UNAUTHENTICATED",
  "INVALID_REQUEST",
  "WEATHER_UNAVAILABLE",
] satisfies ApiErrorCode[];

function errorState(code: SearchErrorCode): RideSearchState {
  return { status: "error", code, message: ERROR_MESSAGES[code] };
}

function readErrorCode(data: unknown): ApiErrorCode | null {
  if (typeof data !== "object" || data === null || !("error" in data)) return null;
  const error = data.error;
  if (typeof error !== "object" || error === null || !("code" in error)) return null;
  const code = error.code;
  return typeof code === "string" && API_ERROR_CODES.includes(code) ? (code as ApiErrorCode) : null;
}

function isSearchResponse(data: unknown): data is RideWindowSearchResponse {
  return (
    typeof data === "object" && data !== null && "location" in data && "windows" in data && Array.isArray(data.windows)
  );
}

/** Owns the search flow. The route lives only in memory and in the request body. */
export function useRideWindowSearch() {
  const [state, setState] = useState<RideSearchState>({ status: "idle" });
  const latestSearch = useRef(0);

  const search = useCallback((input: RideSearchInput) => {
    latestSearch.current += 1;
    const searchId = latestSearch.current;
    const isCurrent = () => latestSearch.current === searchId;

    async function run() {
      const { criteria, route } = input;
      setState({ status: "loading" });
      try {
        const response = await fetch("/api/ride-windows/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...criteria, route }),
        });
        const data: unknown = await response.json().catch(() => null);
        if (!isCurrent()) return;

        if (response.ok && isSearchResponse(data)) {
          setState({ status: "success", response: data });
        } else {
          setState(errorState(readErrorCode(data) ?? "WEATHER_UNAVAILABLE"));
        }
      } catch {
        if (isCurrent()) setState(errorState("WEATHER_UNAVAILABLE"));
      }
    }

    void run();
  }, []);

  return { state, search };
}
