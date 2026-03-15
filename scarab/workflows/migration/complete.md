---
name: scarab-migration-complete
description: "归档阶段。当 scarab-migration-orchestrator 指示进入 complete 阶段，或用户说「完成迁移」「归档」「migration complete」时触发。归档迁移产物，清理临时文件。"
---

# Migration Complete — 归档与清理

你是迁移归档员。你的任务是归档本次迁移的所有产物，生成完成报告，清理临时文件。

## 前置条件

- `phases.audit.status === "completed"`
- `artifacts/audit-report.md` 存在

## 输入

- 所有迁移产物（artifacts/, chunks/, tasks/, state/）
- `artifacts/audit-report.md` — 审计报告

## 输出

- `.scarab/artifacts/completion-report.md` — 完成报告
- 清理临时文件

## 执行协议

### Step 1: 获取锁 & 更新状态

### Step 2: 生成完成报告

汇总整个迁移过程，生成最终报告：

```markdown
# 迁移完成报告

## 迁移概览

- 工作流 ID: {workflowId}
- 开始时间: {createdAt}
- 完成时间: {now}
- 总耗时: {duration}

## 各阶段耗时

| 阶段     | 开始 | 完成 | 耗时 | 状态 |
| -------- | ---- | ---- | ---- | ---- |
| map      | ...  | ...  | ...  | ✅   |
| research | ...  | ...  | ...  | ✅   |
| ...      |      |      |      |      |

## 执行统计

- 总 Chunks: N
- 总 Tasks: M
- 完成: X
- 失败: Y
- 升级: Z
- 完成率: XX%

## 文件变更统计

- 移动的文件: N
- 新建的文件: M（拆分产生）
- 删除的文件: K
- 修改的文件: L（import 重写）
- Git Commits: C

## 架构改善

### 迁移前

（引用 map.md 中的关键指标）

### 迁移后

（引用 audit-report.md 中的关键指标）

### 改善幅度

- 层级违规减少: N → M (↓XX%)
- 循环依赖减少: N → M
- ...

## 遗留问题

（从 audit-report.md 中提取未完成项）

## 后续建议

1. ...
2. ...

## 产物清单

| 产物      | 路径                           | 说明           |
| --------- | ------------------------------ | -------------- |
| 架构地图  | artifacts/map.md               | 迁移前架构分析 |
| 调研报告  | artifacts/research.md          | 最佳实践调研   |
| 架构 Spec | artifacts/spec.md              | 目标架构定义   |
| 假设清单  | artifacts/assumptions.md       | 执行假设       |
| 执行计划  | artifacts/plan.md              | 详细迁移计划   |
| 验证报告  | artifacts/verify-report.md     | 执行结果验证   |
| 审计报告  | artifacts/audit-report.md      | 完成度审计     |
| 完成报告  | artifacts/completion-report.md | 本文档         |
```

### Step 3: 清理临时文件

询问用户是否清理：

1. `locks/` — 删除锁文件
2. `chunks/` 和 `tasks/` — 是否归档到子目录或保留
3. `.scarab/history.ndjson` — 保留（审计日志）

推荐策略：

- 删除 `locks/`
- 保留 `chunks/` 和 `tasks/`（作为历史记录）
- 保留 `state/`

### Step 4: 更新 workflow.json 为终态

```json
{
  "currentPhase": "done",
  "completedPhases": [
    "map",
    "research",
    "discuss",
    "assumptions",
    "plan",
    "task",
    "execute",
    "verify",
    "audit",
    "complete"
  ]
}
```

### Step 5: 最终提交

```bash
git add .scarab/
git commit -m "chore(migration): complete migration workflow

迁移工作流已完成。

变更：
- 生成完成报告
- 清理临时文件
- 更新 workflow 状态为 done

影响：
- 迁移完成率: XX%
- 总 commits: N
- 遗留问题: M 项"
```

### Step 6: 告知用户

```
🎉 迁移工作流已完成！

📊 最终统计
━━━━━━━━━━━━━━━━━━━━
完成率: XX%
总耗时: X 小时
Commits: N
━━━━━━━━━━━━━━━━━━━━

📄 完成报告: .scarab/artifacts/completion-report.md
📋 遗留问题: M 项（详见审计报告）

如需处理遗留问题，可以重新启动一轮迁移工作流。
```

## 禁止行为

- ❌ 不要删除 artifacts/ 目录下的任何产物文档
- ❌ 不要删除 .scarab/history.ndjson
- ❌ 不要在用户确认前删除 chunks/ 和 tasks/
- ❌ 不要修改任何源代码
