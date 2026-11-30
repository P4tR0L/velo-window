/**
 * Named-case checks for route geometry and the headwind verdict cap.
 *
 * Run with `npm run check:route`. No test runner: every case asserts with node:assert
 * and the script exits non-zero on the first failure. Nothing here touches the network.
 */
import assert from "node:assert/strict";

import {
  distanceKm,
  initialBearingDeg,
  isLegLengthAllowed,
  MAX_LEG_KM,
  MIN_LEG_KM,
} from "../src/lib/route/geometry.ts";
import {
  applyServerVerdict,
  CAUTION_HEADWIND_SHARE,
  headwindKmh,
  verdictCap,
  worseVerdict,
} from "../src/lib/route/verdict-guard.ts";
import { rideSearchRequestSchema } from "../src/lib/schemas/ride-search-request.ts";
import type { Verdict, WindowSlot } from "../src/types.ts";

const THURSDAY = "2026-11-19";

/** Head-on when the outbound bearing is 0: wind from the north. */
const LIMIT_KMH = 100;

function point(latitude: number, longitude: number) {
  return { latitude, longitude };
}

function slot(overrides: Partial<WindowSlot> = {}): WindowSlot {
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

/**
 * A turnaround due east of the equator whose distance is within 0.0005 km of `targetKm`
 * and on the same side of the 1-100 km bounds.
 */
function turnaroundNearKm(targetKm: number): { latitude: number; longitude: number } {
  const start = point(0, 0);
  const targetAllowed = isLegLengthAllowed(targetKm);
  const lowKm = targetKm - 0.0005;
  const highKm = targetKm + 0.0005;
  let low = 0;
  let high = 2;
  let longitude = 0;
  let km = 0;

  for (let step = 0; step < 80; step++) {
    longitude = (low + high) / 2;
    km = distanceKm(start, point(0, longitude));
    if (km >= lowKm && km <= highKm && isLegLengthAllowed(km) === targetAllowed) {
      return point(0, longitude);
    }
    if (km < targetKm) low = longitude;
    else high = longitude;
  }

  assert.fail(`could not build a ${targetKm} km leg (last distance ${km} km)`);
}

function requestBody(
  start: { latitude: number; longitude: number },
  turnaround: { latitude: number; longitude: number },
) {
  return {
    isoWeekday: 4,
    startHour: 8,
    endHour: 18,
    maxWindKmh: 25,
    minTempC: 10,
    route: { start, turnaround },
  };
}

function assertInRange(bearing: number): void {
  assert.ok(bearing >= 0, `bearing ${bearing} is negative`);
  assert.ok(bearing < 360, `bearing ${bearing} is not below 360`);
}

interface Case {
  name: string;
  run: () => void;
}

const cases: Case[] = [
  {
    name: "bearings: due north, east, south and west",
    run: () => {
      const origin = point(0, 0);
      const bearings = [
        initialBearingDeg(origin, point(10, 0)),
        initialBearingDeg(origin, point(0, 10)),
        initialBearingDeg(origin, point(-10, 0)),
        initialBearingDeg(origin, point(0, -10)),
      ];
      assert.deepEqual(bearings, [0, 90, 180, 270]);
      bearings.forEach(assertInRange);
    },
  },
  {
    name: "bearings: antimeridian crossing and a negative angle wrap into [0, 360)",
    run: () => {
      // 179°E to 179°W is a 2° step east across the date line, so the bearing is due east.
      // The opposite crossing is due west. A long-way longitude delta would swap them.
      const eastward = initialBearingDeg(point(0, 179), point(0, -179));
      const westward = initialBearingDeg(point(0, -179), point(0, 179));
      assert.equal(eastward, 90);
      assert.equal(westward, 270);

      // Slightly west of north. The raw atan2 is about -0.573°, which must wrap to just
      // under 360 rather than stay negative or become 360.
      const wrapped = initialBearingDeg(point(0, 0), point(1, -0.01));
      assertInRange(wrapped);
      assert.ok(Math.abs(wrapped - 359.4271194782313) < 1e-6, `wrap bearing ${wrapped}`);
    },
  },
  {
    name: "distance: London to Paris within tolerance",
    run: () => {
      // London (51.5074°N, 0.1278°W) to Paris (48.8566°N, 2.3522°E).
      // 343.556 km is the great-circle distance on a sphere of radius 6371 km.
      // ±0.01 km (~0.003%) still admits the usual mean-radius variants (~6371.0–6371.009)
      // and rejects an equatorial radius (~6378 km, about 0.38 km off here) or a
      // degrees/radians bug.
      const london = point(51.5074, -0.1278);
      const paris = point(48.8566, 2.3522);
      const km = distanceKm(london, paris);
      assert.ok(Math.abs(km - 343.556) <= 0.01, `distance ${km} km`);
    },
  },
  {
    name: "distance: identical points are exactly 0",
    run: () => {
      const here = point(51.107883, 17.038538);
      assert.equal(distanceKm(here, here), 0);
      assert.equal(distanceKm(here, point(here.latitude, here.longitude)), 0);
    },
  },
  {
    name: "leg length: 0.99 and 100.01 km are rejected, 1 and 100 are allowed",
    run: () => {
      assert.equal(MIN_LEG_KM, 1);
      assert.equal(MAX_LEG_KM, 100);
      assert.equal(isLegLengthAllowed(0.99), false);
      assert.equal(isLegLengthAllowed(1), true);
      assert.equal(isLegLengthAllowed(100), true);
      assert.equal(isLegLengthAllowed(100.01), false);
    },
  },
  {
    name: "headwind: head-on, tail-on, crosswind and unknown direction",
    run: () => {
      const speed = 20;
      assert.equal(headwindKmh(speed, 0, 0), speed, "head-on");
      // A tailwind outbound is a headwind on the return, so the worse leg is the full speed.
      assert.equal(headwindKmh(speed, 180, 0), speed, "tail-on");
      assert.ok(Math.abs(headwindKmh(speed, 90, 0)) < 1e-9, "crosswind");
      assert.ok(Math.abs(headwindKmh(speed, 270, 0)) < 1e-9, "crosswind from the west");
      assert.equal(headwindKmh(speed, null, 45), speed, "unknown direction");
      // From-angles outside 0-360 are normalised: 360° is due north, -180° is the return leg.
      assert.equal(headwindKmh(speed, 360, 0), speed, "360° is due north");
      assert.equal(headwindKmh(speed, -180, 0), speed, "a negative from-angle wraps onto the return leg");
      assert.equal(headwindKmh(speed, 90, 90), speed, "head-on along an eastbound bearing");
    },
  },
  {
    name: "cap: 74.9% of the limit is go, including a gust headwind equal to the limit",
    run: () => {
      const justUnder = 0.749 * LIMIT_KMH;
      assert.ok(justUnder < CAUTION_HEADWIND_SHARE * LIMIT_KMH);
      assert.equal(
        verdictCap([slot({ windKmh: 1, gustKmh: 1 }), slot({ windKmh: justUnder, gustKmh: LIMIT_KMH })], 0, LIMIT_KMH),
        "go",
      );
    },
  },
  {
    name: "cap: sustained headwind of exactly 75% of the limit is caution",
    run: () => {
      assert.equal(CAUTION_HEADWIND_SHARE, 0.75);
      const atShare = CAUTION_HEADWIND_SHARE * LIMIT_KMH;
      // Gust headwind equal to the limit must not escalate this to no-go.
      assert.equal(verdictCap([slot(), slot({ windKmh: atShare, gustKmh: LIMIT_KMH })], 0, LIMIT_KMH), "caution");
    },
  },
  {
    name: "cap: gust headwind equal to the limit is not no-go; just above is no-go",
    run: () => {
      assert.equal(
        verdictCap([slot({ windKmh: 10, gustKmh: LIMIT_KMH })], 0, LIMIT_KMH),
        "go",
        "gust headwind equal to the limit",
      );
      // The first slot would only be caution; the later slot's gust is just over the limit.
      assert.equal(
        verdictCap(
          [
            slot({ windKmh: CAUTION_HEADWIND_SHARE * LIMIT_KMH, gustKmh: LIMIT_KMH }),
            slot({ windKmh: 10, gustKmh: LIMIT_KMH + 0.01 }),
          ],
          0,
          LIMIT_KMH,
        ),
        "no-go",
      );
    },
  },
  {
    name: "cap: unknown direction is a full headwind, so speed at or above 75% is at least caution",
    run: () => {
      const atShare = CAUTION_HEADWIND_SHARE * LIMIT_KMH;
      assert.equal(
        verdictCap([slot({ windKmh: 0.749 * LIMIT_KMH, gustKmh: LIMIT_KMH, windDirectionDeg: null })], 0, LIMIT_KMH),
        "go",
        "unknown direction below 75% stays go",
      );
      assert.equal(
        verdictCap(
          [slot({ windKmh: 1, gustKmh: 1 }), slot({ windKmh: atShare, gustKmh: LIMIT_KMH, windDirectionDeg: null })],
          0,
          LIMIT_KMH,
        ),
        "caution",
        "unknown direction at 75%",
      );
      assert.equal(
        verdictCap([slot({ windKmh: LIMIT_KMH, gustKmh: LIMIT_KMH, windDirectionDeg: null })], 0, LIMIT_KMH),
        "caution",
        "unknown direction at the limit, gust not strictly over",
      );
    },
  },
  {
    name: "worseVerdict: go < caution < no-go",
    run: () => {
      const pairs: readonly (readonly [Verdict, Verdict, Verdict])[] = [
        ["go", "go", "go"],
        ["go", "caution", "caution"],
        ["caution", "go", "caution"],
        ["caution", "caution", "caution"],
        ["go", "no-go", "no-go"],
        ["no-go", "go", "no-go"],
        ["caution", "no-go", "no-go"],
        ["no-go", "caution", "no-go"],
        ["no-go", "no-go", "no-go"],
      ];
      for (const [a, b, expected] of pairs) {
        assert.equal(worseVerdict(a, b), expected, `worse(${a}, ${b})`);
      }
    },
  },
  {
    name: "request schema: accepts 1 km and 100 km, rejects 0.99 km, 100.01 km and identical points",
    run: () => {
      for (const targetKm of [1, 100]) {
        const turnaround = turnaroundNearKm(targetKm);
        const km = distanceKm(point(0, 0), turnaround);
        assert.ok(Math.abs(km - targetKm) <= 0.001, `${targetKm} km fixture was ${km}`);
        assert.equal(
          rideSearchRequestSchema.safeParse(requestBody(point(0, 0), turnaround)).success,
          true,
          `${targetKm} km`,
        );
      }
      for (const targetKm of [0.99, 100.01]) {
        const turnaround = turnaroundNearKm(targetKm);
        const km = distanceKm(point(0, 0), turnaround);
        assert.ok(Math.abs(km - targetKm) <= 0.001, `${targetKm} km fixture was ${km}`);
        assert.equal(
          rideSearchRequestSchema.safeParse(requestBody(point(0, 0), turnaround)).success,
          false,
          `${targetKm} km`,
        );
      }
      const same = point(52.23, 21.01);
      assert.equal(
        rideSearchRequestSchema.safeParse(requestBody(same, point(same.latitude, same.longitude))).success,
        false,
      );
    },
  },
  {
    name: "applyServerVerdict: AI go is capped down, AI no-go is never improved, equal verdicts are not adjusted",
    run: () => {
      const cautionSlots = [slot({ windKmh: CAUTION_HEADWIND_SHARE * LIMIT_KMH, gustKmh: LIMIT_KMH })];
      const cautioned = applyServerVerdict("go", cautionSlots, 0, LIMIT_KMH);
      assert.equal(cautioned.verdict, "caution");
      assert.equal(cautioned.verdictAdjusted, true);

      const noGoSlots = [slot({ windKmh: 10, gustKmh: LIMIT_KMH + 0.01 })];
      const blocked = applyServerVerdict("go", noGoSlots, 0, LIMIT_KMH);
      assert.equal(blocked.verdict, "no-go");
      assert.equal(blocked.verdictAdjusted, true);

      const goSlots = [slot({ windKmh: 1, gustKmh: 1 })];
      const kept = applyServerVerdict("no-go", goSlots, 0, LIMIT_KMH);
      assert.equal(kept.verdict, "no-go");
      assert.equal(kept.verdictAdjusted, false);

      assert.deepEqual(applyServerVerdict("go", goSlots, 0, LIMIT_KMH), { verdict: "go", verdictAdjusted: false });
      assert.deepEqual(applyServerVerdict("caution", cautionSlots, 0, LIMIT_KMH), {
        verdict: "caution",
        verdictAdjusted: false,
      });
      assert.deepEqual(applyServerVerdict("no-go", noGoSlots, 0, LIMIT_KMH), {
        verdict: "no-go",
        verdictAdjusted: false,
      });
    },
  },
];

function runAll(): void {
  let passed = 0;

  for (const { name, run } of cases) {
    try {
      run();
    } catch (error) {
      const detail = error instanceof Error ? (error.stack ?? error.message) : String(error);
      process.stderr.write(`FAIL ${name}\n${detail}\n`);
      process.stderr.write(`${passed} of ${cases.length} cases passed before the first failure\n`);
      process.exitCode = 1;
      return;
    }
    passed++;
    process.stdout.write(`ok   ${name}\n`);
  }

  process.stdout.write(`\n${passed} of ${cases.length} cases passed\n`);
}

runAll();
