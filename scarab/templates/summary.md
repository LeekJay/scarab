# SUMMARY.md Format Specification

This document defines the standard format for Scarab phase summaries.

## Purpose

`SUMMARY.md` records completion output for one phase plan.

- It captures what was done and why it matters.
- It provides quick context for resume, audit, and handoff.
- Its existence is a completion signal for orchestrators.

## Required YAML Frontmatter

```yaml
---
phase: execute
plan: architecture-migration-p7
one_liner: "完成执行阶段核心任务并通过验证"
key_files: [src/a.ts, src/b.ts, .scarab/phases/07-execute/PLAN.md]
decisions:
  - "采用分波并行执行，先低风险后高风险"
metrics:
  tasks_total: 6
  tasks_completed: 6
  files_changed: 3
  verification_passed: true
---
```

Field definitions:

- `phase` (string): completed phase ID.
- `plan` (string): source plan ID.
- `one_liner` (string): concise completion statement.
- `key_files` (array[string]): files/artifacts most relevant to review.
- `decisions` (array[string]): major decisions made in this phase.
- `metrics` (object): measurable outcomes and completion counters.

## Body Structure

Body should use these sections in order:

1. `## What Was Done`
   - Completed tasks and achieved outcomes.
2. `## What Changed`
   - Concrete file or behavior changes.
3. `## Watch Outs`
   - Risks, follow-up needs, or operational cautions.

Recommended body style:

- Prefer concise bullet points.
- Focus on observable outcomes over implementation trivia.
- Include verification evidence references where useful.

## Completion Rule

`SUMMARY.md` presence indicates the plan is complete.

This rule is used by orchestrators for:

- resumption detection,
- phase transition checks,
- interrupted workflow recovery.

If a plan exists but `SUMMARY.md` is missing, status should not be treated as complete.

## Example SUMMARY.md

```markdown
---
phase: verify
plan: architecture-migration-p8
one_liner: "验证阶段完成，关键回归检查通过"
key_files:
  [.scarab/phases/08-verify/PLAN.md, .scarab/phases/08-verify/SUMMARY.md]
decisions:
  - "失败用例转入后续修复任务，不阻塞当前主线"
metrics:
  tasks_total: 4
  tasks_completed: 4
  files_changed: 2
  verification_passed: true
---

## What Was Done

- Executed all verification tasks defined in PLAN.md.
- Collected pass/fail results and documented outcomes.

## What Changed

- Updated verification matrix and final status markers.
- Linked evidence artifacts for audit traceability.

## Watch Outs

- One non-blocking warning remains for follow-up hardening.
```
