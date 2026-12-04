---
type: product
source: "[[PRD]] §9, §15"
---
# MVP Scope

**Core flow:** Job Discovery → Matching → Resume Tailoring → Form Detection → Answer Matching → User Review (when needed) → Auto Submit → Tracking.

**Sources:** Career Hound, LinkedIn, Wellfound, Manual Import. Each integration independent; normalize to common job format; dedupe; keep original URL.

**P0 modules:** Auth, Profile, Resume Mgmt (PDF/DOCX), Job Sources, Discovery, AI Matching, Dashboard, Resume Tailoring, Saved Answers, Form Detection, Review Queue, Auto Apply, Daily Limit, Tracking, Automation Monitoring (pause control), Security.

**Out of scope:** multi-user SaaS, billing, mobile, browser extension, interview prep/scheduling, recruiter messaging, salary negotiation, advanced analytics, extra sources.

Related: [[knowledge/Invariants]], [[product/Glossary]]
