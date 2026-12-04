/**
 * Independent oracles for the headwind cap and the server verdict.
 * Expectations are literal km/h: speed × |cos(windFrom − bearing)|, an unknown direction is the
 * full speed, and a tailwind outbound is a headwind on the return leg. Gust headwind strictly
 * above the rider's limit is no-go; sustained headwind of at least 18.75 (75% of 25) is caution.
 */
import assert from "node:assert/strict";
import { describe, it } from "vitest";

import { applyServerVerdict, verdictCap } from "@/lib/route/verdict-guard";
import type { Verdict, WindowSlot } from "@/types";

const THURSDAY = "2026-11-19";

function slot(overrides: Partial<WindowSlot>): WindowSlot {
  return {
    date: THURSDAY,
    hour: 9,
    tempC: 14,
    windKmh: 10,
    gustKmh: 20,
    precipProbability: 0,
    windDirectionDeg: 0,
    ...overrides,
  };
}

interface GuardRow {
  name: string;
  bearing: number;
  windFrom: number | null;
  sustained: number;
  gust: number;
  limit: number;
  aiVerdict: Verdict;
  expected: Verdict;
  adjusted: boolean;
}

const rows: GuardRow[] = [
  // 10 km/h from the north on a northbound leg, gust exactly 25, limit 25 → not strictly over → go
  {
    name: "gust exactly 25 head-on stays go",
    bearing: 0,
    windFrom: 0,
    sustained: 10,
    gust: 25,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // 10 km/h from the north, gust 25.5, limit 25 → headwind 25.5 is strictly over the limit → no-go
  {
    name: "gust 25.5 just over 25 head-on lowers go to no-go",
    bearing: 0,
    windFrom: 0,
    sustained: 10,
    gust: 25.5,
    limit: 25,
    aiVerdict: "go",
    expected: "no-go",
    adjusted: true,
  },
  // Same north wind, gust 25.5: model caution is better than no-go, so the cap lowers it
  {
    name: "gust 25.5 head-on lowers caution to no-go",
    bearing: 0,
    windFrom: 0,
    sustained: 10,
    gust: 25.5,
    limit: 25,
    aiVerdict: "caution",
    expected: "no-go",
    adjusted: true,
  },
  // Same north wind, gust 25.5: the model already says no-go, so the result is not adjusted
  {
    name: "model no-go is unchanged when gust 25.5 is already no-go",
    bearing: 0,
    windFrom: 0,
    sustained: 10,
    gust: 25.5,
    limit: 25,
    aiVerdict: "no-go",
    expected: "no-go",
    adjusted: false,
  },
  // 18.75 km/h from the north, gust 20, limit 25 → exactly 75% of the limit → caution
  {
    name: "sustained 18.75 head-on lowers go to caution",
    bearing: 0,
    windFrom: 0,
    sustained: 18.75,
    gust: 20,
    limit: 25,
    aiVerdict: "go",
    expected: "caution",
    adjusted: true,
  },
  // Same 18.75 km/h from the north: the model already says caution, so nothing is adjusted
  {
    name: "model caution is unchanged at sustained 18.75",
    bearing: 0,
    windFrom: 0,
    sustained: 18.75,
    gust: 20,
    limit: 25,
    aiVerdict: "caution",
    expected: "caution",
    adjusted: false,
  },
  // 18.5 km/h from the north, gust 20, limit 25 → 0.25 under 75% of 25 → go
  {
    name: "sustained 18.5 just under 18.75 head-on stays go",
    bearing: 0,
    windFrom: 0,
    sustained: 18.5,
    gust: 20,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // Gust 25 from the south on a northbound leg → full return-leg headwind equal to the limit → go
  {
    name: "return-leg gust exactly 25 stays go",
    bearing: 0,
    windFrom: 180,
    sustained: 10,
    gust: 25,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // Gust 25.5 from the south on a northbound leg → full return-leg headwind strictly over 25 → no-go
  {
    name: "return-leg gust 25.5 lowers go to no-go",
    bearing: 0,
    windFrom: 180,
    sustained: 10,
    gust: 25.5,
    limit: 25,
    aiVerdict: "go",
    expected: "no-go",
    adjusted: true,
  },
  // 18.75 km/h from the south on a northbound leg, gust 20 → full return headwind, exactly 75% → caution
  {
    name: "return-leg sustained 18.75 lowers go to caution",
    bearing: 0,
    windFrom: 180,
    sustained: 18.75,
    gust: 20,
    limit: 25,
    aiVerdict: "go",
    expected: "caution",
    adjusted: true,
  },
  // 20 km/h from the south on a northbound leg, gust 22, limit 25 → full return headwind, 80% → caution
  {
    name: "return-leg sustained 20 lowers go to caution",
    bearing: 0,
    windFrom: 180,
    sustained: 20,
    gust: 22,
    limit: 25,
    aiVerdict: "go",
    expected: "caution",
    adjusted: true,
  },
  // 24 km/h from 60° on an eastbound leg, gust 27, limit 25 → about 20.8 is caution; gust projects under 25
  {
    name: "eastbound wind from 60 sustained 24 with gust 27 lowers go to caution",
    bearing: 90,
    windFrom: 60,
    sustained: 24,
    gust: 27,
    limit: 25,
    aiVerdict: "go",
    expected: "caution",
    adjusted: true,
  },
  // 20 km/h from 60° on an eastbound leg, limit 25 → about 17.3, more than 1 under 18.75 → go
  {
    name: "eastbound wind from 60 at 20 km/h stays go",
    bearing: 90,
    windFrom: 60,
    sustained: 20,
    gust: 20,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // Gust 32 from 60° on an eastbound leg, sustained 15, limit 25 → about 27.7, more than 1 over 25 → no-go
  {
    name: "eastbound wind from 60 gust 32 lowers go to no-go",
    bearing: 90,
    windFrom: 60,
    sustained: 15,
    gust: 32,
    limit: 25,
    aiVerdict: "go",
    expected: "no-go",
    adjusted: true,
  },
  // 20 km/h from the west on an eastbound leg, gust 22, limit 25 → outbound tailwind, full return 20 → caution
  {
    name: "eastbound wind from 270 at 20 km/h lowers go to caution",
    bearing: 90,
    windFrom: 270,
    sustained: 20,
    gust: 22,
    limit: 25,
    aiVerdict: "go",
    expected: "caution",
    adjusted: true,
  },
  // Gust 27 from the west on an eastbound leg, sustained 10, limit 25 → return-leg gust is the full 27 → no-go
  {
    name: "eastbound wind from 270 gust 27 lowers caution to no-go",
    bearing: 90,
    windFrom: 270,
    sustained: 10,
    gust: 27,
    limit: 25,
    aiVerdict: "caution",
    expected: "no-go",
    adjusted: true,
  },
  // 10 km/h from the west on an eastbound leg, gust 16, limit 25 → full return wind under 18.75 → go
  {
    name: "eastbound wind from 270 at 10 km/h stays go",
    bearing: 90,
    windFrom: 270,
    sustained: 10,
    gust: 16,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // 50 km/h gust from the east on a northbound leg, limit 25 → along-track component about 0 → stays go
  {
    name: "crosswind gust 50 on a northbound leg stays go",
    bearing: 0,
    windFrom: 90,
    sustained: 40,
    gust: 50,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // Direction unknown, 20 km/h sustained and gust 22, limit 25 → full speed is 80% of the limit → caution
  {
    name: "unknown direction at 20 km/h lowers go to caution",
    bearing: 90,
    windFrom: null,
    sustained: 20,
    gust: 22,
    limit: 25,
    aiVerdict: "go",
    expected: "caution",
    adjusted: true,
  },
  // Direction unknown, gust 27 and sustained 10, limit 25 → the full gust is strictly over 25 → no-go
  {
    name: "unknown direction gust 27 lowers go to no-go",
    bearing: 90,
    windFrom: null,
    sustained: 10,
    gust: 27,
    limit: 25,
    aiVerdict: "go",
    expected: "no-go",
    adjusted: true,
  },
  // Direction unknown, sustained 10 and gust 20, limit 25 → full speed under 18.75 and gust under 25 → go
  {
    name: "unknown direction at 10 km/h stays go",
    bearing: 45,
    windFrom: null,
    sustained: 10,
    gust: 20,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // 10 km/h from the north, gust 10, limit 25 → sustained and gust both under the lines → go
  {
    name: "head-on 10 km/h under both lines stays go",
    bearing: 0,
    windFrom: 0,
    sustained: 10,
    gust: 10,
    limit: 25,
    aiVerdict: "go",
    expected: "go",
    adjusted: false,
  },
  // Same 10 km/h from the north: the cap would be go, and a model no-go is not improved
  {
    name: "model no-go stays no-go when head-on 10 km/h would be go",
    bearing: 0,
    windFrom: 0,
    sustained: 10,
    gust: 10,
    limit: 25,
    aiVerdict: "no-go",
    expected: "no-go",
    adjusted: false,
  },
  // Same 10 km/h from the north: the cap would be go, and a model caution is not improved
  {
    name: "model caution stays caution when head-on 10 km/h would be go",
    bearing: 0,
    windFrom: 0,
    sustained: 10,
    gust: 10,
    limit: 25,
    aiVerdict: "caution",
    expected: "caution",
    adjusted: false,
  },
];

describe("headwind verdict cap", () => {
  it.each(rows)("$name", (row) => {
    const slots = [
      slot({
        windKmh: row.sustained,
        gustKmh: row.gust,
        windDirectionDeg: row.windFrom,
      }),
    ];

    assert.deepEqual(applyServerVerdict(row.aiVerdict, slots, row.bearing, row.limit), {
      verdict: row.expected,
      verdictAdjusted: row.adjusted,
    });

    // The model said go, or the cap lowered it, so the cap's own verdict is that same literal.
    if (row.aiVerdict === "go" || row.adjusted) {
      assert.equal(verdictCap(slots, row.bearing, row.limit), row.expected);
    }
  });
});
