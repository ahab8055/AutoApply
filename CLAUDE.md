# AutoApply

Personal AI job search + auto-apply platform. Spec: `docs/product/PRD.md`.

## Second brain: `docs/` (Obsidian vault)

**Start of session:** read `docs/Home.md`, then `docs/knowledge/Invariants.md`. Open other notes only as task needs.

**During work:**
- Non-trivial technical choice → new ADR in `docs/decisions/NNNN-title.md` (template `docs/templates/ADR.md`), add row to `docs/decisions/_Decisions Index.md`.
- Non-obvious bug cause / tool quirk → one bullet in `docs/knowledge/Gotchas.md`.
- Architecture change → update `docs/architecture/Overview.md`.

**End of meaningful session:** write `docs/sessions/YYYY-MM-DD-topic.md` (template `docs/templates/Session.md`), link it at top of `docs/sessions/_Sessions Index.md`, refresh "Current state" + "Open questions" in `docs/Home.md`.

**Conventions:** `[[wikilinks]]` between notes, YAML frontmatter with `type:`, one topic per note, terse. Don't duplicate what code or git already records. Delete or fix notes that become wrong.
