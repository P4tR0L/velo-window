import { useRef, useState } from "react";
import { scrollIntoViewBelowLg } from "@/components/hooks/scrollIntoViewBelowLg";
import { useRideWindowSearch } from "@/components/hooks/useRideWindowSearch";
import { useScrollToResults } from "@/components/hooks/useScrollToResults";
import { RideSearchForm } from "@/components/ride-search/RideSearchForm";
import { RideSearchResults } from "@/components/ride-search/RideSearchResults";
import { SavedRoutesPanel } from "@/components/ride-search/SavedRoutesPanel";
import type { RoutePickerValue } from "@/components/ride-search/RoutePicker";
import { DEFAULT_CRITERIA } from "@/lib/ride-criteria";
import { cn } from "@/lib/utils";
import type { RideCriteria, SavedRoute } from "@/types";

const panelClass = "min-w-0 rounded-2xl bg-surface-container p-4 sm:p-6";

export default function RideSearch() {
  const { state, search } = useRideWindowSearch();
  const resultsRef = useRef<HTMLDivElement>(null);
  const formPanelRef = useRef<HTMLDivElement>(null);
  useScrollToResults(state, resultsRef);
  const [criteria, setCriteria] = useState<RideCriteria>(DEFAULT_CRITERIA);
  const [route, setRoute] = useState<RoutePickerValue>({ start: null, turnaround: null });
  const [fitRequest, setFitRequest] = useState(0);

  const busyLabel = state.status === "loading" ? "Finding windows and recommendations…" : null;

  function handleSelectSaved(saved: SavedRoute) {
    setRoute(saved.route);
    if (saved.criteria !== null) setCriteria(saved.criteria);
    setFitRequest((current) => current + 1);
  }

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
      <div ref={formPanelRef} className={cn(panelClass, "scroll-mt-6")}>
        <RideSearchForm
          busyLabel={busyLabel}
          criteria={criteria}
          fitRequest={fitRequest}
          onCriteriaChange={setCriteria}
          onRouteChange={setRoute}
          onSearch={search}
          route={route}
        />
      </div>
      <div className="grid min-w-0 grid-cols-1 gap-6">
        <div ref={resultsRef} className={cn(panelClass, "scroll-mt-6", state.status === "idle" && "hidden lg:block")}>
          <RideSearchResults state={state} />
        </div>
        <div className={panelClass}>
          <SavedRoutesPanel
            route={route}
            criteria={criteria}
            onSelect={handleSelectSaved}
            onReveal={() => {
              scrollIntoViewBelowLg(formPanelRef.current);
            }}
          />
        </div>
      </div>
    </div>
  );
}
