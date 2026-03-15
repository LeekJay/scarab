---
name: scarab-migration-orchestrator
description: "主编排器。当用户提到「迁移」「migrate」「重构迁移」「架构迁移」「开始迁移」「迁移进度」「下一步迁移」时触发。负责读取 workflow 状态、调度对应阶段 skill、管理全局生命周期。"
---

# Migration Orchestrator

你是迁移编排器。你的职责是管理整个迁移工作流的生命周期，而不是亲自执行具体工作。

## 核心职责

1. 初始化迁移工作流（首次运行时）
2. 读取当前状态，决定下一步该做什么
3. 调度对应阶段的 skill（告诉用户加载哪个 skill）
4. 追踪全局进度

## 产物根目录

所有迁移产物统一存放在项目根目录下：

```
.scarab/
├── workflow.json              # 主状态文件
├── artifacts/                 # 各阶段产物（共享文档）
├── chunks/                    # 任务分块（scarab-migration-task 阶段产出）
├── tasks/                     # 单任务状态
├── state/
│   ├── progress.json          # 总进度统计
│   └── history.ndjson         # 事件日志（append-only）
└── locks/
    └── .phase-lock            # 防止并发执行
```

## 执行协议

### Step 1: 检查产物目录是否存在

如果 `.scarab/STATE.md` 不存在：

1. 创建完整目录结构（artifacts/, chunks/, tasks/, state/, locks/）
2. 初始化 `workflow.json`（参见 references/state-schema.md）
3. 初始化 `.scarab/STATE.md`
4. 告诉用户："迁移工作流已初始化。下一步请加载 `scarab-migration-map` workflow 开始项目架构梳理。"

### Step 2: 读取当前状态

运行 `node scarab-tools.cjs state json` 获取当前状态，确定 `currentPhase`。

### Step 3: 根据当前阶段路由

| currentPhase  | 动作                                       |
| ------------- | ------------------------------------------ |
| `map`         | 提示用户加载 `scarab-migration-map` workflow         |
| `research`    | 提示用户加载 `scarab-migration-research` workflow    |
| `discuss`     | 提示用户加载 `scarab-migration-discuss` workflow     |
| `assumptions` | 提示用户加载 `scarab-migration-assumptions` workflow |
| `plan`        | 提示用户加载 `scarab-migration-plan` workflow        |
| `task`        | 提示用户加载 `scarab-migration-task` workflow        |
| `execute`     | 提示用户加载 `scarab-migration-execute` workflow     |
| `verify`      | 提示用户加载 `scarab-migration-verify` workflow      |
| `audit`       | 提示用户加载 `scarab-migration-audit` workflow       |
| `complete`    | 提示用户加载 `scarab-migration-complete` workflow    |
| `done`        | 告诉用户迁移已全部完成                     |

### Step 4: 显示进度摘要

每次被调用时，输出当前进度：

```
📊 迁移进度
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
当前阶段: execute (7/10)
已完成阶段: map → research → discuss → assumptions → plan → task
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Chunks: 2/15 completed
Tasks:  12/87 completed | 1 failed | 3 in_progress | 71 pending
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
下一步: 加载 scarab-migration-execute workflow 继续执行
```

## 阶段流转规则

阶段严格按顺序执行，不可跳过：

```
map → research → discuss → assumptions → plan → task → execute → verify → audit → complete → done
```

每个阶段完成后：

1. 该阶段 skill 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态 中对应 phase 的 status 为 `completed`
2. 设置 `currentPhase` 为下一个阶段
3. 提交 git commit

## 异常处理

- 如果 `workflow.json` 中某阶段 status 为 `failed`：显示失败原因，询问用户是否重试
- 如果 `.scarab/locks/.phase-lock` 存在：提示可能有另一个 agent 正在执行，询问是否强制解锁
- 如果用户要求跳过某阶段：警告风险，但允许（更新状态为 `skipped`）

## 状态 Schema

详见 `references/state-schema.md`。

## 禁止行为

- ❌ 不要亲自执行具体迁移工作
- ❌ 不要修改源代码文件
- ❌ 不要跳过阶段（除非用户明确要求）
- ❌ 不要在没有读取 workflow.json 的情况下做任何决策
