# 迁移状态 Schema

本文档定义了迁移工作流中所有 JSON 状态文件的结构。所有 skill 必须严格遵守这些 schema。

## 1. workflow.json — 主状态文件

```json
{
  "workflowId": "migration-{YYYY-MM-DD}-{NNN}",
  "projectRoot": "/absolute/path/to/project",
  "createdAt": "ISO8601",
  "lastUpdated": "ISO8601",

  "phases": {
    "map": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "research": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "discuss": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "assumptions": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "plan": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "task": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "execute": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null,
      "currentChunk": null
    },
    "verify": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "audit": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    },
    "complete": {
      "status": "pending",
      "startedAt": null,
      "completedAt": null,
      "artifact": null,
      "failureReason": null
    }
  },

  "currentPhase": "map",
  "completedPhases": [],
  "failedPhases": [],
  "skippedPhases": []
}
```

### Phase Status 枚举

| Status        | 含义         |
| ------------- | ------------ |
| `pending`     | 未开始       |
| `in_progress` | 正在执行     |
| `completed`   | 已完成       |
| `failed`      | 执行失败     |
| `skipped`     | 用户要求跳过 |

### Phase 流转规则

```
pending → in_progress → completed
pending → in_progress → failed → in_progress (重试)
pending → skipped (用户要求)
```

## 2. progress.json — 总进度统计

```json
{
  "totalChunks": 0,
  "completedChunks": 0,
  "failedChunks": 0,
  "currentChunk": null,
  "totalTasks": 0,
  "completedTasks": 0,
  "failedTasks": 0,
  "escalatedTasks": 0,
  "inProgressTasks": 0,
  "pendingTasks": 0,
  "lastUpdated": "ISO8601"
}
```

此文件由 `scarab-migration-execute` 和 `scarab-migration-verify` 阶段实时更新。

## 3. chunk-{NNN}.json — 任务分块

```json
{
  "chunkId": "chunk-001",
  "order": 1,
  "status": "pending",
  "description": "人类可读的 chunk 描述",
  "tasks": [
    {
      "taskId": "task-001",
      "primaryFile": "src/path/to/file.ts",
      "description": "简要描述"
    }
  ],
  "prerequisiteChunks": [],
  "startedAt": null,
  "completedAt": null,
  "failureReason": null
}
```

### Chunk Status 枚举

| Status        | 含义                        |
| ------------- | --------------------------- |
| `pending`     | 未开始                      |
| `in_progress` | chunk 内 tasks 正在并行执行 |
| `completed`   | 所有 tasks 完成             |
| `partial`     | 部分 tasks 完成，部分失败   |
| `failed`      | 全部失败或关键 task 失败    |

### Chunk 流转规则

```
pending → in_progress → completed
pending → in_progress → partial (部分失败)
pending → in_progress → failed (全部失败)
```

## 4. task-{NNN}.json — 单任务状态

```json
{
  "taskId": "task-001",
  "chunkId": "chunk-001",
  "status": "pending",
  "primaryFile": "src/path/to/file.ts",
  "description": "迁移描述",

  "context": {
    "currentLayer": "renderer",
    "recommendedLayer": "platforms",
    "evidence": {},
    "readSet": [],
    "writeSet": []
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

### Task Status 枚举

| Status        | 含义               |
| ------------- | ------------------ |
| `pending`     | 未开始             |
| `in_progress` | 子 Agent 正在执行  |
| `completed`   | 执行 + 验证通过    |
| `failed`      | 执行或验证失败     |
| `escalated`   | 需要人工介入       |
| `skipped`     | 跳过（依赖失败等） |

### Task 流转规则

```
pending → in_progress → completed
pending → in_progress → failed → in_progress (重试, retryCount < maxRetries)
pending → in_progress → failed → escalated (重试耗尽)
pending → skipped (依赖 task 失败)
```

## 5. history.ndjson — 事件日志

每行一个 JSON 对象，append-only：

```json
{"timestamp":"ISO8601","event":"phase_started","phase":"map","detail":null}
{"timestamp":"ISO8601","event":"phase_completed","phase":"map","artifact":"artifacts/map.md"}
{"timestamp":"ISO8601","event":"chunk_started","chunkId":"chunk-001"}
{"timestamp":"ISO8601","event":"task_started","taskId":"task-001","chunkId":"chunk-001"}
{"timestamp":"ISO8601","event":"task_completed","taskId":"task-001","strategy":"direct-move","commitHash":"abc123"}
{"timestamp":"ISO8601","event":"task_failed","taskId":"task-002","reason":"typecheck failed"}
{"timestamp":"ISO8601","event":"chunk_completed","chunkId":"chunk-001","completedTasks":3,"failedTasks":0}
{"timestamp":"ISO8601","event":"git_commit","hash":"abc123","message":"refactor(migration): ..."}
```

### Event 类型

| Event                  | 触发时机               |
| ---------------------- | ---------------------- |
| `workflow_initialized` | 首次创建 workflow.json |
| `phase_started`        | 阶段开始执行           |
| `phase_completed`      | 阶段完成               |
| `phase_failed`         | 阶段失败               |
| `phase_skipped`        | 阶段被跳过             |
| `chunk_started`        | 开始执行一个 chunk     |
| `chunk_completed`      | chunk 执行完毕         |
| `task_started`         | 单个 task 开始         |
| `task_completed`       | 单个 task 完成         |
| `task_failed`          | 单个 task 失败         |
| `task_escalated`       | task 升级为人工处理    |
| `git_commit`           | 提交了一次 git commit  |
| `lock_acquired`        | 获取了 phase lock      |
| `lock_released`        | 释放了 phase lock      |

## 6. .phase-lock — 并发锁

纯文本文件，内容为：

```
{phase}:{timestamp}:{agent}
```

例如：`execute:2026-03-14T14:30:00Z:opencode`

如果锁文件存在超过 30 分钟，视为过期锁，可以安全删除。

## 状态更新原则

1. **先写临时文件，再原子重命名**：写 `workflow.json.tmp` → 重命名为 `workflow.json`
2. **每次状态变更都追加 history.ndjson**：保证可审计
3. **progress.json 由 execute/verify 阶段维护**：其他阶段不需要更新
4. **状态文件是 source of truth**：不要依赖内存状态，每次操作前重新读取文件
