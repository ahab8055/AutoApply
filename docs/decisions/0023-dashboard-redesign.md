---
type: decision
status: accepted
date: 2026-12-08
supersedes:
---
# Dashboard redesign: sidebar shell, theme toggle, Fira fonts

## Context
Dashboard was one 880px column of equal tiles and text lists, a wrapping top link bar, system font, dark mode only from the OS setting. User asked for a redesign using the `ui-ux-pro-max` skill and 21st.dev references. Scope: home page + shared shell; light and dark with a toggle.

## Options
- A — Install shadcn/ui + lucide and paste 21st components. Reverses [[decisions/0013-tailwind-css]] ("no component library"), adds dependencies for one page.
- B — Take structure from the references, rebuild with existing tokens and plain elements.

## Decision
B. [[decisions/0013-tailwind-css]] stays.
- **Design system** (skill): data-dense dashboard, blue primary `#1E40AF` / amber for "needs you", Fira Sans body + Fira Code numbers via `next/font/google`. Skill's blue body text not used (slate-900 kept for contrast).
- **References** (21st.dev, structure only): [Admin Dashboard Cards](https://21st.dev/@wrapcoders/components/admin-dashboard-cards) → KPI card, card footer link, activity timeline; [Dashboard Sidebar](https://21st.dev/@arunjdass/components/dashboard-sidebar) → grouped nav with badges and bottom actions.
- **Theme**: tokens declared once with CSS `light-dark()`; `color-scheme: light dark` follows the OS, `<html data-theme="light|dark">` overrides. Nav button cycles system → light → dark, stored in `localStorage.theme`; inline script in `layout.tsx` applies it before paint.
- **Shell**: `<Nav>` still rendered by each page. CSS makes it a fixed sidebar from `lg` and `body:has(nav[aria-label='Main'])` adds the offset, so no page was edited and `/login` gets no gap. Below `lg`: top bar that scrolls sideways.
- **Icons**: inline SVG paths in `app/icons.tsx`, no icon package.
- **Home** (after a UI/UX grilling session, same day): organised around "what needs me now".
  1. *Needs you* strip: unconfirmed submissions, stopped applications, open review questions, extension offline (a blocker only while automation would submit); each row deep-links. Green all-clear line when empty.
  2. Three KPI cards: Submitted today (limit meter), Applied, Open matches.
  3. Live activity (status, extension, now, countdown, 5 recent) beside Top new matches.
  4. Current-state counts (Scoring / Open matches / In progress / Done) beside recent applications.
  - Dropped: pipeline bars (not a true funnel: mixed cumulative and current counts) and the notifications list (repeated the strip and activity). A real funnel needs cumulative counts from the API.
- **Pause** in the sidebar on every page, no confirm, amber while paused (invariant 8). Views sync through a `automation-changed` window event. Full-automation switch stays on `/automation` only.
- **Status wording**: one display map in `app/status.ts` ("Answer questions", "Stopped: needs you", "Unconfirmed", "Submitting now"); stored states unchanged.
- **Jobs table**: one primary action per row by state (new → Save, saved → Tailor resume, tailored + Greenhouse/Ashby → Open form, else View resume, ignored → Reset); the rest under a native `<details>` "More" menu; Details opens as a full-width row.
- **Applications**: status filter read from `?status=` once on load.
- **Targets**: desktop ≥1280px is the designed target; small screens stack and scroll sideways. Dense layout. Fira Code for numbers only; timestamps in Fira Sans, relative in the activity list, absolute elsewhere.
- **Other pages** (same day, second pass): same language via shared classes in `globals.css` (`.lead`, `.table-wrap`, `.callout`, `.empty`, `.skeleton`, `.timeline`, `a.btn`, `button.danger`, `.card > header`), status badge tones from `app/status.ts`, tables and filters inside cards, centered login card. No behaviour or API changes.

- **Extension** (same day): popup, settings page and the injected "AutoApply" button use the same tokens through `apps/extension/ui.css` (light/dark follows the OS; system font, Fira not bundled).
  - Popup order: status line (tone stripe) → "Take submissions" switch → "Send jobs on this page" → Search form. Checkbox groups are chips. "Send jobs" is disabled with a hint when the active tab is not a supported job site or no token is set.
  - Injected button stays inline-styled (host page CSS isolation), brand blue, and changes colour with the result (queued = green, not auto-fillable / unreadable = amber, error = red); the text still states the result.

## Consequences
- Base styles now cover `fieldset`, `summary`, `code`, `small` and checkboxes (checkboxes were full-width before).
- `light-dark()` and `:has()` need a 2024+ browser. Fine for a personal tool.
- Fonts download at build time (see [[knowledge/Gotchas]]).
- Nav order changed (grouped: Pipeline / You / System).
