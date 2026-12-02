# Account Screens on the Product Layout Implementation Plan

## Overview

Restyle the three signed-out screens (`/auth/signin`, `/auth/signup`, `/auth/confirm-email`) onto the dark Material product frame built in S-01. Each screen gets the "Velo Window" app bar (wordmark only) and a tonal card that is top-aligned on phones and centered from `sm` up. The form parts move from the starter palette to the Material tokens and the shared field styles. No sign-in, sign-up or session behavior changes (MS-04).

## Current State Analysis

- All three pages repeat the same starter shell: a `bg-cosmic` full-screen wrapper, a `bg-white/10` blurred card, and a blue-to-purple gradient heading (`src/pages/auth/signin.astro:9-20`, `src/pages/auth/signup.astro:9-20`, `src/pages/auth/confirm-email.astro:22-34`).
- `confirm-email.astro` shows an emoji glyph (✅ / 📧) above the heading and picks its copy from `import.meta.env.DEV` (`confirm-email.astro:3-19`).
- The React form parts hardcode the starter palette: `FormField` (`bg-white/10`, `text-blue-100/80`, `focus:ring-purple-400`, `border-red-400/60`, leading icon slot) (`src/components/auth/FormField.tsx:6,38,53-61`), `ServerError` (`red-*`) (`ServerError.tsx:12`), `SubmitButton` (`bg-purple-600`) (`SubmitButton.tsx:18`), `PasswordToggle` (`text-white/40`) (`PasswordToggle.tsx:15`), and the password hint in `SignUpForm.tsx:59` (`text-blue-100/50`).
- `SignInForm` and `SignUpForm` pass an `icon` (mail, lock) to every `FormField` (`SignInForm.tsx:51-79`, `SignUpForm.tsx:75-115`).
- The S-01 frame is already in place: Material tokens and `color-scheme: dark` in `src/styles/global.css`, Roboto and the `dark` class in `src/layouts/Layout.astro`, and the shared `controlClass`, `fieldLabelClass` and `actionButtonClass` in `src/components/ui/field-styles.ts`.
- `src/components/AppBar.astro` has a signed-in group (email, "Sign out") and a signed-out group ("Sign in" / "Sign up" links) (`AppBar.astro:17-34`). Since S-02 the planner at `/` redirects signed-out visitors (`src/middleware.ts:4,16-21`), so the signed-out group would only ever appear on the auth pages.
- The forms are plain `POST` forms to `/api/auth/signin` and `/api/auth/signup`; server errors come back as `?error=` and success redirects to `/` and `/auth/confirm-email` (`src/pages/api/auth/signin.ts:19`, `signup.ts:19`). None of this changes.
- `bg-cosmic` in `global.css` is used only by the three auth pages (`src/styles/global.css:144`); the starter welcome that also used it was deleted in S-02.
- No test runner exists (parked in the roadmap). Verification is `npm run lint`, `npm run build`, greps and manual checks.

## Desired End State

A visitor who is signed out sees the same dark Material look as the planner on every account screen.

- Every account screen shows the "Velo Window" app bar (wordmark only, no Sign in / Sign up links) above a tonal card on the dark surface. The heading is plain Roboto in the on-surface color, like the planner's "Ride planner" heading.
- On a phone the card sits near the top with padding, so the on-screen keyboard does not push the form out of view. From `sm` up the card is centered vertically and horizontally.
- Fields are outlined controls with labels above (the same look as the planner's controls), without leading icons; the show/hide password toggle stays. The submit button is a filled, pill-shaped primary button. Validation and server errors use the error tokens.
- The confirm-email screen shows a Material-style icon in a tonal circle instead of an emoji; its copy and link are unchanged.
- Signing in, signing up, validation messages, server errors, the DEV/production copy of confirm-email and all redirects behave exactly as before.

Verify with `npm run lint`, `npm run build`, the palette greps in each phase and the manual checks at 375, 768 and 1280 px.

### Key Discoveries:

- The S-01 shadcn token remap means `Button`'s default variant already renders in the Material primary color, so `SubmitButton` only needs its starter `bg-purple-*` override replaced (`src/components/ui/button.tsx:12`, `src/styles/global.css:62-64`).
- `controlClass(hasError)` already provides the outlined 44 px field with a visible focus ring and an error state (`src/components/ui/field-styles.ts:9-11`), so `FormField` can drop its own `inputBase` instead of duplicating it again.
- `AppBar` is used by exactly one page today (`src/pages/index.astro`), where the visitor is always signed in. Removing its signed-out group needs no prop and no other call site changes.
- Dropping the leading icons removes the only reason for `FormField`'s `pl-10` and absolute icon slot, and for the `icon` prop on every call site.
- `bg-cosmic` has no other user once the three pages move, so it can be deleted, completing the starter-look removal started in S-01.

## What We're NOT Doing

- No change to the sign-in, sign-up or sign-out endpoints, the middleware, Supabase auth, the `?error=` mechanism or any redirect (MS-04).
- No change to the client-side validation rules or their message copy, or to the page copy, tab titles or the confirm-email DEV/production switch.
- No redirect of signed-in users away from `/auth/*` pages (kept as decided in S-02). A signed-in visitor who opens one sees the signed-in app bar.
- No sticky app bar, theme switcher, light theme or Material component library.
- No new auth features (third-party sign-in, password reset, remember-me).
- No `autocomplete` or other form-attribute changes; this change is presentation only.
- No planner, saved-routes or home page changes (S-04 owns saved routes).

## Implementation Approach

Build the shared page shell first, then move the two form pages and their React parts onto it in one phase, so the signed-out gate is fully restyled and testable as soon as phase 1 lands. Phase 2 finishes the third screen (confirm-email), removes the now-unused starter utility and runs the final palette and width pass.

The shell is a layout component that wraps `Layout.astro`, renders `AppBar` and a centered card slot, so the three pages stop duplicating markup. `AppBar` loses its signed-out group instead of gaining a "wordmark-only" prop, because no page would ever use the other variant.

## Phase 1: Sign-in and sign-up on the product frame

### Overview

Add the shared auth shell, simplify the app bar for signed-out use, and restyle the sign-in and sign-up pages together with the React form parts they share. After this phase the whole sign-in and sign-up flow looks like the planner; confirm-email still has the old look until phase 2.

### Changes Required:

#### 1. Auth page shell

**File**: `src/layouts/AuthLayout.astro` (new)

**Intent**: One shared frame for the account screens: the document, the app bar and a tonal card, so each page only supplies its title, heading and body.

**Contract**: Props `title` (document title, passed to `Layout`) and `heading` (the card `h1`). Renders `<Layout title={title}>`, then `<AppBar />`, then a `<main>` that centers a `max-w-sm` `surface-container` card with `p-6 sm:p-8` and `rounded-2xl`. The `main` takes the remaining viewport height and is `items-start` below `sm` with top padding, `items-center` from `sm` up. The card `h1` is `text-2xl font-normal text-on-surface`, left-aligned for forms. A default slot holds the page body. Classes are composed with `cn()` where conditional.

#### 2. App bar: wordmark only when signed out

**File**: `src/components/AppBar.astro`

**Intent**: The only signed-out use of the app bar is now the account screens, where the form's own cross-link already offers the other action. Show the wordmark alone there, and keep the signed-in bar unchanged.

**Contract**: Remove the signed-out branch (the "Sign in" / "Sign up" links). The signed-in group (email, "Sign out" form posting to `/api/auth/signout`) is unchanged. The wordmark still links to `/`. The now-unused action classes stay only if the signed-in group still uses them.

#### 3. Sign-in and sign-up pages

**File**: `src/pages/auth/signin.astro`, `src/pages/auth/signup.astro`

**Intent**: Move both pages onto the shell and drop the starter card and gradient heading.

**Contract**: Each page renders `<AuthLayout title=... heading=...>` with the existing title and heading text ("Sign in" / "Sign up"), the form island (`<SignInForm serverError={error} client:load />` / `<SignUpForm ... />`) and the cross-link paragraph below it. The `error` query-param read stays. The cross-link text keeps its copy; the muted text uses `text-on-surface-variant` and the link uses `text-primary` with a visible focus style and a tap target of at least 44 px height.

#### 4. Form field

**File**: `src/components/auth/FormField.tsx`

**Intent**: Use the shared outlined-field look instead of its own starter-palette input, and drop the leading icon.

**Contract**: Remove the `icon` prop and the absolute icon slot. The `input` uses `controlClass(Boolean(error))`; the label uses `fieldLabelClass`; when `endContent` (the password toggle) is present, the input reserves right padding for it. The error line (alert glyph plus message) uses the `destructive` token; `hint` renders as before in a muted `on-surface-variant` style. `id`, `name`, `value`, `onChange`, `placeholder`, `type` and `error` semantics are unchanged.

#### 5. Sign-in and sign-up forms

**File**: `src/components/auth/SignInForm.tsx`, `src/components/auth/SignUpForm.tsx`

**Intent**: Remove the dropped icons from the call sites and restyle the one inline hint.

**Contract**: Stop passing `icon` to every `FormField` and remove the unused `Mail` and `Lock` imports; keep the `LogIn` / `UserPlus` icons on the submit buttons. The password-length hint in `SignUpForm` uses the `on-surface-variant` token. Validation functions, state, copy, `method="POST"` and the `action` URLs are unchanged.

#### 6. Server error, submit button and password toggle

**File**: `src/components/auth/ServerError.tsx`, `src/components/auth/SubmitButton.tsx`, `src/components/auth/PasswordToggle.tsx`

**Intent**: Bring the remaining form parts onto the tokens.

**Contract**: `ServerError` becomes an `error-container` / `on-error-container` panel with the existing alert glyph and the same message. `SubmitButton` drops the `bg-purple-*` override: a filled, full-width, pill-shaped (`rounded-full`) primary button 44 px tall using the default `Button` variant; the pending spinner uses the `primary-foreground` color and the pending text and disabled behavior are unchanged. `PasswordToggle` uses `on-surface-variant` with a hover/focus-visible state and a tap target of at least 44 px (positioned inside the field's right edge); its `aria-label` is unchanged.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- No starter-palette utilities remain in the sign-in and sign-up screens or the form parts: `rg "bg-cosmic|bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|from-blue-200|text-white|white/[0-9]" src/components/auth src/layouts/AuthLayout.astro src/pages/auth/signin.astro src/pages/auth/signup.astro src/components/AppBar.astro` returns no matches
- The signed-out app bar links are gone: `rg "auth/signin|auth/signup" src/components/AppBar.astro` returns no matches

#### Manual Verification:

- At 1280 px, `/auth/signin` and `/auth/signup` show the "Velo Window" app bar (wordmark only) and a centered dark tonal card; at 375 px the card sits near the top and nothing scrolls horizontally
- Signing in with a valid account lands on the planner at `/`; a wrong password shows the server error in the error panel; empty or invalid fields show the same validation messages as before, with the field outline in the error color
- Signing up with a new account ends on `/auth/confirm-email`; the "N more characters needed" hint shows while typing a short password; mismatched passwords show their message
- The show/hide password toggle works on all password fields by mouse, touch and keyboard
- With the on-screen keyboard open at phone size (device emulation, and a real phone if available), the focused field and the submit button stay reachable
- Browser autofilled values stay legible on the dark field background
- Tab order follows the visual order, every control shows a visible focus ring, and body text meets WCAG AA contrast
- A signed-in visitor opening `/auth/signin` sees the signed-in app bar (email and "Sign out") and the form still renders

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful before proceeding to the next phase.

---

## Phase 2: Confirm-email and starter cleanup

### Overview

Move the confirm-email screen onto the shell with a Material-style icon, delete the unused starter background utility and run the final pass across all three screens.

### Changes Required:

#### 1. Confirm-email page

**File**: `src/pages/auth/confirm-email.astro`

**Intent**: Same shell as the other two screens; replace the emoji with an icon so the page is consistent and renders the same on every OS.

**Contract**: Render through `AuthLayout` using the existing `title` (the content heading) and `heading`. The `content` object keeps its DEV/production copy, but `emoji` is replaced by an icon choice: a check-circle in a `success-container` / `on-success-container` circle for the auto-confirmed (DEV) variant, and a mail glyph in a `primary-container` / `on-primary-container` circle for the "Check your email" variant. Icons come from `lucide-react` (already a dependency) rendered server-side with no `client:` directive, with `aria-hidden`. The description uses `text-on-surface-variant`. The "Go to sign in" / "Back to sign in" link points at `/auth/signin` with a tap target of at least 44 px and the same focus style as the other pages. The page content is centered in the card.

#### 2. Remove the starter background

**File**: `src/styles/global.css`

**Intent**: Finish removing the starter look now that nothing uses it.

**Contract**: Delete the `@utility bg-cosmic` block. No other token or rule changes.

### Success Criteria:

#### Automated Verification:

- Linting passes: `npm run lint`
- Production build passes: `npm run build`
- No starter-palette utilities remain in any account screen, form part or the global styles: `rg "bg-cosmic|bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|from-blue-200|text-white" src` returns no matches
- No emoji glyph remains in the confirm-email page: `rg "emoji" src/pages/auth/confirm-email.astro` returns no matches

#### Manual Verification:

- `/auth/confirm-email` in dev shows the check icon variant ("Registration successful"); in a production build (`npm run preview`) it shows the mail icon variant ("Check your email"); the heading, description and link copy are unchanged
- The sign-up flow end to end: sign up, land on confirm-email, follow the link back to sign in, sign in, reach the planner, sign out and land on the sign-in page
- Final pass at 375, 768 and 1280 px on all three screens: no horizontal scroll, the whole flow works by keyboard alone, text contrast meets WCAG AA, and the look matches the planner (same surface, primary color and Roboto)
- The planner at `/` still renders as before (app bar unchanged when signed in)

**Implementation Note**: After completing this phase and all automated verification passes, pause here for manual confirmation from the human that the manual testing was successful.

---

## Testing Strategy

### Unit Tests:

- None added. The repository has no test runner (parked in the roadmap) and the change has no logic beyond presentation.

### Integration Tests:

- None added. `npm run lint`, `npm run build` and the palette greps are the automated gates.

### Manual Testing Steps:

1. Signed out at 1280 px, open `/auth/signin` and `/auth/signup`; check the app bar, the card, the fields, validation and server errors.
2. Repeat at 375 px (browser device emulation, and a real phone if available) with the on-screen keyboard open.
3. Sign up with a new email and follow the whole flow through confirm-email, sign-in, the planner and sign-out.
4. Open `/auth/confirm-email` in dev and in a production build to see both variants.
5. Tab through each screen; check autofill, focus rings and contrast.

## Performance Considerations

None. The change removes a CSS utility and a few class strings and adds no runtime JavaScript; the confirm-email icons render on the server.

## Migration Notes

None. No data, API or schema change.

## References

- Roadmap item S-03: `context/foundation/roadmap.md`
- PRD (access control: sign-up and sign-in): `context/foundation/prd.md`
- S-01 frame and tokens: `context/archive/2026-12-01-planner-product-layout/plan.md`
- Signed-out `AppBar` handling after S-02: `context/archive/2026-12-01-home-product-layout/plan.md`
- Auth pages: `src/pages/auth/signin.astro:9-20`, `src/pages/auth/signup.astro:9-20`, `src/pages/auth/confirm-email.astro:22-34`
- Form parts: `src/components/auth/FormField.tsx:6,38-61`, `SubmitButton.tsx:18`, `ServerError.tsx:12`, `PasswordToggle.tsx:15`
- Shared styles: `src/components/ui/field-styles.ts:9-17`
- App bar: `src/components/AppBar.astro:17-34`

## Progress

> Convention: `- [ ]` pending, `- [x]` done. Append ` — <commit sha>` when a step lands. Do not rename step titles. See `references/progress-format.md`.

### Phase 1: Sign-in and sign-up on the product frame

#### Automated

- [x] 1.1 Linting passes: `npm run lint` — 5929230
- [x] 1.2 Production build passes: `npm run build` — 5929230
- [x] 1.3 No starter-palette utilities remain in the sign-in and sign-up screens or the form parts: `rg "bg-cosmic|bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|from-blue-200|text-white|white/[0-9]" src/components/auth src/layouts/AuthLayout.astro src/pages/auth/signin.astro src/pages/auth/signup.astro src/components/AppBar.astro` returns no matches — 5929230
- [x] 1.4 The signed-out app bar links are gone: `rg "auth/signin|auth/signup" src/components/AppBar.astro` returns no matches — 5929230

#### Manual

- [x] 1.5 At 1280 px, `/auth/signin` and `/auth/signup` show the "Velo Window" app bar (wordmark only) and a centered dark tonal card; at 375 px the card sits near the top and nothing scrolls horizontally — 5929230
- [x] 1.6 Signing in with a valid account lands on the planner at `/`; a wrong password shows the server error in the error panel; empty or invalid fields show the same validation messages as before, with the field outline in the error color — 5929230
- [x] 1.7 Signing up with a new account ends on `/auth/confirm-email`; the "N more characters needed" hint shows while typing a short password; mismatched passwords show their message — 5929230
- [x] 1.8 The show/hide password toggle works on all password fields by mouse, touch and keyboard — 5929230
- [x] 1.9 With the on-screen keyboard open at phone size (device emulation, and a real phone if available), the focused field and the submit button stay reachable — 5929230
- [x] 1.10 Browser autofilled values stay legible on the dark field background — 5929230
- [x] 1.11 Tab order follows the visual order, every control shows a visible focus ring, and body text meets WCAG AA contrast — 5929230
- [x] 1.12 A signed-in visitor opening `/auth/signin` sees the signed-in app bar (email and "Sign out") and the form still renders — 5929230

### Phase 2: Confirm-email and starter cleanup

#### Automated

- [x] 2.1 Linting passes: `npm run lint` — 6febc82
- [x] 2.2 Production build passes: `npm run build` — 6febc82
- [x] 2.3 No starter-palette utilities remain in any account screen, form part or the global styles: `rg "bg-cosmic|bg-white/|text-blue-100|border-white/|purple-[0-9]|red-[0-9]|from-blue-200|text-white" src` returns no matches — 6febc82
- [x] 2.4 No emoji glyph remains in the confirm-email page: `rg "emoji" src/pages/auth/confirm-email.astro` returns no matches — 6febc82

#### Manual

- [x] 2.5 `/auth/confirm-email` in dev shows the check icon variant ("Registration successful"); in a production build (`npm run preview`) it shows the mail icon variant ("Check your email"); the heading, description and link copy are unchanged — 6febc82
- [x] 2.6 The sign-up flow end to end: sign up, land on confirm-email, follow the link back to sign in, sign in, reach the planner, sign out and land on the sign-in page — 6febc82
- [x] 2.7 Final pass at 375, 768 and 1280 px on all three screens: no horizontal scroll, the whole flow works by keyboard alone, text contrast meets WCAG AA, and the look matches the planner (same surface, primary color and Roboto) — 6febc82
- [x] 2.8 The planner at `/` still renders as before (app bar unchanged when signed in) — 6febc82
