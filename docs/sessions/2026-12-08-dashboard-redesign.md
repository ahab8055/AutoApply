---
type: session
date: 2026-12-08
---
# Dashboard redesign

**Did:** New tokens (`light-dark()`), theme toggle, Fira fonts, sidebar shell, redesigned home page (KPI row, pipeline bars, matches table, timelines). Files: `apps/web/app/{globals.css,layout.tsx,nav.tsx,page.tsx,activity-panel.tsx,notification-list.tsx,icons.tsx}`. Branch `feat/dashboard-redesign`, not committed.

**Decided:** [[decisions/0023-dashboard-redesign]] — 21st.dev components used as structure reference only, no shadcn/lucide.

**Learned:** `app/icon.tsx` is a reserved Next filename ([[knowledge/Gotchas]]).

**Second pass:** all other pages restyled (login, profile, resume, answers, jobs, form, tailored resume, review, applications, automation, notifications, settings). Fixed duplicate React key for repeated aliases on `/answers`.

**Third pass (grilled on UI/UX, 28 decisions, all in [[decisions/0023-dashboard-redesign]]):** needs-you strip, 3 KPI cards, state counts instead of pipeline bars, sidebar pause, plain status labels, jobs row primary action + More menu + details row, `/applications?status=`.

**Checked:** typecheck + `next build` pass. In Chrome against the real API (branch on port 4570): home strip/KPIs/columns, `/applications?status=needs_user` pre-filtered, jobs More menu opens and closes on Escape, details row loads; every other page at 1440px dark. **Not checked:** clicking Pause (would change live automation), any Save/Ignore/Tailor/submit action, all-clear and extension-offline states of the strip, `/notifications` (opening marks all read), tailored resume print preview, widths below 1440 after this pass, keyboard pass.

**Extension pass:** `ui.css` (new), `popup.html`, `popup.js`, `options.html`, `options.js`, `inject.js`. Extension tests 22/22. Popup and settings layout seen in Chrome served as plain pages (no `chrome.*`), dark only. **Not checked:** loaded as a real extension (status states, switch, send-jobs gating, search submit), light theme, injected button on LinkedIn/Indeed/CareerHound/YC.

**Next:** unchecked list, rebuild Docker web image, commit + PR.
