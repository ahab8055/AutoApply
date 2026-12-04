---
type: decision
status: accepted
date: 2026-11-25
supersedes:
---
# Web styling: Tailwind CSS v4

## Context
User asked for Tailwind (2026-11-25). Web was one hand-written `globals.css` with ~20 shared classes used across ~1,600 lines of TSX.

## Options
- A — Tailwind v4, rewrite every page's markup to utility classes.
- B — Tailwind v4 (`@tailwindcss/postcss`), shared classes rebuilt with `@apply` in `globals.css`; pages unchanged, new/edited markup uses utilities.

## Decision
B. Same look everywhere with no risky mass markup rewrite; pages migrate to utilities when touched. Design tokens are CSS vars (light/dark via `prefers-color-scheme`) exposed as Tailwind colors via `@theme inline`: `bg-card`, `text-muted`, `border-line`, `bg-accent`, `text-ok`/`bg-ok-soft`, `text-warn`/`bg-warn-soft`, `text-error`.

## Consequences
- Preflight resets browser defaults → `@layer base` restores headings, `p`, lists, form controls, tables.
- No component library; still plain elements.
