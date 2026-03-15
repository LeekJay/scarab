# Scarab User Guide

Universal multi-Agent orchestration framework. SKILL.md-native, tool-agnostic.

## Installation

```bash
npx scarab-ai
```

The installer prompts you to select:

1. Runtime: Claude Code / OpenCode / Codex CLI / All
2. Scope: Global (user-level) or Local (project-level)

## Supported Runtimes

| Runtime     | Command Syntax          | Config Location       |
| ----------- | ----------------------- | --------------------- |
| Claude Code | `/scarab:migration-map` | `~/.claude/`          |
| OpenCode    | `/scarab-migration-map` | `~/.config/opencode/` |
| Codex CLI   | `$scarab-migration-map` | `~/.codex/`           |

## Quick Start

### 1. Initialize a workflow

In your project directory:

```bash
node ~/.claude/scarab/bin/scarab-tools.cjs state init migration
```

This creates `.scarab/STATE.md` — the workflow state file.

### 2. Start the orchestrator

```
/scarab:migration-orchestrator
```

The orchestrator reads STATE.md, determines the current phase, and routes you to the correct workflow.

### 3. Or run individual phases

```
/scarab:migration-map          # Architecture mapping
/scarab:migration-research     # Best practices research
/scarab:migration-discuss      # Brainstorm with user → generate spec
/scarab:migration-assumptions  # Review Agent assumptions
/scarab:migration-plan         # Generate execution plan
/scarab:migration-task         # Split plan into chunks & tasks
/scarab:migration-execute      # Parallel sub-agent execution
/scarab:migration-verify       # Verify results
/scarab:migration-audit        # Audit completion status
/scarab:migration-complete     # Archive & cleanup
```

## Architecture

```
scarab/
├── bin/
│   ├── scarab-tools.cjs       # CLI tool (agents call via bash)
│   └── lib/
│       ├── core.cjs           # Utilities, model profiles
│       ├── state.cjs          # STATE.md read/write engine
│       └── frontmatter.cjs   # YAML frontmatter parser
├── workflows/
│   ├── orchestrator.md        # Framework orchestrator
│   └── migration/             # Migration workflow (built-in)
│       ├── orchestrator.md
│       ├── map.md
│       ├── research.md
│       ├── discuss.md
│       ├── assumptions.md
│       ├── plan.md
│       ├── task.md
│       ├── execute.md
│       ├── verify.md
│       ├── audit.md
│       ├── complete.md
│       └── references/
├── templates/                 # Format specifications
│   ├── state.md               # STATE.md format
│   ├── phase-prompt.md        # PLAN.md format
│   └── summary.md             # SUMMARY.md format
└── references/
    └── skill-protocol.md      # Phase skill standard protocol
```

## State Management

Scarab uses markdown as the source of truth. `.scarab/STATE.md` has two layers:

- YAML frontmatter (machine-readable, auto-synced)
- Markdown body (human-readable, agents edit this)

```markdown
---
workflow: migration
current_phase: map
status: in_progress
phases_total: 10
phases_completed: 2
progress_pct: 20
---

# Scarab Workflow State

## Current Position

Workflow: migration
Phase: 3 of 10 (discuss)
Status: In Progress
...
```

### CLI Commands

```bash
# State
scarab-tools state json              # STATE.md as JSON
scarab-tools state get <field>       # Get field value
scarab-tools state set <field> <val> # Set field value
scarab-tools state init <workflow>   # Initialize workflow

# Phase
scarab-tools phase current           # Current phase ID
scarab-tools phase complete <id>     # Mark phase done
scarab-tools phase list              # List all phases

# Workflow
scarab-tools workflow route          # Current phase + next skill
scarab-tools workflow status         # Status summary
```

## Sub-Agent Dispatch

The execute phase spawns parallel sub-agents. Dispatch is tool-agnostic:

- Claude Code: multiple `Agent` tool calls in one turn
- OpenCode: multiple `task` tool calls in one turn
- Codex CLI: natural language + `spawn_agents_on_csv` for batch

5 agent definitions are included:

| Agent             | Role                           |
| ----------------- | ------------------------------ |
| scarab-executor   | Migrates individual files      |
| scarab-planner    | Creates execution plans        |
| scarab-researcher | Researches best practices      |
| scarab-verifier   | Verifies migration results     |
| scarab-checker    | Reviews plans before execution |

## Adding Custom Workflows

Create a new directory under `scarab/workflows/your-workflow/` with phase `.md` files following the skill protocol in `scarab/references/skill-protocol.md`.

Each phase skill must:

1. Read STATE.md at start
2. Acquire phase lock
3. Update status to in_progress
4. Do the work
5. Write output artifacts
6. Update STATE.md
7. Release lock
8. Git commit

## Uninstall

```bash
npx scarab-ai --uninstall
```
