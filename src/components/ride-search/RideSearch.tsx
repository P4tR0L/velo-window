import { useState } from "react";
import { useRideWindowSearch } from "@/components/hooks/useRideWindowSearch";
import { RideSearchForm } from "@/components/ride-search/RideSearchForm";
import { RideSearchResults } from "@/components/ride-search/RideSearchResults";
import { SavedRoutesPanel } from "@/components/ride-search/SavedRoutesPanel";
import type { RoutePickerValue } from "@/components/ride-search/RoutePicker";
import { DEFAULT_CRITERIA } from "@/lib/ride-criteria";
import type { RideCriteria, SavedRoute } from "@/types";

export default function RideSearch() {
  const { state, search } = useRideWindowSearch();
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
    <div className="space-y-6">
      <SavedRoutesPanel route={route} criteria={criteria} onSelect={handleSelectSaved} />
      <RideSearchForm
        busyLabel={busyLabel}
        criteria={criteria}
        fitRequest={fitRequest}
        onCriteriaChange={setCriteria}
        onRouteChange={setRoute}
        onSearch={search}
        route={route}
      />
      <RideSearchResults state={state} />
    </div>
  );
}
