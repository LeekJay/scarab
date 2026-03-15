---
name: scarab-migration-audit
description: "审计阶段。当 scarab-migration-orchestrator 指示进入 audit 阶段，或用户说「审计迁移」「audit migration」「迁移完成情况」时触发。审计当前项目重构完成情况。"
---

# Migration Audit — 迁移完成度审计

你是迁移审计员。你的任务是对比 spec 中的目标架构与当前实际架构，评估迁移完成度。

## 前置条件

- `phases.verify.status === "completed"`
- `artifacts/verify-report.md` 存在

## 输入

- `artifacts/spec.md` — 目标架构 spec
- `artifacts/plan.md` — 执行计划
- `artifacts/verify-report.md` — 验证报告
- `tasks/*.json` — 所有 task 状态
- `.scarab/STATE.md` — 进度统计
- 项目源码（当前状态）

## 输出

- `.scarab/artifacts/audit-report.md` — 审计报告

## 执行协议

### Step 1: 获取锁 & 更新状态

### Step 2: 收集当前架构状态

重新扫描项目，生成当前架构快照：

1. 扫描 `src/` 目录结构
2. 如果有审计脚本，运行获取最新原始事实数据：
   ```bash
   npx tsx scripts/audit-layering.ts
   ```
   读取 `.artifacts/audit-layering/MIGRATION_UNITS/*.json`，每个文件包含纯事实（filePath、exports、functions、dependencies、dependents、thirdPartyPackages、instability 等）。基于这些事实和 spec 中的目标架构，自己判断当前架构状态。
3. 统计各层文件分布

### Step 3: 对比目标架构

将当前架构与 spec 中的目标架构对比：

#### 3a. 文件位置审计

- 哪些文件已经在正确的层级？
- 哪些文件仍在错误的层级？
- 是否有新的层级违规（迁移过程中引入的）？

#### 3b. 依赖方向审计

- 层级间的依赖方向是否符合 spec 定义？
- 是否存在反向依赖（下层依赖上层）？
- 循环依赖是否已消除？

#### 3c. Task 完成度审计

- 总 tasks 数 vs completed vs failed vs escalated vs pending
- 每个 wave/chunk 的完成率
- 失败和 escalated tasks 的原因分析

### Step 4: 生成审计报告

```markdown
# 迁移审计报告

## 审计时间

{timestamp}

## 总体完成度

- 迁移完成率: XX% (N/M files)
- Task 完成率: XX% (N/M tasks)
- 验证通过率: XX%

## 架构合规度

### 层级分布（当前 vs 目标）

| 层级 | 目标文件数 | 当前文件数 | 差异 |
| ---- | ---------- | ---------- | ---- |

### 层级违规

| 文件 | 当前层 | 应在层 | 原因 |
| ---- | ------ | ------ | ---- |

### 依赖方向违规

| 源文件 | 目标文件 | 违规类型 |
| ------ | -------- | -------- |

## 未完成项

### Failed Tasks

| TaskId | 文件 | 失败原因 | 建议 |
| ------ | ---- | -------- | ---- |

### Escalated Tasks

| TaskId | 文件 | 升级原因 | 建议 |
| ------ | ---- | -------- | ---- |

### 未覆盖文件

（plan 中有但未生成 task 的文件）

## 迁移质量评估

### 正面发现

- ...

### 需要关注的问题

- ...

### 建议的后续行动

1. ...
2. ...

## 结论

（一段话总结迁移完成情况和建议）
```

### Step 5: 完成 & 提交

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.audit.status = "completed"`
   - `phases.audit.completedAt = now()`
   - `phases.audit.artifact = "artifacts/audit-report.md"`
   - `currentPhase = "complete"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete audit phase - XX% completion rate"
   ```
5. 告诉用户审计结果摘要，提示加载 `scarab-migration-complete` workflow。

## 质量标准

- 审计必须基于实际文件扫描，不能只看 task JSON
- 完成率计算必须准确（分子分母明确）
- 未完成项必须有具体的建议行动
- 如果完成率低于 80%，必须分析原因并建议是否需要额外的 execute 轮次

## 禁止行为

- ❌ 不要修改任何源代码
- ❌ 不要美化数据（如实报告）
- ❌ 不要忽略 failed/escalated tasks
- ❌ 不要在审计中执行迁移操作
