/**
 * Ride window matching on the two Europe/Warsaw daylight-saving days of 2026.
 *
 * Fall-back, 2026-10-25: the local hours run 0, 1, 2, 2, 3, 4, ... because 00:00Z and 01:00Z are both
 * local 02:00. Spring-forward, 2026-03-29: the local hours run 0, 1, 3, 4, ... because local 02:00 never
 * exists. The literal local keys come from tests/unit/local-time.test.ts and
 * tests/unit/open-meteo-samples.test.ts, where each one is tied to its UTC instant; the samples here are
 * hand-built with those keys instead of being derived through the conversion layer.
 *
 * Decision under test: the repeated local hour is ambiguous, so no offered slot starts or ends in it.
 * A slot at hour h uses the samples at h and h + 1, so with a range of 0-6 the slots at 1 (ends at the
 * repeated 02:00) and 2 (starts at it) are excluded and the expected windows are 0-1 and 3-6. Every
 * expectation is a literal derived from that rule, never from running the matcher.
 *
 * The two repeated samples carry different weather (a thunderstorm in one, clear in the other), so a
 * sample that is silently replaced by its twin changes the outcome. All dates are fixed; the real clock
 * is never read. 2026-10-25 and 2026-03-29 are both Sundays (ISO weekday 7).
 */
import assert from "node:assert/strict";
import { describe, it } from "vitest";

import { findRideWindows } from "@/lib/weather/match-windows";
import type { HourlySample, LocalNow, RideCriteria } from "@/types";

const FALL_BACK_DAY = "2026-10-25";
const SPRING_FORWARD_DAY = "2026-03-29";
const SUNDAY_ISO = 7;

const SATURDAY_BEFORE_FALL_BACK: LocalNow = { date: "2026-10-24", hour: 9, minute: 0 };
const SATURDAY_BEFORE_SPRING_FORWARD: LocalNow = { date: "2026-03-28", hour: 9, minute: 0 };

/** Local hours of 2026-10-25 in Europe/Warsaw, in time order: the 02:00 hour occurs twice. */
const FALL_BACK_HOURS = [0, 1, 2, 2, 3, 4, 5, 6, 7];
/** Position of the first and the second 02:00 sample in `FALL_BACK_HOURS`. */
const FIRST_REPEATED = 2;
const SECOND_REPEATED = 3;

/** Local hours of 2026-03-29 in Europe/Warsaw, in time order: there is no 02:00. */
const SPRING_FORWARD_HOURS = [0, 1, 3, 4, 5, 6, 7];

const THUNDERSTORM = { weatherCode: 95 };

function sample(date: string, hour: number, overrides: Partial<HourlySample> = {}): HourlySample {
  return {
    date,
    hour,
    tempC: 15,
    windKmh: 10,
    gustKmh: 20,
    weatherCode: 1,
    precipProbability: 0,
    windDirectionDeg: 270,
    ...overrides,
  };
}

/** One sample per entry of `hours`, in order; `overrides` maps the position in `hours` to per-sample values. */
function localDay(
  date: string,
  hours: readonly number[],
  overrides: Readonly<Record<number, Partial<HourlySample>>> = {},
): HourlySample[] {
  return hours.map((hour, position) => sample(date, hour, overrides[position]));
}

/** The fall-back day with its two 02:00 samples carrying different weather. */
function fallBackDay(first: Partial<HourlySample> = {}, second: Partial<HourlySample> = {}): HourlySample[] {
  return localDay(FALL_BACK_DAY, FALL_BACK_HOURS, { [FIRST_REPEATED]: first, [SECOND_REPEATED]: second });
}

function sundayCriteria(overrides: Partial<RideCriteria> = {}): RideCriteria {
  return { isoWeekday: SUNDAY_ISO, startHour: 0, endHour: 6, maxWindKmh: 25, minTempC: 10, ...overrides };
}

function searchFallBack(samples: HourlySample[], criteria: RideCriteria) {
  return findRideWindows({ samples, criteria, now: SATURDAY_BEFORE_FALL_BACK });
}

function searchSpringForward(samples: HourlySample[], criteria: RideCriteria) {
  return findRideWindows({ samples, criteria, now: SATURDAY_BEFORE_SPRING_FORWARD });
}

/** Hours (start inclusive) covered by every window, e.g. ["0-1", "3-6"]. */
function windowRanges(result: ReturnType<typeof searchFallBack>): string[] {
  return result.windows.map((window) => `${window.startHour}-${window.endHour}`);
}

describe("fall-back day 2026-10-25 (Europe/Warsaw, local 02:00 occurs twice)", () => {
  it("resolves the Sunday after a Saturday now to the fall-back day", () => {
    const result = searchFallBack(fallBackDay(), sundayCriteria());
    assert.equal(result.targetDate, FALL_BACK_DAY);
  });

  it("a thunderstorm in the first 02:00 hour never lets a window through (range 0-6)", () => {
    const result = searchFallBack(fallBackDay(THUNDERSTORM), sundayCriteria());
    assert.deepEqual(windowRanges(result), ["0-1", "3-6"]);
    assert.deepEqual(
      result.windows.map((window) => window.slots.map((slot) => slot.hour)),
      [[0], [3, 4, 5]],
    );
    assert.deepEqual(result.noMatchReasons, []);
  });

  it("a thunderstorm in the second 02:00 hour never lets a window through (range 0-6)", () => {
    const result = searchFallBack(fallBackDay({}, THUNDERSTORM), sundayCriteria());
    assert.deepEqual(windowRanges(result), ["0-1", "3-6"]);
    assert.deepEqual(
      result.windows.map((window) => window.slots.map((slot) => slot.hour)),
      [[0], [3, 4, 5]],
    );
    assert.deepEqual(result.noMatchReasons, []);
  });

  it("the repeated hour is excluded even when both of its samples are benign (range 0-6)", () => {
    const result = searchFallBack(fallBackDay(), sundayCriteria());
    assert.deepEqual(windowRanges(result), ["0-1", "3-6"]);
    assert.deepEqual(
      result.windows.map((window) => window.slots.map((slot) => slot.hour)),
      [[0], [3, 4, 5]],
    );
    assert.deepEqual(result.noMatchReasons, []);
  });

  it("input order does not decide which 02:00 sample counts", () => {
    const reversed = [...fallBackDay(THUNDERSTORM)].reverse();
    const result = searchFallBack(reversed, sundayCriteria());
    assert.deepEqual(windowRanges(result), ["0-1", "3-6"]);
  });

  it("a range that ends before the repeated hour is unaffected (range 0-1)", () => {
    const result = searchFallBack(fallBackDay(THUNDERSTORM), sundayCriteria({ endHour: 1 }));
    assert.deepEqual(windowRanges(result), ["0-1"]);
    assert.deepEqual(result.noMatchReasons, []);
  });

  it("a range that starts after the repeated hour is unaffected (range 3-6)", () => {
    const result = searchFallBack(fallBackDay(THUNDERSTORM, THUNDERSTORM), sundayCriteria({ startHour: 3 }));
    assert.deepEqual(windowRanges(result), ["3-6"]);
    assert.deepEqual(result.noMatchReasons, []);
  });

  it("a day where every slot touches the repeated hour reports a forecast gap, not a match (range 1-3)", () => {
    // Slot 1 ends at the repeated 02:00 and slot 2 starts at it: both are excluded, so nothing is evaluable.
    for (const [name, samples] of [
      ["thunderstorm in the first 02:00 hour", fallBackDay(THUNDERSTORM)],
      ["both 02:00 samples benign", fallBackDay()],
    ] as const) {
      const result = searchFallBack([...samples], sundayCriteria({ startHour: 1, endHour: 3 }));
      assert.deepEqual(result.windows, [], name);
      assert.deepEqual(result.noMatchReasons, [{ cause: "forecast-gap", slotsAffected: 2, totalSlots: 2 }], name);
    }
  });

  it("a thunderstorm in the second 02:00 hour leaves no window when every slot touches the repeated hour (range 1-3)", () => {
    const result = searchFallBack(fallBackDay({}, THUNDERSTORM), sundayCriteria({ startHour: 1, endHour: 3 }));
    assert.deepEqual(result.windows, []);
    assert.ok(result.noMatchReasons.length > 0);
  });
});

describe("spring-forward day 2026-03-29 (Europe/Warsaw, local 02:00 does not exist)", () => {
  it("excludes the nonexistent hour and nothing else (range 0-6)", () => {
    const result = searchSpringForward(localDay(SPRING_FORWARD_DAY, SPRING_FORWARD_HOURS), sundayCriteria());
    assert.equal(result.targetDate, SPRING_FORWARD_DAY);
    // Slot 1 needs the missing 02:00 as its end sample and slot 2 as its start sample; slots 0, 3, 4, 5 pass.
    assert.deepEqual(windowRanges(result), ["0-1", "3-6"]);
    assert.deepEqual(
      result.windows.map((window) => window.slots.map((slot) => slot.hour)),
      [[0], [3, 4, 5]],
    );
    assert.deepEqual(result.noMatchReasons, []);
  });

  it("a range after the nonexistent hour is unaffected (range 3-7)", () => {
    const result = searchSpringForward(
      localDay(SPRING_FORWARD_DAY, SPRING_FORWARD_HOURS),
      sundayCriteria({ startHour: 3, endHour: 7 }),
    );
    assert.deepEqual(windowRanges(result), ["3-7"]);
    assert.deepEqual(result.noMatchReasons, []);
  });

  it("a range made only of slots touching the nonexistent hour reports a forecast gap (range 1-3)", () => {
    const result = searchSpringForward(
      localDay(SPRING_FORWARD_DAY, SPRING_FORWARD_HOURS),
      sundayCriteria({ startHour: 1, endHour: 3 }),
    );
    assert.deepEqual(result.windows, []);
    assert.deepEqual(result.noMatchReasons, [{ cause: "forecast-gap", slotsAffected: 2, totalSlots: 2 }]);
  });
});
