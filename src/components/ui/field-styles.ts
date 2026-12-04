import { cn } from "@/lib/utils";

/** The one keyboard focus treatment: a `--ring` ring on `focus-visible` only. `outline-hidden` keeps the outline in forced-colors mode. */
export const focusRingClass = cn(
  "outline-hidden focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
);

/** Shared by `Input`, `Textarea` and the native planner `<select>`. */
export const controlClass = cn(
  "h-11 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-base text-foreground shadow-xs transition-[color,box-shadow]",
  "placeholder:text-muted-foreground",
  focusRingClass,
  "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
  "aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
);

/** Inline text link ("Go to sign in" on the planner). */
export const signInLinkClass = cn("rounded-sm underline", focusRingClass);

/** Text link button on the auth pages ("Sign up", "Sign in"). */
export const authLinkClass = cn(
  "inline-flex min-h-11 items-center justify-center rounded-lg px-2 text-primary underline-offset-4 hover:underline",
  focusRingClass,
);

export const fieldLabelClass = cn("mb-1 block text-sm text-muted-foreground");
