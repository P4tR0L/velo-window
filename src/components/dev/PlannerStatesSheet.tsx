import type { ReactNode } from "react";
import { Search } from "lucide-react";
import type { RideSearchState } from "@/components/hooks/useRideWindowSearch";
import { RideSearchResults } from "@/components/ride-search/RideSearchResults";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { fieldLabelClass } from "@/components/ui/field-styles";
import { controlClass } from "@/components/ui/field-styles";
import { Input } from "@/components/ui/input";
import { Snackbar, type SnackbarNotice } from "@/components/ui/Snackbar";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import type { RecommendedWindow, RideWindowSearchResponse, Verdict, WindowRecommendation, WindowSlot } from "@/types";

const BUTTON_VARIANTS = ["default", "destructive", "outline", "secondary", "ghost", "link"] as const;
const BUTTON_SIZES = ["default", "lg", "icon"] as const;

const SAMPLE_DATE = "2026-06-06";
const SAMPLE_LOCATION = { label: "Gdańsk, Poland", timezone: "Europe/Warsaw" };
const SAMPLE_FETCHED_AT = "2026-06-06T10:00:00.000Z";

const SHEET_NOTICE: SnackbarNotice = { key: 1, text: "Saved" };

/** The sheet keeps the notice mounted so a screenshot can still show it. */
function keepNoticeMounted() {
  return undefined;
}

function sampleSlots(hours: number[]): WindowSlot[] {
  return hours.map((hour) => ({
    date: SAMPLE_DATE,
    hour,
    tempC: 16,
    windKmh: 14,
    gustKmh: 22,
    precipProbability: 20,
    windDirectionDeg: 270,
  }));
}

function sampleAdvice(verdict: Verdict, summary: string, verdictAdjusted = false): WindowRecommendation {
  return {
    summary,
    routeAdvice: "Ride the planned out-and-back.",
    styleTips: ["Ease off if the gusts pick up."],
    verdict,
    verdictAdjusted,
  };
}

function sampleWindow(
  startHour: number,
  endHour: number,
  recommendation: WindowRecommendation | null,
): RecommendedWindow {
  const hours = Array.from({ length: endHour - startHour }, (_, index) => startHour + index);
  return {
    date: SAMPLE_DATE,
    startHour,
    endHour,
    slots: sampleSlots(hours),
    recommendation,
  };
}

const SUCCESS_RESPONSE: RideWindowSearchResponse = {
  location: SAMPLE_LOCATION,
  fetchedAt: SAMPLE_FETCHED_AT,
  targetDate: SAMPLE_DATE,
  recommendationStatus: "unavailable",
  noMatchMessage: null,
  windows: [
    sampleWindow(8, 10, sampleAdvice("go", "Calm enough for the planned ride.")),
    sampleWindow(11, 13, sampleAdvice("caution", "Gusts rise late in the window.", true)),
    sampleWindow(15, 17, sampleAdvice("no-go", "Wind stays above a comfortable ride.")),
    sampleWindow(18, 19, null),
  ],
};

const NO_MATCH_RESPONSE: RideWindowSearchResponse = {
  location: SAMPLE_LOCATION,
  fetchedAt: SAMPLE_FETCHED_AT,
  targetDate: SAMPLE_DATE,
  windows: [],
  recommendationStatus: null,
  noMatchMessage: "No ride windows match your settings.",
};

const IDLE_STATE: RideSearchState = { status: "idle" };
const LOADING_STATE: RideSearchState = { status: "loading" };
const SUCCESS_STATE: RideSearchState = { status: "success", response: SUCCESS_RESPONSE };
const NO_MATCH_STATE: RideSearchState = { status: "success", response: NO_MATCH_RESPONSE };
const ERROR_STATE: RideSearchState = {
  status: "error",
  code: "UNAUTHENTICATED",
  message: "Your session has expired. Sign in again to search for ride windows.",
};

function FieldBlock({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={fieldLabelClass}>
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-destructive mt-1 text-xs break-words">
          {error}
        </p>
      )}
    </div>
  );
}

function ResultsSample({
  title,
  note,
  state,
  className,
}: {
  title: string;
  note?: string;
  state: RideSearchState;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <h3 className="text-foreground text-sm font-semibold">{title}</h3>
      {note && <p className="text-muted-foreground mt-1 text-xs break-words">{note}</p>}
      <Card className="mt-2 min-w-0 rounded-2xl p-4 sm:p-6">
        <RideSearchResults state={state} />
      </Card>
    </div>
  );
}

function DayOptions() {
  return (
    <>
      <option value="1" className="bg-card text-foreground">
        Monday
      </option>
      <option value="6" className="bg-card text-foreground">
        Saturday
      </option>
    </>
  );
}

export default function PlannerStatesSheet() {
  return (
    <div className="space-y-8 pb-28">
      <section className="space-y-3">
        <h2 className="text-foreground text-base font-semibold">Buttons</h2>
        <p className="text-muted-foreground text-sm break-words">
          Point at a button to see hover. Tab to a control to see the focus ring.
        </p>
        <h3 className="text-foreground text-sm font-semibold">Variants</h3>
        <div className="flex flex-wrap gap-2">
          {BUTTON_VARIANTS.map((variant) => (
            <Button key={variant} type="button" variant={variant}>
              {variant}
            </Button>
          ))}
        </div>
        <h3 className="text-foreground text-sm font-semibold">Sizes</h3>
        <div className="flex flex-wrap items-center gap-2">
          {BUTTON_SIZES.map((size) => (
            <Button key={size} type="button" size={size} aria-label={size === "icon" ? "Search" : undefined}>
              {size === "icon" ? <Search className="size-4" /> : size}
            </Button>
          ))}
        </div>
        <h3 className="text-foreground text-sm font-semibold">Disabled</h3>
        <div className="flex flex-wrap gap-2">
          {BUTTON_VARIANTS.map((variant) => (
            <Button key={variant} type="button" variant={variant} disabled>
              {variant}
            </Button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-foreground text-base font-semibold">Fields</h2>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4">
            <h3 className="text-foreground text-sm font-semibold">Input</h3>
            <FieldBlock id="sheet-place" label="Place">
              <Input id="sheet-place" defaultValue="Gdańsk" />
            </FieldBlock>
            <FieldBlock id="sheet-place-disabled" label="Place, disabled">
              <Input id="sheet-place-disabled" defaultValue="Gdańsk" disabled />
            </FieldBlock>
            <FieldBlock id="sheet-place-invalid" label="Place, invalid" error="Enter a start place.">
              <Input
                id="sheet-place-invalid"
                defaultValue=""
                aria-invalid={true}
                aria-describedby="sheet-place-invalid-error"
              />
            </FieldBlock>
          </div>
          <div className="space-y-4">
            <h3 className="text-foreground text-sm font-semibold">Textarea</h3>
            <FieldBlock id="sheet-notes" label="Notes">
              <Textarea id="sheet-notes" defaultValue="Out and back along the river." />
            </FieldBlock>
            <FieldBlock id="sheet-notes-disabled" label="Notes, disabled">
              <Textarea id="sheet-notes-disabled" defaultValue="Out and back along the river." disabled />
            </FieldBlock>
            <FieldBlock id="sheet-notes-invalid" label="Notes, invalid" error="Notes are too long.">
              <Textarea
                id="sheet-notes-invalid"
                defaultValue="Too long"
                aria-invalid={true}
                aria-describedby="sheet-notes-invalid-error"
              />
            </FieldBlock>
          </div>
          <div className="space-y-4">
            <h3 className="text-foreground text-sm font-semibold">Select</h3>
            <FieldBlock id="sheet-day" label="Day of the week">
              <select id="sheet-day" defaultValue="6" className={controlClass}>
                <DayOptions />
              </select>
            </FieldBlock>
            <FieldBlock id="sheet-day-disabled" label="Day of the week, disabled">
              <select id="sheet-day-disabled" defaultValue="6" disabled className={controlClass}>
                <DayOptions />
              </select>
            </FieldBlock>
            <FieldBlock id="sheet-day-invalid" label="Day of the week, invalid" error="Choose a day.">
              <select
                id="sheet-day-invalid"
                defaultValue="1"
                aria-invalid={true}
                aria-describedby="sheet-day-invalid-error"
                className={controlClass}
              >
                <DayOptions />
              </select>
            </FieldBlock>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-foreground text-base font-semibold">Results</h2>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <ResultsSample
            title="Idle"
            note="Below the large breakpoint the sentence inside stays hidden, same as the planner."
            state={IDLE_STATE}
          />
          <ResultsSample title="Loading" state={LOADING_STATE} />
          <ResultsSample
            title="Success"
            note="One Go, one Caution, one No-go, and the recommendation-unavailable note."
            state={SUCCESS_STATE}
            className="lg:col-span-2"
          />
          <ResultsSample title="No match" state={NO_MATCH_STATE} />
          <ResultsSample title="Error" state={ERROR_STATE} />
        </div>
      </section>

      <section className="space-y-2">
        <h2 className="text-foreground text-base font-semibold">Snackbar</h2>
        <p className="text-muted-foreground text-sm break-words">
          The notice is fixed to the bottom of the screen and stays up on this page.
        </p>
      </section>
      <Snackbar notice={SHEET_NOTICE} onDismiss={keepNoticeMounted} />
    </div>
  );
}
