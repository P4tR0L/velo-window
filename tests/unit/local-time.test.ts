/**
 * Conversion of an instant to the local date, hour and minute of a forecast time zone.
 * Every expectation is a literal written next to the UTC instant it belongs to, with a comment
 * naming where that literal comes from. None is computed with `Intl` inside the test.
 *
 * Independent source: every literal below (Warsaw fall-back and spring-forward rows, Kolkata
 * half-hour rows, Lagos and the other rows) was cross-checked on 2026-12-04 against .NET
 * `System.TimeZoneInfo.ConvertTimeFromUtc`, which reads the Windows time zone database and not the
 * ICU data behind `Intl`. Zone ids: "Central European Standard Time", "India Standard Time",
 * "W. Central Africa Standard Time". All matched.
 */
import assert from "node:assert/strict";
import { describe, it } from "vitest";

import { toLocalDateTime } from "@/lib/weather/local-time";

interface LocalTimeRow {
  name: string;
  instantUtc: number;
  timezone: string;
  expected: { date: string; hour: number; minute: number };
}

const rows: LocalTimeRow[] = [
  // Warsaw leaves CEST (UTC+2) at 01:00Z on 2026-10-25, when clocks go 03:00 → 02:00, so 00:00Z is the first local 02:00
  {
    name: "Warsaw fall-back 2026-10-25T00:00Z is the first local 02:00",
    instantUtc: Date.UTC(2026, 9, 25, 0, 0),
    timezone: "Europe/Warsaw",
    expected: { date: "2026-10-25", hour: 2, minute: 0 },
  },
  // Same transition: at 01:00Z the offset is already CET (UTC+1), so local time is the repeated 02:00
  {
    name: "Warsaw fall-back 2026-10-25T01:00Z is the repeated local 02:00",
    instantUtc: Date.UTC(2026, 9, 25, 1, 0),
    timezone: "Europe/Warsaw",
    expected: { date: "2026-10-25", hour: 2, minute: 0 },
  },
  // CET (UTC+1) holds from 01:00Z, so 02:00Z is 03:00 local
  {
    name: "Warsaw fall-back 2026-10-25T02:00Z is local 03:00",
    instantUtc: Date.UTC(2026, 9, 25, 2, 0),
    timezone: "Europe/Warsaw",
    expected: { date: "2026-10-25", hour: 3, minute: 0 },
  },
  // Warsaw enters CEST at 01:00Z on 2026-03-29, when clocks go 02:00 → 03:00; before that CET (UTC+1) applies, so 00:00Z is 01:00
  {
    name: "Warsaw spring-forward 2026-03-29T00:00Z is local 01:00",
    instantUtc: Date.UTC(2026, 2, 29, 0, 0),
    timezone: "Europe/Warsaw",
    expected: { date: "2026-03-29", hour: 1, minute: 0 },
  },
  // IANA tzdata: at 01:00Z the offset becomes CEST (UTC+2), so local 02:00 never exists and the next hour is 03:00
  {
    name: "Warsaw spring-forward 2026-03-29T01:00Z skips to local 03:00",
    instantUtc: Date.UTC(2026, 2, 29, 1, 0),
    timezone: "Europe/Warsaw",
    expected: { date: "2026-03-29", hour: 3, minute: 0 },
  },
  // Ordinary CEST (UTC+2) in July with a non-zero minute: 10:45Z + 2h = 12:45
  {
    name: "Warsaw summer 2026-07-01T10:45Z keeps its minutes",
    instantUtc: Date.UTC(2026, 6, 1, 10, 45),
    timezone: "Europe/Warsaw",
    expected: { date: "2026-07-01", hour: 12, minute: 45 },
  },
  // Asia/Kolkata is UTC+05:30 all year (no DST): 10:00Z + 5h30 = 15:30
  {
    name: "Kolkata half-hour offset keeps the 30 minutes",
    instantUtc: Date.UTC(2026, 5, 15, 10, 0),
    timezone: "Asia/Kolkata",
    expected: { date: "2026-06-15", hour: 15, minute: 30 },
  },
  // Asia/Kolkata UTC+05:30: 19:00Z + 5h30 = 00:30 on the next calendar day
  {
    name: "Kolkata 2026-06-15T19:00Z rolls over to 00:30 on the 16th",
    instantUtc: Date.UTC(2026, 5, 15, 19, 0),
    timezone: "Asia/Kolkata",
    expected: { date: "2026-06-16", hour: 0, minute: 30 },
  },
  // Africa/Lagos is UTC+1 all year (no DST): 23:00Z on the 10th is local midnight, which must be hour 0, never 24
  {
    name: "Lagos 2026-01-10T23:00Z is hour 0 of the next day, never 24",
    instantUtc: Date.UTC(2026, 0, 10, 23, 0),
    timezone: "Africa/Lagos",
    expected: { date: "2026-01-11", hour: 0, minute: 0 },
  },
  // Africa/Lagos UTC+1 in July as well as January (no DST): 12:34Z + 1h = 13:34
  {
    name: "Lagos has no summer shift: 2026-07-01T12:34Z is 13:34",
    instantUtc: Date.UTC(2026, 6, 1, 12, 34),
    timezone: "Africa/Lagos",
    expected: { date: "2026-07-01", hour: 13, minute: 34 },
  },
  // UTC is offset zero by definition: the instant's own fields are the local fields
  {
    name: "UTC returns the instant's own fields",
    instantUtc: Date.UTC(2026, 11, 31, 23, 59),
    timezone: "UTC",
    expected: { date: "2026-12-31", hour: 23, minute: 59 },
  },
];

describe("toLocalDateTime", () => {
  it.each(rows)("$name", (row) => {
    assert.deepEqual(toLocalDateTime(row.instantUtc, row.timezone), row.expected);
  });

  // `Intl.DateTimeFormat` rejects a time zone name that is not in the IANA database
  it("throws a RangeError for an unknown time zone name", () => {
    assert.throws(() => toLocalDateTime(0, "Not/AZone"), RangeError);
  });
});
