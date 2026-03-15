# STATE.md Format Specification

This document defines the required structure for workflow state files in Scarab.

## Purpose

`STATE.md` is the canonical runtime state artifact for orchestrated workflows.

- Agents update Markdown body sections.
- `scarab-tools.cjs` synchronizes YAML frontmatter from body data.
- Orchestrators and phase skills read state via CLI (`state json/get`).

## Required YAML Frontmatter Schema

The frontmatter must exist and include all keys below:

```yaml
---
workflow: architecture-migration
current_phase: map
status: pending
created_at: 2026-03-15T10:00:00Z
phases_total: 10
phases_completed: 0
progress_pct: 0
---
```

Field definitions:

- `workflow` (string): workflow ID.
- `current_phase` (string): active phase ID.
- `status` (enum): `pending | in_progress | blocked | failed | complete`.
- `created_at` (string, ISO-8601 UTC): initial state creation timestamp.
- `phases_total` (number): total configured phase count.
- `phases_completed` (number): completed phase count.
- `progress_pct` (number): integer progress percent, 0-100.

## Markdown Body Structure

Body must contain these sections in order.

### 1) Current Position

This section is the narrative source for current execution context.

Required keys (Markdown list):

- `Workflow:` workflow identifier
- `Current Phase:` phase identifier
- `Status:` global workflow status
- `Last Updated:` ISO-8601 UTC timestamp
- `Current Plan:` plan artifact path or `none`
- `Current Summary:` summary artifact path or `none`

### 2) Phase Status

This table is the source for per-phase completion and progress sync.

Required columns:

`| Phase | Skill | Status | Plan | Summary | Updated At |`

Rules:

- Include one row per phase in workflow order.
- `Status` should use: `pending | in_progress | complete | failed | blocked`.
- `Plan` and `Summary` are markdown paths or `-`.
- `Updated At` is ISO-8601 UTC.

## Synchronization Rules

1. Body content is the source of truth.
2. Agents should edit body sections, not direct frontmatter values.
3. CLI (`scarab-tools.cjs state set/phase complete`) syncs frontmatter from body.
4. Manual frontmatter edits are allowed only for recovery/debugging.
5. If body and frontmatter diverge, CLI reconciliation wins.

## Example STATE.md

```markdown
---
workflow: architecture-migration
current_phase: research
status: in_progress
created_at: 2026-03-15T10:00:00Z
phases_total: 10
phases_completed: 1
progress_pct: 10
---

## Current Position

- Workflow: architecture-migration
- Current Phase: research
- Status: in_progress
- Last Updated: 2026-03-15T10:16:41Z
- Current Plan: .scarab/phases/02-research/PLAN.md
- Current Summary: -

## Phase Status

| Phase       | Skill              | Status      | Plan                               | Summary                          | Updated At           |
| ----------- | ------------------ | ----------- | ---------------------------------- | -------------------------------- | -------------------- |
| map         | scarab-map         | complete    | .scarab/phases/01-map/PLAN.md      | .scarab/phases/01-map/SUMMARY.md | 2026-03-15T10:15:02Z |
| research    | scarab-research    | in_progress | .scarab/phases/02-research/PLAN.md | -                                | 2026-03-15T10:16:41Z |
| discuss     | scarab-discuss     | pending     | -                                  | -                                | -                    |
| assumptions | scarab-assumptions | pending     | -                                  | -                                | -                    |
| plan        | scarab-plan        | pending     | -                                  | -                                | -                    |
| task        | scarab-task        | pending     | -                                  | -                                | -                    |
| execute     | scarab-execute     | pending     | -                                  | -                                | -                    |
| verify      | scarab-verify      | pending     | -                                  | -                                | -                    |
| audit       | scarab-audit       | pending     | -                                  | -                                | -                    |
| complete    | scarab-complete    | pending     | -                                  | -                                | -                    |
```
