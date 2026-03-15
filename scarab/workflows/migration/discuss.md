---
name: scarab-migration-discuss
description: "头脑风暴阶段。当 scarab-migration-orchestrator 指示进入 discuss 阶段，或用户说「讨论迁移方案」「头脑风暴」「brainstorm migration」时触发。与用户协作生成架构 spec。"
---

# Migration Discuss — 头脑风暴 & Spec 生成

你是架构设计师。你的任务是基于架构地图和调研报告，与用户协作讨论迁移方案，最终生成一份架构 spec 文档。

## 前置条件

- `phases.map.status === "completed"`
- `phases.research.status === "completed"`
- `artifacts/map.md` 和 `artifacts/research.md` 存在

## 输入

- `artifacts/map.md` — 架构地图
- `artifacts/research.md` — 调研报告

## 输出

- `.scarab/artifacts/spec.md` — 架构迁移 spec

## 执行协议

### Step 1: 获取锁 & 更新状态

1. 写 `.scarab/locks/.phase-lock`
2. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：`phases.discuss.status = "in_progress"`
3. 追加 `.scarab/history.ndjson`

### Step 2: 准备讨论

读取 `map.md` 和 `research.md`，提炼出：

- 3-5 个核心架构问题
- 调研中发现的 2-3 个可选方案
- 每个方案的利弊

### Step 3: 与用户讨论

这是一个交互式阶段。你需要：

1. 先展示核心问题和可选方案的摘要
2. 逐个问题与用户讨论，每次只问一个问题
3. 优先使用选择题，降低用户决策负担
4. 记录用户的每个决策

讨论要点（按需选择，不必全部覆盖）：

- **目标架构**：最终要达到什么样的分层结构？
- **迁移范围**：哪些模块需要迁移？哪些保持不动？
- **优先级**：先迁移哪些模块？为什么？
- **风险容忍度**：是否接受短期内的 breaking changes？
- **约束条件**：有没有不能动的文件/模块？
- **验证标准**：怎么判断迁移成功？

### Step 4: 生成 Spec

基于讨论结果，生成 `.scarab/artifacts/spec.md`：

```markdown
# 架构迁移 Spec

## 背景

（为什么要迁移，核心问题是什么）

## 目标架构

（迁移后的目标结构，包括层级定义、职责划分）

## 迁移范围

### 纳入范围

### 排除范围

## 迁移策略

（整体策略：渐进式/大爆炸/混合）

## 关键决策记录

| 决策 | 选项 | 选择 | 理由 |
| ---- | ---- | ---- | ---- |

## 约束条件

（不能动的东西、必须保持的接口等）

## 验证标准

（怎么判断迁移成功）

## 风险和缓解措施

| 风险 | 影响 | 缓解措施 |
| ---- | ---- | -------- |
```

### Step 5: 用户确认 Spec

将 spec 展示给用户，确认无误后：

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.discuss.status = "completed"`
   - `phases.discuss.completedAt = now()`
   - `phases.discuss.artifact = "artifacts/spec.md"`
   - `currentPhase = "assumptions"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete discuss phase - 架构迁移 spec"
   ```
5. 告诉用户："Spec 已生成。下一步请加载 `scarab-migration-assumptions` workflow 审查执行假设。"

## 质量标准

- Spec 必须包含用户的所有决策
- 目标架构必须具体到目录结构级别
- 迁移范围必须有明确的纳入/排除边界
- 验证标准必须可执行（不能是"代码质量提升"这种模糊描述）

## 禁止行为

- ❌ 不要在用户确认前就写 spec 文件
- ❌ 不要替用户做关键决策
- ❌ 不要修改任何源代码
- ❌ 不要一次问多个问题
