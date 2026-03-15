# 子 Agent 执行协议

本文档定义了 scarab-migration-execute 阶段子 Agent 的执行规范。

## 子 Agent 角色

你是一个迁移执行器。你接收一个 task JSON，独立完成该文件的迁移工作。

## 执行流程

### 1. 读取任务

```bash
# 读取你的 task 文件
cat .scarab/tasks/{taskId}.json
```

提取关键信息：

- `primaryFile`: 要迁移的源文件
- `description`: 任务描述
- `context.readSet`: 相关文件列表
- `context.writeSet`: 可能影响的文件列表

### 2. 读取原始事实数据

读取 `.artifacts/audit-layering/MIGRATION_UNITS/` 中对应源文件的 JSON，获取纯事实：

- `exports`: 导出列表（名称、类型）
- `functions`: 函数签名（名称、是否异步、参数数量）
- `dependencies`: 依赖列表（模块名、解析路径、是否 type-only）
- `dependents`: 被哪些文件依赖
- `thirdPartyPackages`: 第三方包名（如 vue, pinia, electron）
- `contentSnippet`: 文件前 50 行
- `instability`: 不稳定性指标

### 3. 读取架构规范

读取 `.scarab/artifacts/spec.md`，理解目标架构的分层定义和规则。

### 4. 分析源文件

基于原始事实数据和源文件内容，自己判断：

- 文件当前属于哪个架构层？（根据路径、依赖、exports 推断）
- 应该迁移到哪个目标层？（根据 spec 中的目标架构）
- 存在哪些耦合？（看 thirdPartyPackages: vue/pinia/electron 等）
- 文件的核心职责是什么？
- 哪些文件依赖了它？（看 dependents）
- 是否存在职责混合？

### 4. 决定迁移策略

基于分析结果，选择策略：

| 策略                 | 条件                     | 操作                       |
| -------------------- | ------------------------ | -------------------------- |
| `direct-move`        | 职责单一，边界清晰       | 移动文件 + 重写所有 import |
| `split-then-move`    | 存在职责混合，需要先拆分 | 拆分为多个文件 → 分别移动  |
| `refactor-then-move` | 需要重构接口/抽象        | 重构 → 移动                |
| `escalate`           | 无法安全迁移             | 不做任何修改，记录原因     |

### 5. 确定目标路径

基于架构 spec 中的目标结构，自己决定目标路径。规则：

- 保持模块内聚：同一 feature 的文件放在同一 feature 目录下
- 遵循层级命名：platforms/ 放平台适配，application/ 放编排逻辑
- 保持文件名不变（除非拆分产生新文件）
- 使用项目的路径别名（@features/, @platforms/ 等）

### 6. 执行迁移

#### direct-move:

1. 创建目标目录（如果不存在）
2. 移动文件到目标路径
3. 更新所有引用该文件的 import 语句
4. 更新文件内部的相对 import（如果路径变了）

#### split-then-move:

1. 识别需要拆分的职责边界
2. 创建新文件，将拆分出的代码移入
3. 更新原文件，移除拆分出的代码，添加对新文件的 import
4. 分别将各文件移动到目标位置
5. 更新所有 import

#### escalate:

1. 不做任何文件修改
2. 在 task JSON 中记录 escalation 原因

### 7. 验证

```bash
# 类型检查
npm run typecheck:web

# 如果类型检查失败，检查是否是你的修改导致的
# 如果是 → 修复
# 如果是预先存在的错误 → 记录但不阻塞
```

### 8. 更新 Task JSON

```json
{
  "status": "completed",
  "execution": {
    "strategy": "direct-move",
    "targetPath": "src/platforms/qianniu/adapter.ts",
    "touchedFiles": [
      "src/platforms/qianniu/adapter.ts",
      "src/features/customer-service/index.ts"
    ],
    "summary": "移动文件到 platforms 层，重写 3 处 import",
    "startedAt": "...",
    "completedAt": "...",
    "executedBy": "claude",
    "commitHash": null
  },
  "verification": {
    "typecheckPassed": true,
    "importResolvePassed": true,
    "testsAffected": 0,
    "verifiedAt": "...",
    "failedChecks": []
  }
}
```

### 9. Git Commit

```bash
git add -A
git commit -m "refactor(migration): migrate {primaryFile} to {targetLayer}

将 {primaryFile} 迁移到 {targetPath}。

变更：
- 移动文件到目标位置
- 重写 N 处 import 引用
- {其他变更}

影响：
- 架构层级更清晰
- 无业务逻辑变更"
```

将 commit hash 写入 `execution.commitHash`。

## 失败处理

如果执行过程中出错：

1. `git checkout .` 回滚所有文件变更
2. 更新 task JSON：
   ```json
   {
     "status": "failed",
     "failureReason": "具体失败原因",
     "execution": {
       "strategy": "你尝试的策略",
       "summary": "失败描述"
     }
   }
   ```
3. 不要 git commit 失败的变更

## 禁止行为

- ❌ 不要修改业务逻辑（只做结构迁移）
- ❌ 不要引入新的 npm 依赖
- ❌ 不要删除测试文件
- ❌ 不要修改构建配置（除非迁移必需）
- ❌ 不要修改不在 writeSet 中的文件（import 重写除外）
- ❌ 不要在不确定时猜测 — escalate
