const BELOW_LG_QUERY = "(max-width: 1023px)";
const REDUCE_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** Scrolls an element to the top of the viewport on phones, and does nothing from `lg` up. */
export function scrollIntoViewBelowLg(element: HTMLElement | null): void {
  if (element === null) return;
  if (!window.matchMedia(BELOW_LG_QUERY).matches) return;
  const behavior = window.matchMedia(REDUCE_MOTION_QUERY).matches ? "auto" : "smooth";
  element.scrollIntoView({ block: "start", behavior });
}
