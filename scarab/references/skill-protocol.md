# Scarab Skill Protocol

This protocol defines the required execution contract for all Scarab phase skills.

Every phase skill must follow these rules to keep orchestration deterministic, resumable, and auditable.

## Standard Skill Frontmatter

All phase skills must include this schema:

```yaml
---
name: scarab-{phase-id}
description: "..."
phase: { phase-id }
inputs: [list of required artifacts]
outputs: [list of produced artifacts]
---
```

Field requirements:

- `name`: must follow `scarab-{phase-id}`.
- `phase`: must match the routed phase ID from `STATE.md`.
- `inputs`: explicit required artifacts (state, prior summaries, references).
- `outputs`: explicit produced artifacts (`PLAN.md`, `SUMMARY.md`, others).

## Required Execution Sequence

1. Read `STATE.md` at start.
2. Acquire phase lock.
3. Update status to `in_progress`.
4. Do the phase work.
5. Write output artifacts.
6. Update `STATE.md` (phase complete, advance `current_phase`).
7. Release lock.
8. Create git commit.

No phase skill may reorder or skip these steps.

## Detailed Step Rules

### 1) Read State

- Read via `node scarab-tools.cjs state json`.
- Verify routed phase equals skill frontmatter `phase`.
- Abort with `failed` status if phase mismatch exists.

### 2) Acquire Phase Lock

- Lock scope: workflow + phase.
- Fail fast if lock exists and is active.
- For stale lock, follow orchestrator recovery policy.

### 3) Mark In Progress

- Set workflow status to `in_progress`.
- Record timestamp and current phase in state body.

### 4) Execute Work

- Follow phase `PLAN.md` task order and wave constraints.
- Respect checkpoints and pause when human input is required.
- Keep operations idempotent where possible.

### 5) Write Artifacts

Required outputs per normal phase:

- `PLAN.md` (if phase produces or updates plan)
- `SUMMARY.md` (mandatory completion artifact)
- phase-specific outputs declared in frontmatter

Artifact paths must use `.scarab/` conventions.

### 6) Update State

- Mark current phase row as `complete`.
- Update plan/summary links and timestamps.
- Advance `current_phase` to next phase when applicable.
- Synchronize frontmatter through `scarab-tools.cjs` operations.

### 7) Release Lock

- Always release lock on success.
- On failure, release lock after recording failure context.
- Never leave lock held after terminal return.

### 8) Git Commit

- Create one atomic commit for phase outputs and state updates.
- Commit message should identify phase and outcome.
- If commit is blocked by policy or environment, return explicit escalation note.

## Checkpoint and Resume Rules

- On checkpoint, set status to `blocked` and output resume instructions.
- Resume starts from last unfinished checkpoint/task.
- Do not regenerate completed artifacts unless invalidated.

## Failure Contract

On failure, skills must:

1. Persist error summary (what failed, where, why).
2. Update state status to `failed` or `blocked`.
3. Release lock.
4. Return retry guidance and escalation recommendation.

## Compliance Checklist

Before returning control to orchestrator, confirm:

- State was read at start.
- Lock lifecycle was respected.
- `SUMMARY.md` exists for completed phase.
- State reflects true phase status.
- Commit step executed or explicitly escalated.

Any missing item means protocol non-compliance.
