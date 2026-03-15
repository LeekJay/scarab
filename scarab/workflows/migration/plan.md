---
name: scarab-migration-plan
description: "执行计划阶段。当 scarab-migration-orchestrator 指示进入 plan 阶段，或用户说「制定计划」「migration plan」「执行计划」时触发。基于 spec 和假设生成详细的迁移执行计划。"
---

# Migration Plan — 详细执行计划

你是迁移规划师。你的任务是基于 spec 和假设清单，生成一份详细的、可执行的迁移计划。

## 前置条件

- `phases.assumptions.status === "completed"`
- `artifacts/spec.md` 和 `artifacts/assumptions.md` 存在

## 输入

- `artifacts/map.md` — 架构地图
- `artifacts/spec.md` — 架构迁移 spec
- `artifacts/assumptions.md` — 假设清单

## 输出

- `.scarab/artifacts/plan.md` — 详细执行计划

## 执行协议

### Step 1: 获取锁 & 更新状态

1. 写 `.scarab/locks/.phase-lock`
2. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：`phases.plan.status = "in_progress"`
3. 追加 `.scarab/history.ndjson`

### Step 2: 分析迁移范围

基于 spec 中的迁移范围，结合架构地图中的文件清单：

1. 列出所有需要迁移的文件
2. 分析文件间的依赖关系
3. 识别可以并行迁移的文件组（无 writeSet 冲突）
4. 识别必须串行迁移的文件（有依赖关系）

如果项目中有审计脚本，运行它获取原始事实数据：

```bash
npx tsx scripts/audit-layering.ts
```

读取 `.artifacts/audit-layering/MIGRATION_UNITS/*.json`，每个文件包含纯事实（filePath、exports、functions、dependencies、dependents、thirdPartyPackages、instability 等）。基于这些事实和 spec 中的目标架构，自己判断每个文件的迁移策略。

### Step 3: 确定迁移顺序

基于依赖分析，确定迁移顺序原则：

1. **叶子节点优先**：先迁移没有被其他文件依赖的文件
2. **低风险优先**：先迁移简单文件（纯移动），再处理复杂文件（需要拆分）
3. **模块内聚**：同一模块的文件尽量在同一批次迁移
4. **并行最大化**：无冲突的文件尽量放在同一 chunk 并行执行

### Step 4: 生成执行计划

写入 `.scarab/artifacts/plan.md`：

```markdown
# 迁移执行计划

## 计划概览

- 总文件数: N
- 预计 Chunk 数: M
- 预计迁移策略分布:
  - 直接移动: X 个文件
  - 拆分后移动: Y 个文件
  - 重构后移动: Z 个文件
  - 需人工介入: W 个文件

## 迁移顺序

### Wave 1: 基础层迁移（无依赖的叶子文件）

| 文件 | 当前位置 | 目标位置 | 预计策略 | 风险等级 |
| ---- | -------- | -------- | -------- | -------- |

### Wave 2: 适配器层迁移

...

### Wave N: 核心模块迁移（高风险）

...

## Chunk 划分预案

（哪些文件可以并行，哪些必须串行）

### Chunk 1: [描述]

- 并行度: 3
- 文件列表: ...
- 前置依赖: 无

### Chunk 2: [描述]

- 并行度: 2
- 文件列表: ...
- 前置依赖: Chunk 1

## 风险文件清单

（需要特别注意的高风险文件）

| 文件 | 风险原因 | 缓解措施 |
| ---- | -------- | -------- |

## 验证检查点

（每个 Wave 完成后需要验证什么）

## 回滚策略

（如果某个 Chunk 失败，如何回滚）

## 预计工作量

- 预计总 Chunk 数: M
- 预计每 Chunk 平均 Task 数: K
- 预计总耗时: ...
```

### Step 5: 完成 & 提交

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.plan.status = "completed"`
   - `phases.plan.completedAt = now()`
   - `phases.plan.artifact = "artifacts/plan.md"`
   - `currentPhase = "task"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete plan phase - 详细执行计划"
   ```
5. 告诉用户："执行计划已生成。下一步请加载 `scarab-migration-task` workflow 将计划拆分为可执行任务。"

## 质量标准

- 每个文件必须有明确的目标位置和预计策略
- Chunk 划分必须考虑 writeSet 冲突（同一文件不能出现在并行 tasks 中）
- 高风险文件必须有缓解措施
- 计划必须可增量执行（任何时候中断都能恢复）

## 禁止行为

- ❌ 不要执行任何迁移操作
- ❌ 不要修改源代码
- ❌ 不要忽略 assumptions.md 中的约束
- ❌ 不要把有依赖关系的文件放在同一个并行 chunk 中
