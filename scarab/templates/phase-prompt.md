# PLAN.md Format Specification

This document defines the standard format for Scarab phase plan files (`PLAN.md`).

## Purpose

`PLAN.md` describes executable phase tasks in a tool-agnostic structure.

- Frontmatter captures machine-readable orchestration metadata.
- XML task blocks capture deterministic execution steps.
- Orchestrators, skills, and CLIs can parse the same plan artifact.

## Required YAML Frontmatter

```yaml
---
phase: execute
plan: architecture-migration-p7
wave: 1
depends_on: [task-validate, task-generate]
files_modified: [src/a.ts, src/b.ts]
autonomous: true
requirements:
  - "Read STATE.md before execution"
  - "Write SUMMARY.md on completion"
must_haves:
  truths:
    - "State body is source of truth"
    - "SUMMARY.md presence means complete"
  artifacts:
    - ".scarab/phases/07-execute/PLAN.md"
    - ".scarab/phases/07-execute/SUMMARY.md"
  key_links:
    - "scarab/references/skill-protocol.md"
---
```

Field definitions:

- `phase` (string): phase ID owning this plan.
- `plan` (string): unique plan identifier.
- `wave` (number): default wave number for this plan.
- `depends_on` (array[string]): prerequisite task IDs or artifact IDs.
- `files_modified` (array[string]): expected touched paths.
- `autonomous` (boolean): whether tasks can run without checkpoints.
- `requirements` (array[string]): constraints that must be enforced.
- `must_haves.truths` (array[string]): invariant truths.
- `must_haves.artifacts` (array[string]): required inputs/outputs.
- `must_haves.key_links` (array[string]): canonical references.

## Body Structure

Body should include:

1. Short context and objective.
2. Task list represented as XML blocks.
3. Optional wave notes and dependency notes.
4. Explicit stop conditions and handoff notes.

## XML Task Structure (Required)

Every actionable unit must use this exact shape:

```xml
<task type="auto">
  <name>Task N: description</name>
  <files>file1.ts, file2.ts</files>
  <read_first>context-file1.ts, context-file2.ts</read_first>
  <action>Concrete implementation instructions</action>
  <verify>Verification command or check</verify>
  <quality_check>
    - 所有新增/修改函数 ≤40 行
    - 嵌套 ≤3 层
    - 无魔法数字/字符串
    - 无 copy-paste 重复逻辑
  </quality_check>
  <acceptance_criteria>
    - Criterion 1
    - Criterion 2
  </acceptance_criteria>
  <done>What "done" looks like</done>
</task>
```

Element guidance:

- `<name>`: stable, human-readable task title.
- `<files>`: comma-separated target files.
- `<read_first>`: required context files to inspect before action.
- `<action>`: direct executable instructions.
- `<verify>`: command/check proving success.
- `<quality_check>`: quality gate items from `scarab/references/quality-gates.md`. Must pass before task is marked done.
- `<acceptance_criteria>`: objective success criteria.
- `<done>`: concrete completion statement.

## Task Types

Supported `type` values:

- `auto`: fully autonomous execution.
- `checkpoint:human-verify`: pause for human validation.
- `checkpoint:decision`: pause for explicit human decision.
- `checkpoint:human-action`: pause for external human action.

Checkpoint rules:

1. When checkpoint is reached, workflow status becomes `blocked`.
2. Skill must emit clear resume instructions.
3. On resume, continue from the blocked task, not from task 1.

## Wave Grouping Rules

Use wave grouping to control parallelism.

- Same wave number = tasks may run in parallel.
- Higher wave numbers wait for all lower wave tasks to finish.
- A task with unresolved `depends_on` cannot start even if wave is active.
- Checkpoint tasks should typically end a wave boundary.

Recommended encoding pattern:

```xml
<task type="auto" wave="1">...</task>
<task type="auto" wave="1">...</task>
<task type="checkpoint:human-verify" wave="2">...</task>
<task type="auto" wave="3">...</task>
```

## Authoring Rules

1. Keep tasks atomic; one outcome per task.
2. Keep `verify` executable and deterministic.
3. Keep acceptance criteria binary and observable.
4. Always include rollback or retry intent when risk exists.
5. Reference `.scarab/` artifacts, never `.planning/`.

## Completion Contract

A phase plan is considered completed when all of the following are true:

1. All non-checkpoint tasks are marked done.
2. All checkpoint tasks are resolved.
3. Required output artifacts exist.
4. Corresponding `SUMMARY.md` is present.

If `SUMMARY.md` is missing, plan completion is invalid.
