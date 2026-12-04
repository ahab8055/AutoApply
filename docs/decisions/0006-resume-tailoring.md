---
type: decision
status: accepted
date: 2026-11-24
supersedes:
---
# Resume tailoring: select + rephrase, validator, print-PDF

## Context
PRD §5.3 / Invariant 3: tailored resume must never invent experience, skills, metrics or dates. LLMs embellish, especially with the job's missing skills in front of them. PDF output was planned via Playwright, which isn't installed anywhere yet.

## Options
- A — LLM writes the whole resume, check after. Hard to validate free text.
- B — LLM returns indices + rephrased text only; code copies facts; validator hard-fails. ✅
- PDF: Playwright in API image (+~300 MB), pdfkit (second layout), or browser print of the web page. ✅ print

## Decision
`tailorLlmSchema` = title, summary, skills (must be profile skills), experience `[{index, highlights}]` (every job kept, highlights rephrased from that job's own), project indices. Employers/titles/locations/dates/education/certifications/contact copied by `assembleResume`. `validateTailored`: unknown skill, bad/duplicate/omitted index, number not in profile, or job term (job skills + match missingSkills) in output but not profile → violation. One LLM retry with violations fed back, then `failed`. PII (personal, links) never sent to the LLM. One `tailored_resumes` row per job; regenerate overwrites, but `content` is only written after validation, so a failed regenerate keeps the last good version. PDF = `/jobs/[id]/resume` + `window.print()`; DOCX via `docx`. Uses the `MATCH_MODEL` rotation (`llm/rotate.ts`).

## Consequences
- Rephrased highlights can still overstate within the same facts (e.g. "Expert in"); validator catches new terms/numbers, not tone.
- A skill named in a highlight but missing from the skills list passes only if it's somewhere in profile text.
- Tailoring shares free Groq quota with background matching → may fail "try again later" while a big batch is scoring.
- Phase 8 needs a file to upload: worker (Playwright) renders the same content to PDF then.
