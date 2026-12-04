---
type: product
updated: 2026-11-25
source: "[[PRD]] §12"
---
# MVP acceptance (PRD §12)

| # | Criterion | Evidence | Status |
|---|---|---|---|
| 1 | Account + profile | `pnpm user:create`, `/profile`; `auth/session-token.test.ts` | ✅ |
| 2 | Master resume upload + parse | `/resume`, `resume.extract` (ADR 0002) | ✅ |
| 3 | Jobs from authorized sources / manual | Greenhouse/Lever/Ashby boards, HN, paste import; `jobs/adapters.test.ts` | ✅ |
| 4 | Duplicates identified | `jobs/dedupe.test.ts` | ✅ |
| 5 | Score + explanation | `jobs.match` (ADR 0004) | ✅ |
| 6 | Tailored resume | `/jobs/[id]/resume` (ADR 0006) | ✅ |
| 7 | Factual accuracy | `tailor/tailor.test.ts` validator | ✅ |
| 8 | Forms inspected | Greenhouse + Ashby; `forms/forms.test.ts` (10 live fixtures) | ✅ |
| 9 | Saved answers reused accurately | exact-wording reuse; `forms.test.ts`, `answers.test.ts` | ✅ |
| 10 | Missing/uncertain → review | `applications/review.test.ts` | ✅ |
| 11 | Supported apps submitted automatically | Submit button + auto-submit (ADR 0009, 0010); worker fixture tests | ⏳ **needs one real submission with you present** |
| 12 | Unresolved mandatory questions not submitted | `applicationStatus` gate + worker `emptyRequired` handoff; `review.test.ts`, `greenhouse.test.ts`, `ashby.test.ts` | ✅ |
| 13 | Successful submissions verified + recorded | confirmation detection, attempts table; `submit.test.ts` | ⏳ with #11 |
| 14 | ≤15/day | `submit.test.ts` (20 concurrent → 15) | ✅ |
| 15 | No duplicate applications | unique application per job + status guard; `submit.test.ts` | ✅ |
| 16 | Automation errors visible | `/automation` run history, notifications | ✅ |
| 17 | Pause + resume | `automation/automation.test.ts` | ✅ |
| 18 | Everything accessible in dashboard | `/applications`, `/jobs`, `/resume`, `/settings` export | ✅ |
