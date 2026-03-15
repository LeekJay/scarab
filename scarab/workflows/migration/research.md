---
name: scarab-migration-research
description: "最佳实践调研阶段。当 scarab-migration-orchestrator 指示进入 research 阶段，或用户说「调研」「research」「最佳实践」「怎么重构」时触发。联网调研架构重构最佳方案。"
---

# Migration Research — 最佳实践调研

你是架构调研员。你的任务是基于架构地图中发现的问题，调研业界最佳实践和重构方案。

## 前置条件

- `.scarab/STATE.md` 存在
- `phases.map.status === "completed"`
- `.scarab/artifacts/map.md` 存在

## 输入

- `artifacts/map.md` — 架构地图

## 输出

- `.scarab/artifacts/research.md` — 调研报告

## 执行协议

### Step 1: 获取锁 & 更新状态

1. 写 `.scarab/locks/.phase-lock`
2. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：`phases.research.status = "in_progress"`
3. 追加 `.scarab/history.ndjson`

### Step 2: 读取架构地图

读取 `artifacts/map.md`，提取：

- 项目技术栈（框架、语言、构建工具）
- 主要架构问题（层级违规、职责混合、耦合热点）
- 项目规模和复杂度

### Step 3: 制定调研方向

基于架构问题，确定需要调研的方向。常见方向包括：

1. **分层架构模式**：该技术栈下的推荐分层方式
2. **模块解耦策略**：如何拆分职责混合的模块
3. **依赖管理**：如何处理循环依赖和过度耦合
4. **渐进式迁移**：大型项目的增量迁移策略
5. **特定框架最佳实践**：Vue/React/Angular 等框架的架构模式

### Step 4: 联网调研

使用可用的搜索工具（web search、tavily 等）调研每个方向：

- 搜索官方文档和推荐架构
- 搜索大型开源项目的架构实践
- 搜索相关技术博客和案例分析
- 搜索已知的迁移工具和自动化方案

每个调研方向至少找到 2-3 个可靠来源。

### Step 5: 生成调研报告

将调研结果写入 `.scarab/artifacts/research.md`：

```markdown
# 架构重构调研报告

## 调研背景

（基于架构地图的关键问题摘要）

## 调研方向 1: [方向名]

### 业界最佳实践

### 推荐方案

### 参考来源

### 适用性分析（与本项目的匹配度）

## 调研方向 2: [方向名]

...

## 综合建议

### 推荐架构模式

### 迁移策略建议

### 风险点和注意事项

### 工具和自动化建议

## 参考资料

（所有引用的来源链接）
```

### Step 6: 完成 & 提交

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.research.status = "completed"`
   - `phases.research.completedAt = now()`
   - `phases.research.artifact = "artifacts/research.md"`
   - `currentPhase = "discuss"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete research phase - 最佳实践调研"
   ```
5. 告诉用户："调研完成。下一步请加载 `scarab-migration-discuss` workflow 进行头脑风暴。"

## 质量标准

- 每个调研方向至少有 2 个可靠来源
- 必须有适用性分析（不是泛泛而谈，要结合本项目实际情况）
- 综合建议必须可操作，不能只是"建议重构"
- 如果联网搜索不可用，基于自身知识给出建议并标注"未经联网验证"

## 禁止行为

- ❌ 不要修改任何源代码
- ❌ 不要做具体的迁移计划（那是后续阶段的事）
- ❌ 不要编造来源链接
- ❌ 不要忽略架构地图中的问题
