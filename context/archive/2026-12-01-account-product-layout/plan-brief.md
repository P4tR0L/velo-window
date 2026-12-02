# Account Screens on the Product Layout — Plan Brief

> Full plan: `context/changes/account-product-layout/plan.md`

## What & Why

Roadmap S-03: a visitor should create an account and sign in on screens that look like the rest of Velo Window: dark, Material style, Roboto. The three account screens (sign-in, sign-up, confirm-email) are still the starter's blue-purple glass cards (MS-01, MS-03). Sign-in and sign-up behavior does not change (MS-04).

## Starting Point

The three pages repeat the same starter shell (`bg-cosmic` gradient, `bg-white/10` blur card, gradient heading), and the React form parts hardcode the starter palette. S-01 already delivered the Material tokens, `AppBar.astro` and `field-styles.ts`; S-02 made `/` the planner, so signed-out visitors are redirected to sign-in.

## Desired End State

Every account screen shows the "Velo Window" app bar (wordmark only) above a tonal dark card: top-aligned on phones, centered from `sm` up. Fields are outlined controls with labels above and no leading icons; the submit button is a filled pill. Confirm-email uses a Material icon instead of an emoji. Every form flow, validation message, server error and redirect works as before.

## Key Decisions Made

| Decision               | Choice                                                         | Why (1 sentence)                                                                    |
| ---------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| App bar on auth pages  | Wordmark only (no Sign in / Sign up links)                     | Keeps the planner's frame without duplicating the form's own cross-link.            |
| AppBar change          | Remove the signed-out links instead of adding a prop           | `/` redirects signed-out visitors, so only the auth pages would ever use that branch. |
| Form container         | Tonal card; top-aligned below `sm`, centered from `sm` up      | Matches the planner's card panels and keeps the form reachable with the keyboard.    |
| Field leading icons    | Dropped; show/hide toggle and button icon kept                 | Same outlined field as the planner via `controlClass`, less to maintain.             |
| Shared page shell      | New `AuthLayout.astro` wrapping `Layout`, `AppBar` and the card | Three pages stop duplicating the same markup.                                        |
| Confirm-email glyph    | Check / mail icon in a tonal circle (replacing emoji)          | Emoji render differently per OS and read as the starter look.                        |
| `bg-cosmic`            | Deleted in phase 2                                             | Auth pages were its last users.                                                      |

## Scope

**In scope:** `AuthLayout.astro`; app bar signed-out branch removed; sign-in, sign-up and confirm-email pages; `FormField`, `SignInForm`, `SignUpForm`, `ServerError`, `SubmitButton`, `PasswordToggle`; removing `bg-cosmic`.

**Out of scope:** auth endpoints, middleware and redirects; validation rules and copy; redirecting signed-in users away from `/auth/*`; third-party sign-in, password reset; `autocomplete` attributes; planner and saved routes (S-04); a test runner.

## Architecture / Approach

Presentation only. A shared `AuthLayout` renders `Layout`, `AppBar` and the centered card; the pages pass title and heading. The React form parts take their colors from the Material tokens and their field and button shapes from `field-styles.ts` and the shadcn `Button` (already remapped to the Material primary).

## Phases at a Glance

| Phase                                      | What it delivers                                                                          | Key risk                                                                 |
| ------------------------------------------ | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| 1. Sign-in and sign-up on the product frame | Shell, simplified app bar, both form pages and all form parts on tokens                   | Browser autofill and the phone keyboard on the restyled fields           |
| 2. Confirm-email and starter cleanup        | Confirm-email on the shell with icons, `bg-cosmic` removed, final palette and width pass | A leftover starter class (caught by the `rg` over `src`)                 |

**Prerequisites:** S-01 and S-02 done (they are).
**Estimated effort:** ~1 session across 2 small phases.

## Open Risks & Assumptions

- Chrome's autofill background can override the transparent field; handled in manual check 1.10 if it shows.
- `lucide-react` icons render in an `.astro` page without a `client:` directive (server-side only); assumed to work as in React islands.
- A signed-in visitor can still open `/auth/*` (not redirected, by earlier decision).

## Success Criteria (Summary)

- A visitor signs up and signs in on screens that look like the planner, on a phone and on a wide screen.
- Every form flow, validation message and redirect behaves exactly as before.
- No starter palette, gradient background or emoji glyph remains in `src`.
