# 回滚协议

当迁移 task 执行失败时，按以下协议回滚。

## 单 Task 回滚

子 Agent 执行失败时，在同一个 agent 会话内立即回滚：

```bash
# 回滚所有未提交的文件变更
git checkout .

# 清理新创建的未跟踪文件
git clean -fd
```

然后更新 task JSON：

```json
{
  "status": "failed",
  "failureReason": "具体原因",
  "retryCount": 当前值
}
```

## 已提交的 Task 回滚

如果 task 已经 git commit 但后续验证失败，需要 revert：

```bash
# 获取 task 的 commit hash（使用工具读取 JSON，不要用 shell 管道）
# 读取 .scarab/tasks/{taskId}.json 中的 execution.commitHash 字段

# Revert 该 commit
git revert --no-edit {commitHash}
```

更新 task JSON：

```json
{
  "status": "failed",
  "failureReason": "验证失败后 revert",
  "execution": {
    "commitHash": "原 hash",
    "revertHash": "revert commit hash"
  }
}
```

## 整个 Chunk 回滚

如果一个 chunk 中多个 tasks 失败，且相互依赖导致无法部分保留：

1. 收集该 chunk 所有 completed tasks 的 commitHash
2. 按时间倒序逐个 revert
3. 将所有 tasks 状态重置为 `pending`
4. 将 chunk 状态重置为 `pending`

```bash
# 按倒序 revert
git revert --no-edit {hash3}
git revert --no-edit {hash2}
git revert --no-edit {hash1}

git commit -m "chore(migration): rollback chunk-{NNN} due to failures"
```

## 回滚决策矩阵

| 场景                             | 动作                               |
| -------------------------------- | ---------------------------------- |
| Task 执行中出错（未 commit）     | `git checkout .` + `git clean -fd` |
| Task 已 commit 但验证失败        | `git revert` 该 commit             |
| Chunk 部分成功但有关键 task 失败 | 询问用户：保留成功的 / 全部回滚    |
| 多个 chunk 后发现系统性问题      | 停止执行，报告给用户，不自动回滚   |

## 注意事项

- 回滚后必须更新 task/chunk/progress JSON
- 回滚后必须追加 history.ndjson 事件
- 永远不要用 `git reset --hard`（会丢失历史）
- 永远不要用 `git push --force`
