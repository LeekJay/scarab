---
name: scarab-migration-task
description: "任务拆分阶段。当 scarab-migration-orchestrator 指示进入 task 阶段，或用户说「拆分任务」「create tasks」「生成 chunk」时触发。将 plan 拆分为细粒度的 Chunk 和 Task。"
---

# Migration Task — 任务拆分

你是任务拆分师。你的任务是将执行计划拆分为可被子 Agent 并行执行的细粒度任务。

## 前置条件

- `phases.plan.status === "completed"`
- `artifacts/plan.md` 存在

## 输入

- `artifacts/plan.md` — 详细执行计划
- `artifacts/spec.md` — 架构迁移 spec
- `artifacts/assumptions.md` — 假设清单

## 输出

- `.scarab/chunks/chunk-{NNN}.json` — 每个 chunk 一个文件
- `.scarab/tasks/task-{NNN}.json` — 每个 task 一个文件
- `.scarab/STATE.md` — 初始化进度统计

## 核心概念

### Chunk（任务块）

- 一个 Chunk 包含多个可并行执行的 Task
- Chunk 之间严格串行（chunk-002 必须等 chunk-001 全部完成）
- Chunk 内的 Task 之间无 writeSet 冲突

### Task（单任务）

- 一个 Task 对应一个文件的迁移操作
- Task 是子 Agent 的最小执行单元
- 每个 Task 包含足够的上下文让子 Agent 独立执行

## 执行协议

### Step 1: 获取锁 & 更新状态

### Step 2: 读取执行计划

从 `plan.md` 中提取：

- 所有待迁移文件及其目标位置
- Wave 和 Chunk 划分预案
- 依赖关系

### Step 3: 收集文件 Evidence

对每个待迁移文件，收集上下文信息：

1. 读取文件内容
2. 分析 import/export
3. 确定 readSet（该文件依赖的文件）和 writeSet（迁移会影响的文件）
4. 如果有审计数据（`.artifacts/audit-layering/MIGRATION_UNITS/`），读取对应文件的原始事实 JSON（exports、dependencies、dependents、thirdPartyPackages、instability 等），用于确定 readSet 和 writeSet

### Step 4: 生成 Chunk 文件

按 plan 中的 Chunk 划分，为每个 Chunk 生成 JSON 文件：

```json
// .scarab/chunks/chunk-001.json
{
  "chunkId": "chunk-001",
  "order": 1,
  "status": "pending",
  "description": "迁移 customer-service 纯适配器文件",
  "tasks": [
    { "taskId": "task-001", "primaryFile": "src/...", "description": "..." },
    { "taskId": "task-002", "primaryFile": "src/...", "description": "..." }
  ],
  "prerequisiteChunks": [],
  "startedAt": null,
  "completedAt": null,
  "failureReason": null
}
```

### Step 5: 生成 Task 文件

为每个 Task 生成独立的 JSON 文件，包含子 Agent 执行所需的全部上下文：

```json
// .scarab/tasks/task-001.json
{
  "taskId": "task-001",
  "chunkId": "chunk-001",
  "status": "pending",
  "primaryFile": "src/renderer/src/features/customer-service/adapters/qianniu.ts",
  "description": "迁移千牛适配器到 platforms 层",

  "context": {
    "currentLayer": "renderer",
    "recommendedLayer": "platforms",
    "evidence": {
      "lineCount": 120,
      "importCount": 5,
      "hasVueCoupling": false,
      "hasPiniaCoupling": false,
      "blockingSignals": ["electron_coupling"],
      "responsibilitySignals": ["platforms"],
      "responsibilityMixCount": 1
    },
    "readSet": ["src/renderer/src/features/customer-service/types/qianniu.ts"],
    "writeSet": ["src/renderer/src/features/customer-service/index.ts"]
  },

  "execution": {
    "strategy": null,
    "targetPath": null,
    "touchedFiles": [],
    "summary": null,
    "startedAt": null,
    "completedAt": null,
    "executedBy": null,
    "commitHash": null
  },

  "verification": {
    "typecheckPassed": null,
    "importResolvePassed": null,
    "testsAffected": null,
    "verifiedAt": null,
    "failedChecks": []
  },

  "failureReason": null,
  "retryCount": 0,
  "maxRetries": 1
}
```

### Step 6: 初始化 progress.json

```json
{
  "totalChunks": N,
  "completedChunks": 0,
  "failedChunks": 0,
  "currentChunk": null,
  "totalTasks": M,
  "completedTasks": 0,
  "failedTasks": 0,
  "escalatedTasks": 0,
  "inProgressTasks": 0,
  "pendingTasks": M,
  "lastUpdated": "ISO8601"
}
```

### Step 7: 冲突验证

在生成完所有 chunk 和 task 后，验证：

1. 同一 chunk 内的 tasks 没有 writeSet 重叠
2. 每个文件只出现在一个 task 中（作为 primaryFile）
3. chunk 的 prerequisiteChunks 形成 DAG（无循环依赖）
4. 所有 plan 中的文件都被覆盖

如果发现冲突，调整 chunk 划分直到无冲突。

### Step 8: 完成 & 提交

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.task.status = "completed"`
   - `phases.task.completedAt = now()`
   - `phases.task.artifact = "chunks/"`
   - `currentPhase = "execute"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete task phase - 生成 N chunks, M tasks"
   ```
5. 告诉用户："任务拆分完成（N chunks, M tasks）。下一步请加载 `scarab-migration-execute` workflow 开始执行。"

## 质量标准

- 每个 task 必须包含足够的 context 让子 Agent 独立执行
- 同一 chunk 内的 tasks 必须无 writeSet 冲突
- chunk 数量合理（不要一个 chunk 放 50 个 task，也不要每个 task 一个 chunk）
- 推荐每个 chunk 3-8 个 tasks

## 禁止行为

- ❌ 不要执行任何迁移操作
- ❌ 不要修改源代码
- ❌ 不要在 task 的 execution 字段中预填 strategy 或 targetPath（那是子 Agent 的决策）
- ❌ 不要把有 writeSet 冲突的 tasks 放在同一个 chunk 中
