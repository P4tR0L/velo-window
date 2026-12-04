# Planner UI tokens

Value deposit for `planner-ui-contract`. `.dark` is the only theme. Material names are removed.

## Mapping

Values unchanged, except the accepted deltas listed under "Accepted deviations" below.

| Old class                                        | New class                                                                                       | `.dark` value                       |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------- |
| `bg-surface`                                     | `bg-background`                                                                                 | `#141218`                           |
| `text-on-surface`                                | `text-foreground`                                                                               | `#e6e0e9`                           |
| `text-on-surface-variant`                        | `text-muted-foreground`                                                                         | `#cac4d0`                           |
| `bg-surface-container`                           | `bg-card`                                                                                       | `#211f26`                           |
| `bg-surface-container-high`                      | `bg-muted` (inset: map frame, window cards); `bg-popover` (Snackbar); `hover:bg-accent` (hover) | `#2b2930`                           |
| `border-outline`                                 | `border-input`                                                                                  | `#948f99`                           |
| `border-outline-variant`                         | `border-border`                                                                                 | `#49454f`                           |
| `bg-primary-container text-on-primary-container` | `bg-secondary text-secondary-foreground`                                                        | `#4f378b` / `#eaddff`               |
| `bg-success-container text-on-success-container` | `bg-success/20 text-success`                                                                    | `--success: #9df7b5`                |
| `bg-warning-container text-on-warning-container` | `bg-warning/20 text-warning`                                                                    | `--warning: #ffdea6`                |
| `bg-error-container text-on-error-container`     | `bg-destructive/20 text-destructive`                                                            | `--destructive: #f2b8b5`            |
| `text-surface` on `bg-destructive`               | `text-destructive-foreground`                                                                   | `--destructive-foreground: #601410` |

## `.dark` custom properties

Full list in `src/styles/global.css`. Material names are removed. `--background`, `--foreground`, `--card`, `--border`, `--input`, and `--muted-foreground` are literals.

```css
.dark {
  --background: #141218;
  --foreground: #e6e0e9;
  --card: #211f26;
  --card-foreground: #e6e0e9;
  --popover: #2b2930;
  --popover-foreground: #e6e0e9;
  --primary: #d0bcff;
  --primary-foreground: #381e72;
  --secondary: #4f378b;
  --secondary-foreground: #eaddff;
  --muted: #2b2930;
  --muted-foreground: #cac4d0;
  --accent: #2b2930;
  --accent-foreground: #e6e0e9;
  --destructive: #f2b8b5;
  --destructive-foreground: #601410;
  --success: #9df7b5;
  --warning: #ffdea6;
  --border: #49454f;
  --input: #948f99;
  --ring: #d0bcff;
  --chart-1: oklch(0.488 0.243 264.376);
  --chart-2: oklch(0.696 0.17 162.48);
  --chart-3: oklch(0.769 0.188 70.08);
  --chart-4: oklch(0.627 0.265 303.9);
  --chart-5: oklch(0.645 0.246 16.439);
  --sidebar: oklch(0.205 0 0);
  --sidebar-foreground: oklch(0.985 0 0);
  --sidebar-primary: oklch(0.488 0.243 264.376);
  --sidebar-primary-foreground: oklch(0.985 0 0);
  --sidebar-accent: oklch(0.269 0 0);
  --sidebar-accent-foreground: oklch(0.985 0 0);
  --sidebar-border: oklch(1 0 0 / 10%);
  --sidebar-ring: oklch(0.556 0 0);
}
```

## theme-color

`src/layouts/Layout.astro` sets `<meta name="theme-color" content="#141218" />`. That content is a constant equal to `--background` (`#141218`).

## Accepted deviations (impl review, 2026-12-04)

Visual deltas that landed in implementation and were accepted at the Phase 2 screenshot check; they are not Material-to-shadcn value changes.

- Route line #6750a4 to --secondary #4f378b; verdict chips and delete-confirm box are /20 tints (as planned).
- Map marker ring is ar(--foreground) (not white); marker shadow is a color-mix of --background.
- Card keeps the stock order, shadow-sm and gap-6; the planner overrides only radius and padding.
- controlClass:
  ounded-md, shadow-xs, g-transparent. It lives in src/components/ui/field-styles.ts with ocusRingClass.
- outline Button has no dark:bg-input/30 fill (g-background).
- Notes Textarea uses ield-sizing-content with min-h-16 (grows with content).
- Button has no sm size (it was 32 px, below the 44 px target and unused).
- One focus ring everywhere: ocusRingClass (
  ing-3 ring-ring/50 + order-ring, outline-hidden).
