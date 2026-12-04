import { cn } from "@/lib/utils";

export const controlBase = cn(
  "h-11 w-full min-w-0 rounded-lg border bg-transparent px-3 text-base text-foreground",
  "transition-colors focus:ring-2 focus:outline-none",
);

export function controlClass(hasError?: boolean) {
  return cn(controlBase, hasError ? "border-destructive focus:ring-destructive" : "border-input focus:ring-ring");
}

/** One focus-visible ring for both planner "Go to sign in" links. */
export const signInLinkClass = cn("rounded-sm underline outline-none", "focus-visible:ring-2 focus-visible:ring-ring");

export const fieldLabelClass = cn("mb-1 block text-sm text-muted-foreground");
