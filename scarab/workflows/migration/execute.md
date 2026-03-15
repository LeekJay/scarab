---
name: scarab-migration-execute
description: "执行阶段。当 scarab-migration-orchestrator 指示进入 execute 阶段，或用户说「执行迁移」「开始执行」「execute migration」「迁移下一批」时触发。并行派发子 Agent 执行 chunk 内的 tasks。"
---

# Migration Execute — 并行执行迁移任务

你是迁移执行调度器。你的任务是按 chunk 顺序调度子 Agent 并行执行迁移 tasks，管理执行状态，处理失败和回滚。

## 前置条件

- `phases.task.status === "completed"`
- `.scarab/chunks/` 和 `.scarab/tasks/` 目录下有 JSON 文件
- `.scarab/STATE.md` 存在

## 输入

- `chunks/chunk-{NNN}.json` — 任务分块
- `tasks/task-{NNN}.json` — 单任务详情
- `.scarab/STATE.md` — 当前进度
- `artifacts/spec.md` — 架构 spec（子 Agent 需要）
- `artifacts/assumptions.md` — 假设清单（子 Agent 需要）

## 输出

- 更新 `tasks/task-{NNN}.json` 的 execution 和 verification 字段
- 更新 `chunks/chunk-{NNN}.json` 的 status
- 更新 `.scarab/STATE.md`
- 每个 task 完成后一次 git commit

## 执行协议

### Step 1: 获取锁 & 更新状态

1. 检查 `.scarab/locks/.phase-lock`，如果存在且未过期（30分钟内），停止并提示
2. 写锁文件
3. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：`phases.execute.status = "in_progress"`

### Step 2: 确定当前 Chunk

读取 `.scarab/STATE.md`，找到当前需要执行的 chunk：

1. 如果 `currentChunk` 不为 null 且对应 chunk status 为 `in_progress` → 恢复执行该 chunk
2. 否则找到第一个 status 为 `pending` 的 chunk（按 order 排序）
3. 如果所有 chunk 都已完成 → 阶段完成

### Step 3: 执行当前 Chunk

对当前 chunk 中的所有 pending tasks，**并行**派发子 Agent。

对 chunk 中每个 `status === "pending"` 的 task：

1. 读取 task JSON
2. 更新 task status 为 `"in_progress"`
3. 为该 task 构建子 Agent Prompt（见下方模板）
4. 派发子 Agent 执行迁移

**派发方式（通用）**：在同一轮回复中，为所有 pending tasks 同时发起子 Agent 调用，实现并行执行。每个子 Agent 独立处理一个 task，互不干扰。

> **宿主工具适配说明**：
>
> - **Claude Code**：使用 `Agent` 工具，每个 task 一次调用。如果项目中定义了 `.claude/agents/migration-worker.md` 子 Agent，优先使用它。在同一轮中发起多个 `Agent` 调用即可并行。
> - **OpenCode**：使用 `task` 工具，每个 task 一次调用。在同一轮中发起多个 `task` 调用即可并行。
> - **Codex CLI**：用自然语言描述并行迁移需求。对于大批量（10+ 文件），使用 `spawn_agents_on_csv` 工具，每行一个文件。

5. 记录每个子 Agent 的会话标识与 taskId 的映射，用于后续结果收集

### 子 Agent Prompt 模板

为每个子 Agent 构建以下 prompt：

```
你是迁移执行器。你的任务是迁移一个文件到正确的架构层。

## 架构规范
读取 .scarab/artifacts/spec.md 了解目标架构。

## 你的任务
读取 .scarab/tasks/{taskId}.json 获取任务详情。

关键信息：
- 源文件: {primaryFile}
- 任务描述: {description}
- readSet: {context.readSet}
- writeSet: {context.writeSet}

## 原始事实数据
读取 .artifacts/audit-layering/MIGRATION_UNITS/ 中对应的 JSON 文件，获取该文件的原始事实：
- exports: 导出列表
- functions: 函数签名
- dependencies: 依赖列表（含 thirdPartyPackages）
- dependents: 被谁依赖
- contentSnippet: 文件前 50 行
- instability: 不稳定性指标

基于这些原始事实和 spec 中的目标架构，自己判断：
- 该文件当前属于哪个架构层
- 应该迁移到哪个目标层
- 存在哪些耦合（看 thirdPartyPackages 和 dependencies）

## 执行步骤

1. 读取源文件，理解其职责和依赖
2. 决定迁移策略：
   - direct-move: 职责单一，直接移动 + 重写 import
   - split-then-move: 需要先拆分职责再移动
   - refactor-then-move: 需要先重构再移动
   - escalate: 无法安全迁移，需要人工介入
3. 执行迁移（直接修改文件）
4. 确保所有 import 路径正确
5. 运行验证：npm run typecheck:web
6. 更新 task JSON：
   - execution.strategy = 你选择的策略
   - execution.targetPath = 实际目标路径
   - execution.touchedFiles = 所有修改的文件列表
   - execution.summary = 一句话总结
   - execution.completedAt = 当前时间
   - execution.executedBy = "你的 agent 名称"
   - status = "completed"（如果成功）或 "failed"（如果失败）
7. Git commit：
   git add -A
   git commit -m "refactor(migration): migrate {primaryFile} to {targetLayer}"
8. 将 commit hash 写入 execution.commitHash

## 约束
- 不要修改业务逻辑
- 不要引入新依赖
- 不要修改不在 writeSet 中的文件（除非是 import 重写必需的）
- 如果不确定，设置 status = "escalated" 并写明原因

## 如果失败
- git checkout . 回滚所有变更
- 更新 task JSON：status = "failed", failureReason = 原因
```

### Step 4: 收集子 Agent 结果

等待所有子 Agent 完成后：

1. 读取每个 task JSON，检查 status
2. 统计：completed / failed / escalated
3. 更新 chunk status：
   - 全部 completed → `completed`
   - 部分 failed → `partial`
   - 全部 failed → `failed`
4. 更新 `.scarab/STATE.md`
5. 追加 `.scarab/history.ndjson`

### Step 5: 处理失败

对于 failed tasks：

- 如果 retryCount < maxRetries：重新派发子 Agent（retryCount + 1）
- 如果 retryCount >= maxRetries：标记为 escalated
- 如果用户设置了 stop-on-failure：停止执行，报告状态

### Step 6: 继续下一个 Chunk 或完成

- 如果还有 pending chunks → 更新 currentChunk，回到 Step 3
- 如果所有 chunks 完成 → 进入完成流程

### Step 7: 阶段完成

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.execute.status = "completed"`
   - `phases.execute.completedAt = now()`
   - `currentPhase = "verify"`
2. 释放锁
3. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete execute phase - N tasks completed, M failed"
   ```
4. 显示执行摘要：
   ```
   ✅ 执行阶段完成
   ━━━━━━━━━━━━━━━━━━━━
   Chunks: {completed}/{total}
   Tasks:  {completed} completed | {failed} failed | {escalated} escalated
   ━━━━━━━━━━━━━━━━━━━━
   下一步: 加载 scarab-migration-verify workflow 验证执行结果
   ```

## 恢复执行

如果执行中断（agent 会话结束、crash 等），重新加载此 skill 时：

1. 读取 `.scarab/STATE.md` 和 chunk/task JSON
2. 找到 status 为 `in_progress` 的 tasks → 重置为 `pending`（因为子 Agent 可能没完成）
3. 从 currentChunk 继续执行

## 禁止行为

- ❌ 不要自己直接执行迁移（必须通过子 Agent）
- ❌ 不要跳过 failed chunk 直接执行下一个（除非用户明确要求）
- ❌ 不要在子 Agent 未全部完成时就更新 chunk status
- ❌ 不要忘记每个 task 完成后 git commit
