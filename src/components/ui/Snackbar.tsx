import { useEffect, useRef, type FocusEvent, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

const DISMISS_MS = 5000;

export interface SnackbarNotice {
  key: number;
  text: string;
}

interface SnackbarProps {
  notice: SnackbarNotice | null;
  onDismiss: () => void;
}

interface DismissClock {
  timeout: ReturnType<typeof setTimeout> | null;
  deadline: number | null;
  remaining: number | null;
}

function clearDismissTimer(clock: DismissClock) {
  if (clock.timeout !== null) {
    clearTimeout(clock.timeout);
    clock.timeout = null;
  }
}

function startDismissTimer(
  clock: DismissClock,
  mounted: { current: boolean },
  onDismiss: { current: () => void },
  ms: number,
) {
  clearDismissTimer(clock);
  clock.remaining = null;
  clock.deadline = Date.now() + ms;
  clock.timeout = setTimeout(() => {
    clock.timeout = null;
    clock.deadline = null;
    clock.remaining = null;
    if (!mounted.current) return;
    onDismiss.current();
  }, ms);
}

function pauseDismissTimer(clock: DismissClock) {
  if (clock.deadline === null) return;
  const remaining = Math.max(0, clock.deadline - Date.now());
  clearDismissTimer(clock);
  clock.deadline = null;
  clock.remaining = remaining;
}

function resumeDismissTimer(
  clock: DismissClock,
  mounted: { current: boolean },
  onDismiss: { current: () => void },
  hovering: { current: boolean },
  focused: { current: boolean },
) {
  if (!mounted.current || hovering.current || focused.current) return;
  if (clock.remaining === null) return;
  const remaining = clock.remaining;
  if (remaining <= 0) {
    clock.remaining = null;
    onDismiss.current();
    return;
  }
  startDismissTimer(clock, mounted, onDismiss, remaining);
}

export function Snackbar({ notice, onDismiss }: SnackbarProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const onDismissRef = useRef(onDismiss);
  const mountedRef = useRef(true);
  const hoveringRef = useRef(false);
  const focusedRef = useRef(false);
  const clockRef = useRef<DismissClock>({ timeout: null, deadline: null, remaining: null });
  const noticeKey = notice?.key ?? null;

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    mountedRef.current = true;
    const clock = clockRef.current;
    return () => {
      mountedRef.current = false;
      clearDismissTimer(clock);
    };
  }, []);

  useEffect(() => {
    const clock = clockRef.current;
    if (noticeKey === null) {
      clearDismissTimer(clock);
      clock.deadline = null;
      clock.remaining = null;
      hoveringRef.current = false;
      focusedRef.current = false;
      return () => {
        clearDismissTimer(clock);
      };
    }

    const card = cardRef.current;
    const pointerOver = card?.matches(":hover") ?? false;
    const focusInside = card?.contains(document.activeElement) ?? false;
    hoveringRef.current = pointerOver;
    focusedRef.current = focusInside;

    if (pointerOver || focusInside) {
      clearDismissTimer(clock);
      clock.deadline = null;
      clock.remaining = DISMISS_MS;
    } else {
      startDismissTimer(clock, mountedRef, onDismissRef, DISMISS_MS);
    }

    return () => {
      clearDismissTimer(clock);
    };
  }, [noticeKey]);

  function handlePointerEnter() {
    hoveringRef.current = true;
    pauseDismissTimer(clockRef.current);
  }

  function handlePointerLeave(event: PointerEvent<HTMLDivElement>) {
    if (event.currentTarget !== cardRef.current) return;
    hoveringRef.current = false;
    if (!event.currentTarget.isConnected) return;
    resumeDismissTimer(clockRef.current, mountedRef, onDismissRef, hoveringRef, focusedRef);
  }

  function handleFocus() {
    focusedRef.current = true;
    pauseDismissTimer(clockRef.current);
  }

  function handleBlur(event: FocusEvent<HTMLDivElement>) {
    if (event.currentTarget !== cardRef.current) return;
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    focusedRef.current = false;
    if (!event.currentTarget.isConnected) return;
    resumeDismissTimer(clockRef.current, mountedRef, onDismissRef, hoveringRef, focusedRef);
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className={cn(
        "pointer-events-none fixed inset-x-4 bottom-0 z-50 pb-[env(safe-area-inset-bottom)]",
        "sm:inset-x-0 sm:mx-auto sm:w-full sm:max-w-md",
      )}
    >
      {notice !== null && (
        <div
          key={notice.key}
          ref={cardRef}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          onFocus={handleFocus}
          onBlur={handleBlur}
          className={cn(
            "border-outline-variant bg-surface-container-high text-on-surface pointer-events-auto flex min-w-0 items-center justify-between gap-2 rounded-lg border py-1 pr-2 pl-4",
            "motion-safe:animate-in motion-safe:fade-in motion-safe:fill-mode-both motion-safe:slide-in-from-bottom",
          )}
        >
          <p className={cn("min-w-0 py-2 text-sm break-words")}>{notice.text}</p>
          <button
            type="button"
            onClick={onDismiss}
            className={cn(
              "text-primary inline-flex h-11 shrink-0 items-center justify-center rounded-lg bg-transparent px-3 text-sm font-medium whitespace-nowrap",
              "focus:ring-ring focus:ring-2 focus:outline-none",
            )}
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
