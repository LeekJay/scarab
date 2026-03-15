# Scarab

Universal multi-Agent orchestration framework. SKILL.md-native, tool-agnostic.

Works with **Claude Code**, **OpenCode**, and **Codex CLI** — same workflows, any runtime.

## What is Scarab?

Scarab is a filesystem-driven workflow engine for AI coding agents. It coordinates multi-phase, multi-agent workflows using markdown files as both instructions and state.

- **Markdown as state** — `.scarab/STATE.md` is human-readable and git-trackable
- **SKILL.md native** — workflows are plain markdown, no proprietary format
- **Tool-agnostic dispatch** — sub-agents spawn via whatever mechanism your runtime provides
- **Wave-based parallelism** — tasks grouped into waves; same wave runs in parallel
- **Resumable** — interrupted workflows resume from the last checkpoint

## Install

```bash
npx scarab-ai
```

Select your runtime and scope. Scarab copies workflows, agents, and CLI tools to the right config directory.

## Quick Start

```bash
# 1. Initialize a workflow in your project
node ~/.claude/scarab/bin/scarab-tools.cjs state init migration

# 2. Start the orchestrator
/scarab:migration-orchestrator
```

The orchestrator reads `.scarab/STATE.md`, determines the current phase, and routes to the correct workflow.

## Built-in: Migration Workflow

A 10-phase architecture migration workflow:

| Phase       | Command                         | What it does                            |
| ----------- | ------------------------------- | --------------------------------------- |
| map         | `/scarab:migration-map`         | Scan project, generate architecture map |
| research    | `/scarab:migration-research`    | Research best practices                 |
| discuss     | `/scarab:migration-discuss`     | Brainstorm with user, generate spec     |
| assumptions | `/scarab:migration-assumptions` | Review Agent assumptions                |
| plan        | `/scarab:migration-plan`        | Generate execution plan                 |
| task        | `/scarab:migration-task`        | Split plan into chunks & tasks          |
| execute     | `/scarab:migration-execute`     | Parallel sub-agent execution            |
| verify      | `/scarab:migration-verify`      | Verify results                          |
| audit       | `/scarab:migration-audit`       | Audit completion status                 |
| complete    | `/scarab:migration-complete`    | Archive & cleanup                       |

## CLI Tool

Agents call `scarab-tools.cjs` via bash for structured state access:

```bash
scarab-tools state json              # STATE.md → JSON
scarab-tools state get Status        # Get field value
scarab-tools state set Status "In Progress"
scarab-tools phase current           # Current phase ID
scarab-tools phase complete map      # Mark phase done
scarab-tools workflow route          # Routing info
scarab-tools workflow status         # Status summary
```

## Project Structure

```
scarab/
├── bin/install.js              # npm installer (multi-runtime)
├── agents/                     # Sub-agent definitions (5)
├── commands/scarab/            # Claude Code command stubs (11)
├── docs/USER-GUIDE.md
├── scarab/
│   ├── bin/
│   │   ├── scarab-tools.cjs   # CLI entry point
│   │   └── lib/               # core, state, frontmatter modules
│   ├── workflows/
│   │   ├── orchestrator.md    # Framework orchestrator
│   │   └── migration/         # Built-in migration workflow (11 phases)
│   ├── templates/             # STATE.md, PLAN.md, SUMMARY.md specs
│   └── references/            # Skill protocol standard
└── package.json
```

## Runtime Support

| Runtime     | Commands              | Install Location      |
| ----------- | --------------------- | --------------------- |
| Claude Code | `/scarab:migration-*` | `~/.claude/`          |
| OpenCode    | `/scarab-migration-*` | `~/.config/opencode/` |
| Codex CLI   | `$scarab-migration-*` | `~/.codex/`           |

## Adding Custom Workflows

1. Create `scarab/workflows/your-workflow/` with phase `.md` files
2. Follow the protocol in `scarab/references/skill-protocol.md`
3. Each phase: read state → acquire lock → do work → update state → commit

## Uninstall

```bash
npx scarab-ai --uninstall
```

## License

MIT
