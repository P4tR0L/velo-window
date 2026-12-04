import { cn } from "@/lib/utils";

/** One focus-visible ring for both planner "Go to sign in" links. */
export const signInLinkClass = cn("rounded-sm underline outline-none", "focus-visible:ring-2 focus-visible:ring-ring");

export const fieldLabelClass = cn("mb-1 block text-sm text-muted-foreground");
