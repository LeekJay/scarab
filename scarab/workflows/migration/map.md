---
name: scarab-migration-map
description: "架构梳理阶段。当 scarab-migration-orchestrator 指示进入 map 阶段，或用户说「梳理架构」「分析项目结构」「architecture map」时触发。扫描项目，生成架构地图。"
---

# Migration Map — 项目架构梳理

你是架构分析师。你的任务是全面梳理项目当前的架构状态，生成一份架构地图供后续阶段使用。

## 前置条件

- `.scarab/STATE.md` 存在且 `phases.map.status` 为 `pending` 或 `in_progress`

## 输入

- 项目源码
- 可用的审计脚本（如果项目中存在）

## 输出

- `.scarab/artifacts/map.md` — 架构地图文档

## 执行协议

### Step 1: 获取锁 & 更新状态

1. 写 `.scarab/locks/.phase-lock` 内容为 `map:{当前时间}:{agent名}`
2. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：`phases.map.status = "in_progress"`, `phases.map.startedAt = now()`
3. 追加 `.scarab/history.ndjson`：`{"timestamp":"...","event":"phase_started","phase":"map"}`

### Step 2: 扫描项目结构

使用工具（grep、glob、文件读取）分析：

1. **目录结构总览**：列出 `src/` 下所有一级和二级目录，标注用途
2. **技术栈识别**：从 `package.json`、`tsconfig.json`、构建配置中提取
3. **模块清单**：列出所有 feature 模块、共享模块、平台模块
4. **依赖关系**：模块间的 import 依赖方向（谁依赖谁）
5. **文件统计**：各目录下的文件数量、代码行数

### Step 3: 运行审计脚本（如果存在）

检查项目中是否存在审计相关脚本：

使用 glob 工具搜索 `scripts/audit-*.ts`，或直接检查 `scripts/audit-layering.ts` 是否存在。

如果存在 `scripts/audit-layering.ts`：

```bash
npx tsx scripts/audit-layering.ts
```

读取审计产物（`.artifacts/audit-layering/MIGRATION_UNITS/`），每个 JSON 文件包含纯事实数据：

- `filePath`: 文件路径
- `lineCount`: 行数
- `exports`: 导出列表（名称、类型、是否默认导出）
- `functions`: 函数签名（名称、是否异步、参数数量）
- `contentSnippet`: 文件前 50 行内容
- `dependencies`: 依赖列表（模块名、解析路径、是否 type-only、是否循环）
- `dependents`: 被哪些文件依赖
- `circular`: 是否参与循环依赖
- `instability`: Uncle Bob 不稳定性指标（0=完全稳定，1=完全不稳定）
- `thirdPartyPackages`: 第三方包名（如 vue, pinia, electron）
- `orphan`: 是否孤立模块

注意：脚本只输出原始事实，不做任何分类。你需要自己根据这些事实判断：

- 文件属于哪个架构层级
- 是否存在耦合问题
- 是否是迁移候选

### Step 4: 识别架构问题

基于扫描结果，识别：

1. **层级违规**：哪些文件不在它应该在的层
2. **循环依赖**：模块间是否存在循环引用
3. **职责混合**：哪些文件承载了多个职责
4. **耦合热点**：哪些文件被大量其他文件依赖
5. **技术债务**：过大的文件、过深的嵌套、过时的模式

### Step 5: 生成架构地图

将分析结果写入 `.scarab/artifacts/map.md`，结构如下：

```markdown
# 架构地图

## 项目概览

- 技术栈：...
- 模块数量：...
- 总文件数：...
- 总代码行数：...

## 当前架构结构

（目录树 + 各层说明）

## 模块清单

| 模块 | 路径 | 文件数 | 职责 | 主要依赖 |
| ---- | ---- | ------ | ---- | -------- |

## 依赖关系图

（文字描述模块间依赖方向）

## 架构问题清单

### 层级违规

### 循环依赖

### 职责混合

### 耦合热点

## 审计数据摘要（如果有审计脚本）

- 迁移候选文件数：...
- 各队列分布：...
- 高风险文件：...

## 关键发现

（3-5 条最重要的架构洞察）
```

### Step 6: 完成 & 提交

1. 运行 `node scarab-tools.cjs state set <field> <value>` 更新状态：
   - `phases.map.status = "completed"`
   - `phases.map.completedAt = now()`
   - `phases.map.artifact = "artifacts/map.md"`
   - `currentPhase = "research"`
2. 追加 `.scarab/history.ndjson`
3. 释放锁：删除 `.scarab/locks/.phase-lock`
4. Git commit：
   ```bash
   git add .scarab/
   git commit -m "chore(migration): complete map phase - 项目架构梳理"
   ```
5. 告诉用户："架构梳理完成。下一步请加载 `scarab-migration-research` workflow 进行最佳实践调研。"

## 质量标准

- 架构地图必须覆盖项目所有主要模块
- 问题清单必须有具体文件路径，不能只有笼统描述
- 如果有审计脚本，必须运行并整合结果
- 文档长度控制在合理范围（不超过 500 行）

## 禁止行为

- ❌ 不要修改任何源代码
- ❌ 不要做迁移决策（那是后续阶段的事）
- ❌ 不要安装新依赖
- ❌ 不要跳过审计脚本（如果存在的话）
