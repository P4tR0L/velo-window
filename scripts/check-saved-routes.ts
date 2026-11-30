/**
 * Named-case checks for saved route validation and row mapping.
 *
 * Run with `npm run check:saved-routes`. No test runner: every case asserts with node:assert
 * and the script exits non-zero on the first failure. Nothing here touches the network or a database.
 */
import assert from "node:assert/strict";

import { distanceKm, isLegLengthAllowed, MAX_LEG_KM, MIN_LEG_KM } from "../src/lib/route/geometry.ts";
import {
  isAtRouteLimit,
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  nameKey,
  rowFromRequest,
  savedRouteFromRow,
  type SavedRouteRow,
} from "../src/lib/saved-routes/mapping.ts";
import { savedRouteIdSchema } from "../src/lib/schemas/saved-route-id.ts";
import { savedRouteRequestSchema } from "../src/lib/schemas/saved-route-request.ts";

const ROUTE_ID = "6b0e3e2a-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
const USER_ID = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const CREATED_AT = "2026-11-30T13:00:00.000Z";

const CRITERIA = {
  isoWeekday: 6,
  startHour: 9,
  endHour: 12,
  maxWindKmh: 20,
  minTempC: 10,
};

function point(latitude: number, longitude: number) {
  return { latitude, longitude };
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

const START = point(0, 0);
const TEN_KM = turnaroundNearKm(10);

interface RequestOverrides {
  name?: string;
  notes?: string;
  route?: { start: { latitude: number; longitude: number }; turnaround: { latitude: number; longitude: number } };
  criteria?: {
    isoWeekday: number;
    startHour: number;
    endHour: number;
    maxWindKmh: number;
    minTempC: number;
  };
}

function validRequest(overrides: RequestOverrides = {}) {
  return {
    name: "Saturday loop",
    route: { start: START, turnaround: TEN_KM },
    ...overrides,
  };
}

function rowWith(insert: ReturnType<typeof rowFromRequest>, createdAt: SavedRouteRow["created_at"]): SavedRouteRow {
  return {
    id: ROUTE_ID,
    user_id: USER_ID,
    created_at: createdAt,
    ...insert,
  };
}

interface Case {
  name: string;
  run: () => void;
}

const cases: Case[] = [
  {
    name: "request: valid with criteria and without criteria",
    run: () => {
      const withCriteria = savedRouteRequestSchema.parse(validRequest({ notes: "  riverside  ", criteria: CRITERIA }));
      assert.equal(withCriteria.name, "Saturday loop");
      assert.equal(withCriteria.notes, "riverside");
      assert.deepEqual(withCriteria.criteria, CRITERIA);
      assert.deepEqual(withCriteria.route, { start: START, turnaround: TEN_KM });

      const without = savedRouteRequestSchema.parse(validRequest());
      assert.equal(without.criteria, undefined);
      assert.equal("criteria" in without, false);
      assert.equal("notes" in without, false);
    },
  },
  {
    name: "name: trimmed, whitespace-only and 61 characters rejected, 60 accepted",
    run: () => {
      const trimmed = savedRouteRequestSchema.parse(validRequest({ name: "  Saturday loop  " }));
      assert.equal(trimmed.name, "Saturday loop");

      assert.equal(MAX_NAME_LENGTH, 60);
      assert.equal(savedRouteRequestSchema.safeParse(validRequest({ name: "   " })).success, false);
      assert.equal(savedRouteRequestSchema.safeParse(validRequest({ name: "\n\t " })).success, false);
      assert.equal(savedRouteRequestSchema.safeParse(validRequest({ name: "a".repeat(61) })).success, false);

      const sixty = "a".repeat(MAX_NAME_LENGTH);
      const accepted = savedRouteRequestSchema.parse(validRequest({ name: sixty }));
      assert.equal(accepted.name, sixty);
      assert.equal(
        savedRouteRequestSchema.safeParse(validRequest({ name: "a".repeat(MAX_NAME_LENGTH + 1) })).success,
        false,
      );
    },
  },
  {
    name: "notes: 500 accepted, 501 rejected, blank dropped",
    run: () => {
      assert.equal(MAX_NOTES_LENGTH, 500);
      const notes = "n".repeat(MAX_NOTES_LENGTH);
      const accepted = savedRouteRequestSchema.parse(validRequest({ notes }));
      assert.equal(accepted.notes, notes);

      assert.equal(
        savedRouteRequestSchema.safeParse(validRequest({ notes: "n".repeat(MAX_NOTES_LENGTH + 1) })).success,
        false,
      );

      for (const blank of ["   ", "\t\n "]) {
        const parsed = savedRouteRequestSchema.parse(validRequest({ notes: blank }));
        assert.equal(parsed.notes, undefined, `blank notes ${JSON.stringify(blank)}`);
        assert.equal("notes" in parsed, false, `blank notes ${JSON.stringify(blank)} still present`);
      }
    },
  },
  {
    name: "criteria: unsupported wind preset rejected, partial object rejected",
    run: () => {
      assert.equal(
        savedRouteRequestSchema.safeParse(validRequest({ criteria: { ...CRITERIA, maxWindKmh: 40 } })).success,
        false,
      );
      const partial = savedRouteRequestSchema.safeParse({
        ...validRequest(),
        criteria: { isoWeekday: 6 },
      });
      assert.equal(partial.success, false);
    },
  },
  {
    name: "criteria: endHour <= startHour rejected",
    run: () => {
      assert.equal(
        savedRouteRequestSchema.safeParse(validRequest({ criteria: { ...CRITERIA, startHour: 10, endHour: 10 } }))
          .success,
        false,
      );
      assert.equal(
        savedRouteRequestSchema.safeParse(validRequest({ criteria: { ...CRITERIA, startHour: 12, endHour: 9 } }))
          .success,
        false,
      );
    },
  },
  {
    name: "route: just under 1 km and just over 100 km rejected, boundaries accepted",
    run: () => {
      const boundaries = [MIN_LEG_KM, MAX_LEG_KM];
      const outside = [MIN_LEG_KM - 0.01, MAX_LEG_KM + 0.01];

      for (const targetKm of boundaries) {
        const turnaround = turnaroundNearKm(targetKm);
        const km = distanceKm(START, turnaround);
        assert.ok(Math.abs(km - targetKm) <= 0.001, `${targetKm} km fixture was ${km}`);
        assert.equal(isLegLengthAllowed(km), true, `${targetKm} km`);
        assert.equal(
          savedRouteRequestSchema.safeParse(validRequest({ route: { start: START, turnaround } })).success,
          true,
          `${targetKm} km`,
        );
      }

      for (const targetKm of outside) {
        const turnaround = turnaroundNearKm(targetKm);
        const km = distanceKm(START, turnaround);
        assert.ok(Math.abs(km - targetKm) <= 0.001, `${targetKm} km fixture was ${km}`);
        assert.equal(isLegLengthAllowed(km), false, `${targetKm} km`);
        assert.equal(
          savedRouteRequestSchema.safeParse(validRequest({ route: { start: START, turnaround } })).success,
          false,
          `${targetKm} km`,
        );
      }
    },
  },
  {
    name: "mapping: round-trip with criteria and with null criteria columns",
    run: () => {
      const withCriteria = savedRouteRequestSchema.parse(validRequest({ notes: "riverside", criteria: CRITERIA }));
      const inserted = rowFromRequest(withCriteria);
      const dto = savedRouteFromRow(rowWith(inserted, CREATED_AT));
      assert.equal(dto.id, ROUTE_ID);
      assert.equal(dto.name, withCriteria.name);
      assert.equal(dto.notes, "riverside");
      assert.deepEqual(dto.route, withCriteria.route);
      assert.deepEqual(dto.criteria, CRITERIA);
      assert.equal(dto.createdAt, CREATED_AT);

      const fromDate = savedRouteFromRow(rowWith(inserted, new Date(CREATED_AT)));
      assert.equal(fromDate.createdAt, CREATED_AT);

      const without = savedRouteRequestSchema.parse(validRequest());
      const insertedWithout = rowFromRequest(without);
      assert.equal(insertedWithout.notes, null);
      assert.equal(insertedWithout.iso_weekday, null);
      assert.equal(insertedWithout.start_hour, null);
      assert.equal(insertedWithout.end_hour, null);
      assert.equal(insertedWithout.max_wind_kmh, null);
      assert.equal(insertedWithout.min_temp_c, null);

      const dtoWithout = savedRouteFromRow(rowWith(insertedWithout, CREATED_AT));
      assert.equal(dtoWithout.criteria, null);
      assert.equal(dtoWithout.notes, null);
      assert.deepEqual(dtoWithout.route, without.route);
      assert.equal(dtoWithout.name, without.name);
    },
  },
  {
    name: "rowFromRequest never contains user_id",
    run: () => {
      for (const request of [
        savedRouteRequestSchema.parse(validRequest()),
        savedRouteRequestSchema.parse(validRequest({ criteria: CRITERIA })),
      ]) {
        const inserted = rowFromRequest(request);
        assert.equal("user_id" in inserted, false);
        assert.equal("id" in inserted, false);
        assert.equal("created_at" in inserted, false);
      }
    },
  },
  {
    name: 'nameKey: "Saturday loop" matches "  saturday LOOP "',
    run: () => {
      assert.equal(nameKey("Saturday loop"), nameKey("  saturday LOOP "));
      assert.equal(nameKey("Saturday loop"), "saturday loop");
    },
  },
  {
    name: "limit: 19 is under the cap, 20 is at the cap",
    run: () => {
      assert.equal(isAtRouteLimit(19), false);
      assert.equal(isAtRouteLimit(20), true);
    },
  },
  {
    name: "id: v4 uuid accepted, empty, abc, path and trailing characters rejected",
    run: () => {
      assert.equal(savedRouteIdSchema.parse(ROUTE_ID), ROUTE_ID);

      for (const bad of ["", "abc", "../x", `${ROUTE_ID}x`, `${ROUTE_ID} `]) {
        assert.equal(savedRouteIdSchema.safeParse(bad).success, false, JSON.stringify(bad));
      }
    },
  },
  {
    name: "update replaces every column",
    run: () => {
      const withNotes = rowFromRequest(
        savedRouteRequestSchema.parse(validRequest({ notes: "riverside", criteria: CRITERIA })),
      );
      const without = rowFromRequest(savedRouteRequestSchema.parse(validRequest()));

      assert.deepEqual([...Object.keys(withNotes)].sort(), [...Object.keys(without)].sort());
      assert.equal(without.notes, null);
      assert.equal(without.iso_weekday, null);
      assert.equal(without.start_hour, null);
      assert.equal(without.end_hour, null);
      assert.equal(without.max_wind_kmh, null);
      assert.equal(without.min_temp_c, null);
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
