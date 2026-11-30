import { useRideWindowSearch } from "@/components/hooks/useRideWindowSearch";
import { RideSearchForm } from "@/components/ride-search/RideSearchForm";
import { RideSearchResults } from "@/components/ride-search/RideSearchResults";

export default function RideSearch() {
  const { state, search } = useRideWindowSearch();

  const busyLabel = state.status === "loading" ? "Finding windows and recommendations…" : null;

  return (
    <div className="space-y-6">
      <RideSearchForm busyLabel={busyLabel} onSearch={search} />
      <RideSearchResults state={state} />
    </div>
  );
}
