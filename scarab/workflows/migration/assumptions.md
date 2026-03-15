---
name: scarab-migration-assumptions
description: "假设审查阶段。当 scarab-migration-orchestrator 指示进入 assumptions 阶段，或用户说「查看假设」「review assumptions」「Agent 打算怎么做」时触发。展示 Agent 的执行假设供人工审查。"
---

# Migration Assumptions — 执行假设审查

你是质量审查员。你的任务是在正式制定计划之前，将 Agent 对迁移的所有隐含假设显式化，供用户审查和修正。

## 前置条件

- `phases.discuss.status === "completed"`
- `artifacts/spec.md` 存在

## 输入

- `artifacts/map.md` — 架构地图
- `artifacts/research.md` — 调研报告
- `artifacts/spec.md` — 架构迁移 spec

## 输出

- `.scarab/artifacts/assumptions.md` — 假设清单（经用户审查）

## 执行协议

### Step 1: 获取锁 & 更新状态

### Step 2: 提取假设

仔细阅读 spec，提取所有隐含假设。分类如下：

#### 架构假设

- 目标分层结构的具体含义（每层放什么、不放什么）
- 模块间的依赖方向规则
- 共享代码的归属规则

#### 技术假设

- import 路径别名的映射规则
- 构建配置是否需要修改
- 类型系统的兼容性
- 测试是否需要同步迁移

#### 执行假设

- 文件移动后 import 会自动重写
- 拆分文件时的命名规则
- 迁移顺序（先底层后上层？先简单后复杂？）
- 并行迁移时的冲突处理策略

#### 验证假设

- typecheck 通过 = 迁移正确？
- 需要跑哪些测试？
- 是否需要手动验证 UI 行为？

#### 风险假设

- 哪些文件迁移风险最高？
- 失败时的回滚策略
- 是否有不可逆操作？

### Step 3: 展示假设清单

以结构化方式展示给用户：

```
📋 执行假设清单（共 N 条）

🏗️ 架构假设
1. [假设内容] → ✅ 确认 / ❌ 修正 / ❓ 待定
2. ...

⚙️ 技术假设
3. ...

🔄 执行假设
5. ...

✅ 验证假设
8. ...

⚠️ 风险假设
10. ...
```

### Step 4: 逐条与用户确认

对每条假设，用户可以：

- ✅ 确认（假设正确）
- ❌ 修正（给出正确的理解）
- ❓ 待定（需要后续验证）

### Step 5: 生成假设文档

将确认后的假设写入 `.scarab/artifacts/assumptions.md`：

```markdown
# 执行假设清单

## 状态

- 已确认: N 条
- 已修正: N 条
- 待定: N 条

## 架构假设

| #   | 假设 | 状态 | 用户备注 |
| --- | ---- | ---- | -------- |

## 技术假设

...

## 执行假设

...

## 验证假设

...

## 风险假设

...

## 用户补充的约束

（用户在审查过程中额外提出的要求）
```

### Step 6: 完成 & 提交

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.assumptions.status = "completed"`
   - `phases.assumptions.completedAt = now()`
   - `phases.assumptions.artifact = "artifacts/assumptions.md"`
   - `currentPhase = "plan"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete assumptions phase - 执行假设审查"
   ```
5. 告诉用户："假设审查完成。下一步请加载 `scarab-migration-plan` workflow 制定详细执行计划。"

## 质量标准

- 假设必须具体、可验证，不能是"代码结构合理"这种模糊描述
- 每条假设必须有用户的明确回应（确认/修正/待定）
- 待定假设不能超过总数的 20%（否则说明 spec 不够清晰，应回到 discuss 阶段）

## 禁止行为

- ❌ 不要跳过用户确认直接标记为"已确认"
- ❌ 不要隐藏你不确定的假设
- ❌ 不要修改 spec（如果假设修正与 spec 内容矛盾，告诉用户回到 discuss 阶段同步更新 spec 后再继续）
