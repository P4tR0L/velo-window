/**
 * Body of "save a route".
 *
 * Relative `.ts` imports only, so the check script can load this file under
 * `node --experimental-strip-types`.
 */
import { z } from "zod";
import { criteriaSchema, routeSchema } from "./ride-fields.ts";

interface SavedRouteRequestOutput {
  name: string;
  /** Omitted when the rider left notes blank. */
  notes?: string;
  route: z.infer<typeof routeSchema>;
  /** Omitted when the rider did not opt in to saving criteria. */
  criteria?: z.infer<typeof criteriaSchema>;
}

export const savedRouteRequestSchema = z
  .object({
    // 60 and 500 match MAX_NAME_LENGTH and MAX_NOTES_LENGTH.
    name: z.string().trim().min(1).max(60),
    notes: z.string().trim().max(500).optional(),
    route: routeSchema,
    criteria: criteriaSchema.optional(),
  })
  .transform(
    (request): SavedRouteRequestOutput => ({
      name: request.name,
      route: request.route,
      ...(request.notes ? { notes: request.notes } : {}),
      ...(request.criteria ? { criteria: request.criteria } : {}),
    }),
  );

export type SavedRouteRequest = z.infer<typeof savedRouteRequestSchema>;
