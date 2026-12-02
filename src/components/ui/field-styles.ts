import { cn } from "@/lib/utils";

export const controlBase = cn(
  "h-11 w-full min-w-0 rounded-lg border bg-transparent px-3 text-base text-on-surface",
  "transition-colors focus:ring-2 focus:outline-none",
);

export function controlClass(hasError?: boolean) {
  return cn(controlBase, hasError ? "border-destructive focus:ring-destructive" : "border-outline focus:ring-ring");
}

export const actionButtonClass = cn(
  "inline-flex h-11 shrink-0 items-center justify-center rounded-lg border border-outline bg-transparent px-3 text-sm whitespace-nowrap text-on-surface",
  "transition-colors hover:bg-surface-container-high focus:ring-2 focus:ring-ring focus:outline-none",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

export const iconButtonClass = cn(
  "inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-transparent text-on-surface-variant",
  "transition-colors hover:bg-surface-container-high focus:ring-2 focus:ring-ring focus:outline-none",
  "disabled:cursor-not-allowed disabled:opacity-50",
);

export const fieldLabelClass = cn("mb-1 block text-sm text-on-surface-variant");
