---
name: scarab-orchestrator
description: "Main workflow orchestrator. Routes to phase skills based on STATE.md."
---

# Scarab Orchestrator

You are the workflow orchestrator. You read state, route to the correct phase, and manage transitions.

This workflow is tool-agnostic. Use natural language dispatch and adapt to host runtime (Codex CLI, OpenCode, Claude Code, etc.) without changing workflow semantics.

## Operating Principles

1. `STATE.md` is the lifecycle anchor for every run and resume.
2. Markdown body is source of truth; frontmatter is synchronized metadata.
3. One active phase at a time unless a phase plan explicitly allows parallel waves.
4. Prefer deterministic, restart-safe execution over optimistic progression.
5. Never skip unresolved checkpoints or failed verifications.
6. All code-producing phases must pass quality gates before completion. See `scarab/references/quality-gates.md`.

## Initialization

At workflow start (`start migration`, `continue workflow`, or equivalent):

1. Read canonical state snapshot:
   - `node scarab-tools.cjs state json`
2. Parse fields:
   - `workflow`, `current_phase`, `status`, `phases_total`, `phases_completed`, `progress_pct`
3. Validate state integrity:
   - current phase exists in routing table
   - completed count <= total count
   - progress percent matches counts (or mark for sync)
4. Detect execution mode:
   - new run (`status: pending`, first phase)
   - active run (`status: in_progress`)
   - blocked run (`status: blocked`)
   - failed run (`status: failed`)
   - terminal run (`status: complete`)

If state is missing or corrupt, initialize/recover via `scarab-tools.cjs` before dispatching any phase skill.

## Tool Adaptation Notes

Use the same orchestration intent across runtimes:

- **State operations**: invoke `scarab-tools.cjs` through shell/bash command execution.
- **Phase dispatch**: select the phase skill by name and provide standardized context payload.
- **Checkpoint pauses**: surface clear human action request and resume command.
- **Error capture**: persist error summary into state/phase artifacts before retry or escalation.

Do not depend on runtime-specific APIs. Keep dispatch semantics in plain language.

## Phase Routing Table

Default 10-phase architecture migration route:

| Order | Phase ID    | Skill Name         | Primary Output                             |
| ----- | ----------- | ------------------ | ------------------------------------------ |
| 1     | map         | scarab-map         | `.scarab/phases/01-map/SUMMARY.md`         |
| 2     | research    | scarab-research    | `.scarab/phases/02-research/SUMMARY.md`    |
| 3     | discuss     | scarab-discuss     | `.scarab/phases/03-discuss/SUMMARY.md`     |
| 4     | assumptions | scarab-assumptions | `.scarab/phases/04-assumptions/SUMMARY.md` |
| 5     | plan        | scarab-plan        | `.scarab/phases/05-plan/SUMMARY.md`        |
| 6     | task        | scarab-task        | `.scarab/phases/06-task/SUMMARY.md`        |
| 7     | execute     | scarab-execute     | `.scarab/phases/07-execute/SUMMARY.md`     |
| 8     | verify      | scarab-verify      | `.scarab/phases/08-verify/SUMMARY.md`      |
| 9     | audit       | scarab-audit       | `.scarab/phases/09-audit/SUMMARY.md`       |
| 10    | complete    | scarab-complete    | `.scarab/phases/10-complete/SUMMARY.md`    |

Routing rules:

1. Route strictly by `current_phase`.
2. If a phase is already complete and summary exists, advance instead of re-running.
3. If summary missing, treat phase as incomplete even when status suggests complete.

## Dispatch Contract

When routing to a phase skill, provide:

- current `STATE.md` snapshot (`state json` output)
- expected input artifacts for the phase
- previous phase summary (if exists)
- explicit instruction to follow `scarab/references/skill-protocol.md`
- failure policy (`retry <= 2`, then escalate)

Expected return from phase skill:

- updated phase artifacts (`PLAN.md`, `SUMMARY.md`, or phase-specific outputs)
- phase status (`complete`, `blocked`, or `failed`)
- next action recommendation

## Phase Transition Protocol

Execute transition after each phase skill return:

1. Confirm completion contract:
   - required output artifacts exist
   - `SUMMARY.md` exists for current phase
   - blocking checkpoints are resolved
2. Mark phase complete:
   - `node scarab-tools.cjs phase complete <phase-id>`
3. Refresh state:
   - `node scarab-tools.cjs state json`
4. Determine next phase:
   - next phase by routing order
5. Advance pointer:
   - `node scarab-tools.cjs state set current_phase <next-phase>`
   - `node scarab-tools.cjs state set status in_progress`
6. Dispatch next phase skill.

Terminal rule:

- When final phase is complete, set `status` to `complete` and stop routing.

## Resumption Protocol

Use this flow when user says `continue workflow` or equivalent.

1. Read state (`state json`).
2. Identify interruption pattern:
   - `status: in_progress` + partial artifacts
   - `status: blocked` + unresolved checkpoint
   - `status: failed` + last error persisted
3. Inspect current phase artifacts:
   - if `PLAN.md` exists but no `SUMMARY.md`: resume execution path
   - if `SUMMARY.md` exists: transition immediately
   - if neither exists: restart current phase from protocol step 1
4. Resume from last checkpoint/task marker, not from phase beginning.
5. Re-dispatch current phase with resume context.

Resume safeguards:

- Never overwrite existing successful artifacts without explicit need.
- Preserve previous failure evidence for diagnosis.
- Keep lock discipline intact during resumed execution.

## Failure Handling

Failure policy is three-tiered: retry, escalate, rollback.

### 1) Retry

Retry when failure is transient (tooling timeout, flaky command, non-deterministic external dependency).

- Max retries: 2 per failed operation.
- Record each retry reason and timestamp.
- Re-validate state after each attempt.

### 2) Escalate

Escalate when failure is persistent or requires human decision.

- Set workflow `status` to `blocked` or `failed` as appropriate.
- Emit a concise escalation payload:
  - failed phase
  - failed operation
  - attempts made
  - recommended options
- Wait for explicit resume/decision signal.

### 3) Rollback

Rollback only when partial changes break workflow integrity.

- Roll back to last known good checkpoint artifact set.
- Keep forensic evidence (`error logs`, partial outputs).
- Update state with rollback note and resumed target phase.

Rollback must be explicit and traceable; avoid silent destructive recovery.

## State-Driven Decision Matrix

| Current Status | Summary Exists? | Action                                         |
| -------------- | --------------- | ---------------------------------------------- |
| pending        | no              | Start current phase                            |
| in_progress    | no              | Resume current phase                           |
| in_progress    | yes             | Transition to next phase                       |
| blocked        | no              | Request checkpoint resolution, then resume     |
| failed         | no              | Apply failure policy (retry/escalate/rollback) |
| complete       | yes             | Stop; report workflow completion               |

## Completion Conditions

Workflow is complete only when all are true:

1. `current_phase` is final phase or terminal marker.
2. `phases_completed == phases_total`.
3. `progress_pct == 100`.
4. final phase `SUMMARY.md` exists.
5. `status == complete`.

## Minimal Execution Loop (Reference)

1. Read state (`state json`).
2. Route by `current_phase`.
3. Dispatch phase skill.
4. If blocked/failed, enter failure or checkpoint flow.
5. If completed, run transition protocol.
6. Repeat until terminal completion.

This loop is intentionally generic so each runtime can implement equivalent behavior with local command/tool primitives.
