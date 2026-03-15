#!/usr/bin/env node

/**
 * Scarab CLI Tool
 *
 * Called by AI agents via bash to manage workflow state.
 * Usage: node scarab-tools.cjs <command> [args...]
 */

const fs = require("fs");
const path = require("path");
const core = require("./lib/core.cjs");
const state = require("./lib/state.cjs");

const COMMANDS = {
  // State management
  state: {
    json: cmdStateJson,
    get: cmdStateGet,
    set: cmdStateSet,
    init: cmdStateInit,
  },

  // Phase management
  phase: {
    current: cmdPhaseCurrent,
    complete: cmdPhaseComplete,
    list: cmdPhaseList,
  },

  // Workflow routing
  workflow: {
    route: cmdWorkflowRoute,
    status: cmdWorkflowStatus,
  },

  // Utility
  version: cmdVersion,
  help: cmdHelp,
};

function main() {
  const args = process.argv.slice(2);

  if (args.length === 0) {
    cmdHelp();
    process.exit(0);
  }

  const [cmd, subcmd, ...rest] = args;

  // Handle top-level commands
  if (cmd === "version") {
    cmdVersion();
    return;
  }

  if (cmd === "help") {
    cmdHelp();
    return;
  }

  // Handle nested commands
  const cmdGroup = COMMANDS[cmd];
  if (!cmdGroup) {
    console.error(`Unknown command: ${cmd}`);
    console.error('Run "scarab-tools help" for usage.');
    process.exit(1);
  }

  if (typeof cmdGroup === "function") {
    cmdGroup(...rest);
    return;
  }

  const handler = cmdGroup[subcmd];
  if (!handler) {
    console.error(`Unknown subcommand: ${cmd} ${subcmd}`);
    console.error(`Available: ${Object.keys(cmdGroup).join(", ")}`);
    process.exit(1);
  }

  handler(...rest);
}

// =================
// State Commands
// =======================

function cmdStateJson() {
  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project (no .scarab/ found)");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");

  if (!fs.existsSync(statePath)) {
    console.error("Error: STATE.md not found");
    process.exit(1);
  }

  const json = state.stateToJson(statePath);
  console.log(JSON.stringify(json, null, 2));
}

function cmdStateGet(field) {
  if (!field) {
    console.error("Usage: scarab-tools state get <field>");
    process.exit(1);
  }

  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");
  const { body } = state.readStateMd(statePath);
  const value = state.stateExtractField(body, field);

  if (value === null) {
    console.error(`Field not found: ${field}`);
    process.exit(1);
  }

  console.log(value);
}

function cmdStateSet(field, value) {
  if (!field || value === undefined) {
    console.error("Usage: scarab-tools state set <field> <value>");
    process.exit(1);
  }

  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");
  const { body } = state.readStateMd(statePath);
  const updated = state.stateUpdateField(body, field, value);

  state.writeStateMd(statePath, updated, cwd);
  console.log(`Updated ${field} = ${value}`);
}

function cmdStateInit(workflowName) {
  if (!workflowName) {
    console.error("Usage: scarab-tools state init <workflow-name>");
    process.exit(1);
  }

  const cwd = process.cwd();
  const scarabRoot = path.join(cwd, ".scarab");

  if (fs.existsSync(scarabRoot)) {
    console.error("Error: .scarab/ already exists");
    process.exit(1);
  }

  core.ensureDir(scarabRoot);

  // Default phases for migration workflow
  const phases = [
    { id: "map", name: "Architecture Map" },
    { id: "research", name: "Research" },
    { id: "discuss", name: "Discuss & Spec" },
    { id: "assumptions", name: "Assumptions" },
    { id: "plan", name: "Execution Plan" },
    { id: "task", name: "Task Generation" },
    { id: "execute", name: "Execute" },
    { id: "verify", name: "Verify" },
    { id: "audit", name: "Audit" },
    { id: "complete", name: "Complete" },
  ];

  state.initStateMd(scarabRoot, workflowName, phases);
  console.log(`Initialized Scarab workflow: ${workflowName}`);
  console.log(`State file: ${path.join(scarabRoot, "STATE.md")}`);
}

// ==============
// Phase Commands
// ==================

function cmdPhaseCurrent() {
  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");
  const json = state.stateToJson(statePath);

  console.log(json.current_phase || "unknown");
}

function cmdPhaseComplete(phaseId) {
  if (!phaseId) {
    console.error("Usage: scarab-tools phase complete <phase-id>");
    process.exit(1);
  }

  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");
  let { body } = state.readStateMd(statePath);

  // Update phase status in the table
  // This is a simplified implementation - real version would parse the table
  body = body.replace(
    new RegExp(`(\\| \\d+ \\| ${phaseId} \\| )pending`, "i"),
    "$1completed",
  );

  // Update phases_completed count
  const json = state.stateToJson(statePath);
  const newCount = (json.phases_completed || 0) + 1;
  body = state.stateUpdateField(body, "phases_completed", newCount);

  // Update progress percentage
  const total = json.phases_total || 10;
  const pct = Math.round((newCount / total) * 100);
  body = state.stateUpdateField(body, "progress_pct", pct);

  state.writeStateMd(statePath, body, cwd);
  console.log(`Phase ${phaseId} marked as completed`);
}

function cmdPhaseList() {
  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");
  const { body } = state.readStateMd(statePath);

  // Extract phase table from markdown
  const tableMatch = body.match(/## Phase Status\n([\s\S]+?)(?=\n##|$)/);
  if (tableMatch) {
    console.log(tableMatch[1].trim());
  } else {
    console.error("Phase table not found in STATE.md");
    process.exit(1);
  }
}

// ============
// Workflow Commands
// ========================

function cmdWorkflowRoute() {
  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");
  const json = state.stateToJson(statePath);

  const currentPhase = json.current_phase;
  const status = json.status;

  console.log(
    JSON.stringify(
      {
        current_phase: currentPhase,
        status: status,
        next_skill: `scarab-${currentPhase}`,
      },
      null,
      2,
    ),
  );
}

function cmdWorkflowStatus() {
  const cwd = process.cwd();
  const scarabRoot = core.findArtifactRoot(cwd);

  if (!scarabRoot) {
    console.error("Error: Not in a Scarab project");
    process.exit(1);
  }

  const statePath = path.join(scarabRoot, "STATE.md");
  const json = state.stateToJson(statePath);

  console.log(`Workflow: ${json.workflow || "unknown"}`);
  console.log(`Current Phase: ${json.current_phase || "unknown"}`);
  console.log(`Status: ${json.status || "unknown"}`);
  console.log(
    `Progress: ${json.progress_pct || 0}% (${json.phases_completed || 0}/${json.phases_total || 0} phases)`,
  );
}

// ================
// Utility Commands
// =================

function cmdVersion() {
  console.log(`Scarab v${core.SCARAB_VERSION}`);
}

function cmdHelp() {
  console.log(
    `
Scarab CLI Tool v${core.SCARAB_VERSION}

Usage: scarab-tools <command> [args...]

Commands:
  state json         Output STATE.md as JSON
  state get <field>          Get a field value from STATE.md
  state set <field> <value>     Set a field value in STATE.md
  state init <workflow>     Initialize a new Scarab workflow

  phase current                 Get current phase ID
  phase complete <phase-id>     Mark a phase as completed
  phase list                List all phases with status

  workflow route             Get routing info (current phase + next skill)
  workflow status         Show workflow status summary

  version            Show version
  help                 Show this help
  `.trim(),
  );
}

// ====================
// Entry Point
// =================

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error("Error:", err.message);
    process.exit(1);
  }
}

module.exports = { main };
