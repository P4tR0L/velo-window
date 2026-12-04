# Planner UI tokens

Value deposit for Phase 1 of `planner-ui-contract`. `.dark` is the only theme. Material names stay until Phase 3.

## Mapping

Values unchanged.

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

Full list in `src/styles/global.css` after Phase 1. Aliases resolve as noted.

```css
.dark {
  --surface: #141218;
  --surface-container: #211f26;
  --surface-container-high: #2b2930;
  --on-surface: #e6e0e9;
  --on-surface-variant: #cac4d0;
  --outline: #948f99;
  --outline-variant: #49454f;
  --primary-container: #4f378b;
  --on-primary-container: #eaddff;
  --success-container: #005227;
  --on-success-container: #9df7b5;
  --warning-container: #5c4300;
  --on-warning-container: #ffdea6;
  --error-container: #8c1d18;
  --on-error-container: #f9dedc;

  --background: var(--surface); /* #141218 */
  --foreground: var(--on-surface); /* #e6e0e9 */
  --card: var(--surface-container); /* #211f26 */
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
  --border: var(--outline-variant); /* #49454f */
  --input: var(--outline); /* #948f99 */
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
