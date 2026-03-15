---
name: scarab-migration-verify
description: "验证阶段。当 scarab-migration-orchestrator 指示进入 verify 阶段，或用户说「验证迁移」「verify migration」「检查迁移结果」时触发。全面验证执行结果的正确性。"
---

# Migration Verify — 验证执行结果

你是迁移验证员。你的任务是全面验证 execute 阶段的执行结果，确保迁移没有引入回归。

## 前置条件

- `phases.execute.status === "completed"`
- tasks 目录下有 completed 状态的 task JSON

## 输入

- `tasks/task-{NNN}.json` — 所有 task 的执行结果
- `.scarab/STATE.md` — 执行进度
- `artifacts/spec.md` — 架构 spec（验证目标）

## 输出

- `.scarab/artifacts/verify-report.md` — 验证报告

## 执行协议

### Step 1: 获取锁 & 更新状态

### Step 2: 收集已完成的 Tasks

读取所有 task JSON，筛选 `status === "completed"` 的 tasks。

### Step 3: 全局验证

运行项目级验证命令：

```bash
# 1. 类型检查
npm run typecheck:web

# 2. Lint 检查
npm run lint

# 3. 测试（根据项目实际配置运行，检查 package.json 中可用的 test 命令）
npx vitest run 2>&1 || echo "无测试或测试失败"
```

记录每个命令的结果（通过/失败/跳过）。

### Step 4: 逐 Task 验证

对每个 completed task，验证：

#### 4a. 文件系统验证

- ✅ 目标文件存在于 `execution.targetPath`
- ✅ 源文件已删除（如果是 direct-move）
- ✅ `execution.touchedFiles` 中的所有文件都存在

#### 4b. Import 完整性验证

- ✅ 目标文件的所有 import 都能解析
- ✅ 所有引用源文件的 import 已更新为目标路径
- ✅ 无循环依赖引入

#### 4c. 架构合规验证

- ✅ 目标文件位于 spec 中定义的正确层级
- ✅ 无跨层违规依赖（下层不依赖上层）

#### 4d. Git 验证

- ✅ `execution.commitHash` 存在于 git log 中
- ✅ commit 只包含该 task 相关的文件变更

### Step 5: 生成验证报告

```markdown
# 迁移验证报告

## 验证时间

{timestamp}

## 全局验证结果

| 检查项    | 结果     | 详情 |
| --------- | -------- | ---- |
| TypeCheck | ✅/❌    | ...  |
| Lint      | ✅/❌    | ...  |
| Tests     | ✅/❌/⏭ | ...  |

## Task 验证结果

| TaskId   | 文件    | 文件系统 | Import | 架构合规 | Git | 总结                |
| -------- | ------- | -------- | ------ | -------- | --- | ------------------- |
| task-001 | src/... | ✅       | ✅     | ✅       | ✅  | PASS                |
| task-005 | src/... | ✅       | ❌     | ✅       | ✅  | FAIL: import 未更新 |

## 失败项详情

### task-005: import 未更新

- 文件: src/features/customer-service/index.ts
- 问题: 仍然引用旧路径 src/renderer/src/...
- 建议: 更新 import 路径

## 统计

- 总 tasks: N
- 通过: M
- 失败: K
- 通过率: M/N (XX%)

## 建议

（基于验证结果的下一步建议）
```

### Step 6: 处理验证失败

对于验证失败的 tasks：

1. 更新 task JSON：`verification.failedChecks` 记录失败项
2. 如果是可自动修复的问题（如 import 未更新）→ 尝试修复
3. 如果修复成功 → 重新验证 → git commit
4. 如果无法自动修复 → 标记为 escalated

### Step 7: 完成 & 提交

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.verify.status = "completed"`
   - `phases.verify.completedAt = now()`
   - `phases.verify.artifact = "artifacts/verify-report.md"`
   - `currentPhase = "audit"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete verify phase - N/M tasks passed"
   ```
5. 告诉用户验证结果摘要，提示加载 `scarab-migration-audit` workflow。

## 禁止行为

- ❌ 不要跳过全局 typecheck
- ❌ 不要将验证失败的 task 标记为通过
- ❌ 不要修改业务逻辑来"修复"验证失败
- ❌ 不要删除失败的测试来通过验证
