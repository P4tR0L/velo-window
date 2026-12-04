import { Loader2 } from "lucide-react";
import type { RideSearchState } from "@/components/hooks/useRideWindowSearch";
import { formatFetchedAt, formatHour, formatTargetDate } from "@/components/ride-search/format";
import { signInLinkClass } from "@/components/ui/field-styles";
import { cn } from "@/lib/utils";
import type { RecommendationStatus, RecommendedWindow, RideWindowSearchResponse, Verdict, WindowSlot } from "@/types";

const IDLE_PLACEHOLDER = "Ride windows show up here after you search.";

const RECOMMENDATION_NOTES: Record<Exclude<RecommendationStatus, "ok">, string> = {
  unavailable: "Recommendation unavailable right now. The weather above is still current.",
  "invalid-output": "We couldn't use the AI answer for this window. The weather above is still current.",
};

const VERDICT_LABEL: Record<Verdict, string> = {
  go: "Go",
  caution: "Caution",
  "no-go": "No-go",
};

const VERDICT_CHIP_CLASS: Record<Verdict, string> = {
  go: "bg-success/20 text-success",
  caution: "bg-warning/20 text-warning",
  "no-go": "bg-destructive/20 text-destructive",
};

function VerdictBadge({ verdict }: { verdict: Verdict }) {
  return (
    <p
      className={cn("inline-flex w-fit rounded-full px-2.5 py-0.5 text-sm font-semibold", VERDICT_CHIP_CLASS[verdict])}
    >
      {VERDICT_LABEL[verdict]}
    </p>
  );
}

function ForecastTable({ slots }: { slots: WindowSlot[] }) {
  return (
    <table className="text-muted-foreground w-full table-fixed text-left text-xs break-words">
      <caption className="sr-only">Hourly forecast for this window</caption>
      <thead>
        <tr>
          <th scope="col" className="pb-1 font-normal">
            Hour
          </th>
          <th scope="col" className="pb-1 font-normal">
            Temp
          </th>
          <th scope="col" className="pb-1 font-normal">
            Wind
          </th>
          <th scope="col" className="pb-1 font-normal">
            Gust
          </th>
          <th scope="col" className="pb-1 font-normal">
            Rain
          </th>
        </tr>
      </thead>
      <tbody>
        {slots.map((slot) => (
          <tr key={slot.hour} className="border-border border-t">
            <th scope="row" className="text-foreground py-1 font-medium">
              {formatHour(slot.hour)}
            </th>
            <td className="py-1">{Math.round(slot.tempC)} °C</td>
            <td className="py-1">{Math.round(slot.windKmh)} km/h</td>
            <td className="py-1">{Math.round(slot.gustKmh)} km/h</td>
            <td className="py-1">{slot.precipProbability === null ? "n/a" : `${slot.precipProbability}%`}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function WindowCard({ window, status }: { window: RecommendedWindow; status: RecommendationStatus | null }) {
  const recommendation = window.recommendation;
  const statusNote =
    recommendation === null && (status === "unavailable" || status === "invalid-output")
      ? RECOMMENDATION_NOTES[status]
      : null;

  return (
    <li className="border-border bg-muted min-w-0 rounded-xl border p-3">
      <h3 className="text-foreground text-base font-semibold">
        {formatHour(window.startHour)}–{formatHour(window.endHour)}
      </h3>
      {recommendation && (
        <div className="text-foreground mt-2 space-y-2 text-sm break-words">
          <VerdictBadge verdict={recommendation.verdict} />
          <p className="font-medium">{recommendation.summary}</p>
          {recommendation.verdictAdjusted && <p className="text-xs">Verdict lowered because of headwind on one leg.</p>}
          <p>
            <span className="font-medium">Route:</span> {recommendation.routeAdvice}
          </p>
          <ul className="list-disc space-y-1 pl-5">
            {recommendation.styleTips.map((tip, index) => (
              <li key={`${index}-${tip}`}>{tip}</li>
            ))}
          </ul>
        </div>
      )}
      <div className={cn(recommendation ? "border-border mt-3 border-t pt-3" : "mt-2")}>
        <ForecastTable slots={window.slots} />
      </div>
      {statusNote && (
        <p className="border-border text-muted-foreground mt-3 border-t pt-3 text-xs break-words">{statusNote}</p>
      )}
    </li>
  );
}

function SuccessResults({ response }: { response: RideWindowSearchResponse }) {
  const hasWindows = response.windows.length > 0;

  return (
    <div className="space-y-3">
      <div className="text-muted-foreground min-w-0 text-sm break-words">
        <p className="text-foreground font-semibold break-words">{response.location.label}</p>
        <p>
          Forecast fetched at {formatFetchedAt(response.fetchedAt, response.location.timezone)} (local time of the
          place)
        </p>
        <p>Searched day: {formatTargetDate(response.targetDate)}</p>
      </div>

      {hasWindows ? (
        <ol className="space-y-3">
          {response.windows.map((window) => (
            <WindowCard
              key={`${window.date}-${window.startHour}`}
              window={window}
              status={response.recommendationStatus}
            />
          ))}
        </ol>
      ) : (
        <p className="border-border bg-muted text-foreground min-w-0 rounded-xl border p-3 text-sm break-words">
          {response.noMatchMessage ?? "No ride windows match your settings."}
        </p>
      )}
    </div>
  );
}

interface Props {
  state: RideSearchState;
  className?: string;
}

export function RideSearchResults({ state, className }: Props) {
  return (
    <div aria-live="polite" className={cn("min-w-0", className)}>
      {state.status === "idle" && <p className="text-muted-foreground hidden text-sm lg:block">{IDLE_PLACEHOLDER}</p>}
      {state.status === "loading" && (
        <p className="text-muted-foreground flex min-h-64 items-center gap-2 text-sm">
          <Loader2 className="size-4 shrink-0 animate-spin" />
          Finding windows and recommendations…
        </p>
      )}
      {state.status === "success" && <SuccessResults response={state.response} />}
      {state.status === "error" && (
        <p
          role="alert"
          className="border-destructive bg-muted text-destructive rounded-xl border p-3 text-sm break-words"
        >
          {state.message}
          {state.code === "UNAUTHENTICATED" && (
            <>
              {" "}
              <a href="/auth/signin" className={signInLinkClass}>
                Go to sign in
              </a>
              .
            </>
          )}
        </p>
      )}
    </div>
  );
}
