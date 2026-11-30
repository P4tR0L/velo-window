/**
 * Path id of a saved route.
 *
 * Relative `.ts` imports only, so the check script can load this file under
 * `node --experimental-strip-types`.
 */
import { z } from "zod";

/** A uuid string. A malformed id is rejected before it reaches Postgres. */
export const savedRouteIdSchema = z.uuid();
