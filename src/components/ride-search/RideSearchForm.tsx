import React, { useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RideSearchInput } from "@/components/hooks/useRideWindowSearch";
import { formatHour } from "@/components/ride-search/format";
import { RoutePicker, type RoutePickerValue } from "@/components/ride-search/RoutePicker";
import { MIN_TEMP_OPTIONS_C, WIND_LIMIT_OPTIONS_KMH } from "@/lib/ride-criteria";
import { routeProblem } from "@/lib/route/validate-route";
import { cn } from "@/lib/utils";
import type { RideCriteria } from "@/types";

interface Option {
  value: number;
  label: string;
}

const WEEKDAY_OPTIONS: Option[] = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map(
  (label, index) => ({ value: index + 1, label }),
);
const START_HOUR_OPTIONS: Option[] = Array.from({ length: 24 }, (_, hour) => ({
  value: hour,
  label: formatHour(hour),
}));
const END_HOUR_OPTIONS: Option[] = Array.from({ length: 24 }, (_, index) => ({
  value: index + 1,
  label: formatHour(index + 1),
}));
const WIND_OPTIONS: Option[] = WIND_LIMIT_OPTIONS_KMH.map((value) => ({ value, label: `${value} km/h` }));
const TEMP_OPTIONS: Option[] = MIN_TEMP_OPTIONS_C.map((value) => ({ value, label: `${value} °C` }));

const controlBase =
  "h-11 w-full min-w-0 rounded-lg border bg-white/10 px-3 text-base text-white transition-colors focus:ring-2 focus:outline-none";

function controlClass(hasError?: boolean) {
  return cn(controlBase, hasError ? "border-red-400/60 focus:ring-red-400" : "border-white/20 focus:ring-purple-400");
}

/** Tied to the fit request that was current when the rider submitted, so a loaded route hides a stale message. */
interface FitTaggedError {
  fitRequest: number;
  message: string;
}

function messageForFit(error: FitTaggedError | null, fitRequest: number): string | null {
  if (error?.fitRequest !== fitRequest) return null;
  return error.message;
}

interface SelectFieldProps {
  id: string;
  label: string;
  value: number;
  options: Option[];
  onChange: (value: number) => void;
  error?: string;
}

function SelectField({ id, label, value, options, onChange, error }: SelectFieldProps) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm text-blue-100/80">
        {label}
      </label>
      <select
        id={id}
        name={id}
        value={value}
        onChange={(e) => {
          onChange(Number(e.target.value));
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        className={cn(controlClass(Boolean(error)), "scheme-dark")}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} className="bg-slate-900 text-white">
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={`${id}-error`} className="mt-1 text-xs break-words text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}

interface Props {
  busyLabel: string | null;
  onSearch: (input: RideSearchInput) => void;
  criteria: RideCriteria;
  onCriteriaChange: (criteria: RideCriteria) => void;
  route: RoutePickerValue;
  onRouteChange: (route: RoutePickerValue) => void;
  fitRequest: number;
}

export function RideSearchForm({
  busyLabel,
  onSearch,
  criteria,
  onCriteriaChange,
  route,
  onRouteChange,
  fitRequest,
}: Props) {
  const [rangeError, setRangeError] = useState<FitTaggedError | null>(null);
  const [routeError, setRouteError] = useState<FitTaggedError | null>(null);
  const shownRangeError = messageForFit(rangeError, fitRequest);
  const shownRouteError = messageForFit(routeError, fitRequest);

  function update<K extends keyof RideCriteria>(key: K, value: RideCriteria[K]) {
    onCriteriaChange({ ...criteria, [key]: value });
    if (key === "startHour" || key === "endHour") setRangeError(null);
  }

  function handleRouteChange(next: RoutePickerValue) {
    onRouteChange(next);
    setRouteError(null);
  }

  function handleSubmit(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (criteria.endHour <= criteria.startHour) {
      setRangeError({ fitRequest, message: "End hour must be later than the start hour." });
      return;
    }
    setRangeError(null);

    const problem = routeProblem(route);
    if (problem !== null) {
      setRouteError({ fitRequest, message: problem });
      return;
    }
    if (route.start === null || route.turnaround === null) return;

    setRouteError(null);
    onSearch({ criteria, route: { start: route.start, turnaround: route.turnaround } });
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      <SelectField
        id="weekday"
        label="Day of the week"
        value={criteria.isoWeekday}
        options={WEEKDAY_OPTIONS}
        onChange={(v) => {
          update("isoWeekday", v);
        }}
      />

      <div className="grid grid-cols-2 gap-3">
        <SelectField
          id="start-hour"
          label="From"
          value={criteria.startHour}
          options={START_HOUR_OPTIONS}
          onChange={(v) => {
            update("startHour", v);
          }}
        />
        <SelectField
          id="end-hour"
          label="Until"
          value={criteria.endHour}
          options={END_HOUR_OPTIONS}
          onChange={(v) => {
            update("endHour", v);
          }}
          error={shownRangeError ?? undefined}
        />
      </div>
      <p className="-mt-2 text-xs text-blue-100/60">Times are local to the searched place.</p>

      <div className="grid grid-cols-2 gap-3">
        <SelectField
          id="max-wind"
          label="Max wind (km/h)"
          value={criteria.maxWindKmh}
          options={WIND_OPTIONS}
          onChange={(v) => {
            update("maxWindKmh", v);
          }}
        />
        <SelectField
          id="min-temp"
          label="Min temperature (°C)"
          value={criteria.minTempC}
          options={TEMP_OPTIONS}
          onChange={(v) => {
            update("minTempC", v);
          }}
        />
      </div>

      <RoutePicker
        value={route}
        onChange={handleRouteChange}
        error={shownRouteError ?? undefined}
        fitRequest={fitRequest}
      />

      <Button
        type="submit"
        disabled={busyLabel !== null}
        className="h-11 w-full rounded-lg bg-purple-600 px-4 font-medium text-white transition-colors hover:bg-purple-500"
      >
        {busyLabel ? (
          <span className="flex items-center gap-2">
            <span className="size-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
            {busyLabel}
          </span>
        ) : (
          <span className="flex items-center gap-2">
            <Search className="size-4" />
            Find ride windows
          </span>
        )}
      </Button>
    </form>
  );
}
