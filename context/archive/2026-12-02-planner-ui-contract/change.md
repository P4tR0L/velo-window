---
change_id: planner-ui-contract
title: Planner view on the design-system contract
status: archived
created: 2026-12-02
updated: 2026-12-04
archived_at: 2026-12-04T18:16:09Z
---

## Notes

UI change started with `/10x-ui`. Scope: **one view**, the ride planner at `/` (`src/pages/index.astro` and the components it renders: `AppBar`, `RideSearch*`, `RoutePicker`, `SavedRoutesPanel`, `Snackbar`), plus global tokens.

- **Contract variant:** extend the existing design system (Tailwind v4 + shadcn/ui, "new-york"). No second `shadcn init`, no second palette.
- **Token source:** `:root` / `.dark` in `src/styles/global.css`, published through `@theme inline`.
- **Component layer:** `src/components/ui/` (`button.tsx`, `field-styles.ts`, `Snackbar.tsx`). Add missing ones with `npx shadcn@latest add <name>`.
- **Pre-audit (scan of the view's files, about 8 hits):** `RoutePicker.tsx` map colours (hex + rgb), `Layout.astro` `theme-color`, `button.tsx` `ring-[3px]` (stock shadcn). `Banner.astro` out of scope.
- **Candidate charges for `/10x-research`:** two token vocabularies (shadcn + Material) with the Material set defined only under `.dark`; class-string buttons, fields and cards shadowing shadcn components; `focus:` vs `focus-visible:` drift; phone entry state (idle results panel hidden below `lg`); no UI guard in `AGENTS.md`.
- **Open decision:** should the Leaflet marker/line colours read the CSS tokens, or stay as documented map constants?
- Out of scope: new ride-planning behaviour, auth screens, other pages, Banner.
