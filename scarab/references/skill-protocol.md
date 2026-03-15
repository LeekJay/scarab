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
6. **Run quality gate checks** (see Quality Gate section).
7. Update `STATE.md` (phase complete, advance `current_phase`).
8. Release lock.
9. Create git commit.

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
- Quality gate checks passed (or violations documented).
- Commit step executed or explicitly escalated.

Any missing item means protocol non-compliance.

## Quality Gate

All phase skills that produce or modify code must run quality checks before marking phase complete. See `scarab/references/quality-gates.md` for the full standard.

### Mandatory Checks (code-producing phases)

Before step 7 (Update State), verify all changed files against:

- [ ] 所有函数 ≤40 行
- [ ] 嵌套 ≤3 层
- [ ] 无魔法数字/字符串（字面量已提取为常量）
- [ ] 无死代码
- [ ] 无 copy-paste 超过 2 次的重复逻辑
- [ ] 无 Stringly Typed（能用枚举/联合类型的地方不用字符串）
- [ ] 无 Boolean Blindness（无连续布尔参数）
- [ ] 注释与代码一致

### Gate Behavior

- 硬性禁令违规 → 阻断：必须修复后才能标记 phase complete
- 认知陷阱违规 → 警告：记录到 SUMMARY.md，不阻断
- 过度设计违规 → 建议：记录到 SUMMARY.md，由人工决定

### Non-Code Phases

研究、讨论、假设审查等不产生代码的阶段，跳过代码质量检查，但仍需确认产物完整性。
