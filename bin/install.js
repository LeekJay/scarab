#!/usr/bin/env node
/**
 * Scarab Installer
 * Installs Scarab workflows, agents, and CLI tools to the appropriate runtime directory.
 * Usage: npx scarab-ai
 */

"use strict";

const fs = require("fs");
const path = require("path");
const readline = require("readline");

const PKG_ROOT = path.resolve(__dirname, "..");
const SCARAB_SOURCE_DIR = path.join(PKG_ROOT, "scarab");
const AGENTS_SOURCE_DIR = path.join(PKG_ROOT, "agents");
const WORKFLOWS_DIR = path.join(SCARAB_SOURCE_DIR, "workflows");
const VERSION = readVersionFromPackage();

const FRONTMATTER_DELIMITER = "---";
const FRONTMATTER_LINE_SPLIT_RE = /\r?\n/;
const FRONTMATTER_DESCRIPTION_RE = /^description\s*:\s*(.+)$/i;
const OPENCODE_COMMAND_FILE_RE = /^scarab-.*\.md$/i;
const CODEX_SKILL_DIR_RE = /^scarab-(migration|agent)-/i;
const ESCAPE_BACKSLASH_RE = /\\/g;
const ESCAPE_DOUBLE_QUOTE_RE = /\"/g;
const SLUG_NON_ALNUM_RE = /[^a-z0-9]+/g;
const SLUG_EDGE_DASH_RE = /^-+|-+$/g;
const SLUG_MULTI_DASH_RE = /-{2,}/g;
const RUNTIME_ALL = "all";

const RUNTIME_META = {
  claude: {
    key: "claude",
    label: "Claude Code",
    globalPath: path.join(".claude"),
    localPath: path.join(".claude"),
  },
  opencode: {
    key: "opencode",
    label: "OpenCode",
    globalPath: path.join(".config", "opencode"),
    localPath: path.join(".opencode"),
  },
  codex: {
    key: "codex",
    label: "Codex CLI",
    globalPath: path.join(".codex"),
    localPath: path.join(".codex"),
  },
};
const RUNTIME_ORDER = Object.keys(RUNTIME_META);
const INSTALL_RUNTIME_HANDLERS = {
  [RUNTIME_META.claude.key]: installClaudeRuntime,
  [RUNTIME_META.opencode.key]: installOpenCodeRuntime,
  [RUNTIME_META.codex.key]: installCodexRuntime,
};
const AGENT_SKILL_CONTENT_WRITERS = {
  [RUNTIME_META.opencode.key]: formatOpenCodeAgentSkill,
  [RUNTIME_META.codex.key]: formatCodexAgentSkill,
};
const FALLBACK_UNINSTALL_HANDLERS = {
  [RUNTIME_META.claude.key]: uninstallClaudeFallback,
  [RUNTIME_META.opencode.key]: uninstallOpenCodeFallback,
  [RUNTIME_META.codex.key]: uninstallCodexFallback,
};

main().catch((error) => {
  console.error(`❌ Install failed: ${error.message}`);
  process.exitCode = 1;
});

async function main() {
  ensureSourceExists();

  const args = parseArgs(process.argv.slice(2));
  const uninstall = args.uninstall;
  const homeDir = process.env.HOME || process.env.USERPROFILE;
  if (!homeDir) {
    throw new Error("Cannot resolve home directory from HOME or USERPROFILE");
  }

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  try {
    const runtimeSelection =
      args.runtime || (await promptRuntimeSelection(rl, homeDir));
    const scope = args.scope || (await promptScopeSelection(rl));
    const selectedRuntimes = resolveRuntimeSelection(runtimeSelection);

    const results = [];
    for (const runtimeKey of selectedRuntimes) {
      const runtimeRoot = resolveRuntimeRoot(runtimeKey, scope, homeDir);
      const handler = uninstall ? uninstallRuntime : installRuntime;
      results.push(handler(runtimeKey, runtimeRoot, scope));
    }

    printPostInstallSummary(results, scope, uninstall);
  } finally {
    rl.close();
  }
}

function readVersionFromPackage() {
  const packageJsonPath = path.join(PKG_ROOT, "package.json");
  try {
    const raw = fs.readFileSync(packageJsonPath, "utf8");
    const json = JSON.parse(raw);
    return json.version || "0.0.0";
  } catch (_) {
    return "0.0.0";
  }
}

function parseArgs(argv) {
  const args = {
    uninstall: argv.includes("--uninstall"),
    runtime: null,
    scope: null,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--runtime" && argv[i + 1]) {
      args.runtime = argv[i + 1];
      i++;
    } else if (argv[i] === "--scope" && argv[i + 1]) {
      args.scope = argv[i + 1];
      i++;
    }
  }
  return args;
}

function ensureSourceExists() {
  if (!fs.existsSync(SCARAB_SOURCE_DIR)) {
    throw new Error(`Source directory not found: ${SCARAB_SOURCE_DIR}`);
  }
  if (!fs.existsSync(WORKFLOWS_DIR)) {
    throw new Error(`Migration workflow directory not found: ${WORKFLOWS_DIR}`);
  }
}

function detectRuntimes(homeDir) {
  const detected = {};
  for (const key of RUNTIME_ORDER) {
    const absolute = path.join(homeDir, RUNTIME_META[key].globalPath);
    detected[key] = fs.existsSync(absolute);
  }
  return detected;
}

async function promptRuntimeSelection(rl, homeDir) {
  const detected = detectRuntimes(homeDir);
  const options = RUNTIME_ORDER.map((runtimeKey) => ({
    value: runtimeKey,
    label: `${RUNTIME_META[runtimeKey].label}${
      detected[runtimeKey] ? " (detected)" : ""
    }`,
  }));
  options.push({ value: RUNTIME_ALL, label: "All of the above" });
  return promptSelection(rl, "Select runtime to install/uninstall:", options);
}

async function promptScopeSelection(rl) {
  const options = [
    { value: "global", label: "Global (user-level, ~/.<runtime>/)" },
    { value: "local", label: "Local (project-level, ./.<runtime>/)" },
  ];
  return promptSelection(rl, "Select install scope:", options);
}

function resolveRuntimeSelection(selection) {
  if (selection === RUNTIME_ALL) {
    return [...RUNTIME_ORDER];
  }
  return [selection];
}

function resolveRuntimeRoot(runtimeKey, scope, homeDir) {
  const meta = RUNTIME_META[runtimeKey];
  if (!meta) {
    throw new Error(`Unsupported runtime: ${runtimeKey}`);
  }
  if (scope === "global") {
    return path.join(homeDir, meta.globalPath);
  }
  return path.join(process.cwd(), meta.localPath);
}

function installRuntime(runtimeKey, runtimeRoot, scope) {
  const runtimeInstaller = INSTALL_RUNTIME_HANDLERS[runtimeKey];
  if (!runtimeInstaller) {
    throw new Error(`Unsupported runtime: ${runtimeKey}`);
  }

  const installedPaths = initializeRuntimeInstall(runtimeRoot);
  const workflows = getMigrationWorkflows();
  const summary = createInstallSummary(runtimeKey, runtimeRoot, scope);
  runtimeInstaller(runtimeRoot, workflows, installedPaths, summary);
  writeInstallManifest(runtimeRoot, {
    version: VERSION,
    runtimeKey,
    scope,
    installedPaths,
    generatedAt: new Date().toISOString(),
  });
  return summary;
}

function initializeRuntimeInstall(runtimeRoot) {
  ensureDirectory(runtimeRoot);
  const installedPaths = [];
  const scarabTarget = path.join(runtimeRoot, "scarab");
  copyDirectory(SCARAB_SOURCE_DIR, scarabTarget);
  installedPaths.push(scarabTarget);
  copyAgentsIntoScarab(scarabTarget, installedPaths);
  return installedPaths;
}

function copyAgentsIntoScarab(scarabTarget, installedPaths) {
  if (!fs.existsSync(AGENTS_SOURCE_DIR)) return;

  const agentFiles = listMarkdownFiles(AGENTS_SOURCE_DIR);
  if (agentFiles.length === 0) return;

  const agentsTarget = path.join(scarabTarget, "agents");
  ensureDirectory(agentsTarget);

  for (const fileName of agentFiles) {
    const source = path.join(AGENTS_SOURCE_DIR, fileName);
    const target = path.join(agentsTarget, fileName);
    fs.copyFileSync(source, target);
    installedPaths.push(target);
  }
}

function createInstallSummary(runtimeKey, runtimeRoot, scope) {
  return {
    runtimeKey,
    runtimeLabel: RUNTIME_META[runtimeKey].label,
    scope,
    location: runtimeRoot,
    mode: "install",
    scarabCopied: true,
    agentsCount: 0,
    commandCount: 0,
    codexSkillsCount: 0,
    convertedAgentSkillsCount: 0,
    usageCommands: [],
    usageHint: "  - Run migration phase",
  };
}

function installClaudeRuntime(runtimeRoot, workflows, installedPaths, summary) {
  summary.agentsCount = installClaudeAgents(runtimeRoot, installedPaths);
  summary.commandCount = generateClaudeCommandStubs(
    runtimeRoot,
    workflows,
    installedPaths,
  );
  generateStandaloneCommands("claude", runtimeRoot, installedPaths);
  summary.commandCount += 1;
  summary.usageCommands = [
    ...workflows.map((wf) => `/scarab:${wf.phase}`),
    "/scarab:quality",
  ];
}

function installOpenCodeRuntime(
  runtimeRoot,
  workflows,
  installedPaths,
  summary,
) {
  summary.commandCount = generateOpenCodeCommandStubs(
    runtimeRoot,
    workflows,
    installedPaths,
  );
  generateStandaloneCommands("opencode", runtimeRoot, installedPaths);
  summary.commandCount += 1;
  summary.convertedAgentSkillsCount = convertAgentSkills(
    summary.runtimeKey,
    runtimeRoot,
    installedPaths,
  );
  summary.usageCommands = [
    ...workflows.map((wf) => `/scarab-${wf.phase}`),
    "/scarab-quality",
  ];
}

function installCodexRuntime(runtimeRoot, workflows, installedPaths, summary) {
  summary.codexSkillsCount = generateCodexSkills(
    runtimeRoot,
    workflows,
    installedPaths,
  );
  generateStandaloneCommands("codex", runtimeRoot, installedPaths);
  summary.codexSkillsCount += 1;
  summary.convertedAgentSkillsCount = convertAgentSkills(
    summary.runtimeKey,
    runtimeRoot,
    installedPaths,
  );
  summary.usageCommands = [
    ...workflows.map((wf) => `scarab-${wf.phase}`),
    "scarab-quality",
  ];
  summary.usageHint = "";
}

function removeManifestPaths(manifestPath, runtimeRoot) {
  const removed = [];
  if (!fs.existsSync(manifestPath)) return removed;

  const manifest = safeReadJson(manifestPath);
  if (!manifest || !Array.isArray(manifest.installedPaths)) return removed;

  for (const target of manifest.installedPaths) {
    if (isInsideRoot(target, runtimeRoot) && fs.existsSync(target)) {
      removePath(target);
      removed.push(target);
    }
  }
  return removed;
}

function uninstallRuntime(runtimeKey, runtimeRoot, scope) {
  ensureDirectory(runtimeRoot);
  const scarabTarget = path.join(runtimeRoot, "scarab");
  const manifestPath = path.join(scarabTarget, "install-manifest.json");

  const removed = removeManifestPaths(manifestPath, runtimeRoot);
  if (removed.length === 0) {
    fallbackUninstall(runtimeKey, runtimeRoot, scarabTarget, removed);
  }

  return {
    runtimeKey,
    runtimeLabel: RUNTIME_META[runtimeKey].label,
    scope,
    location: runtimeRoot,
    mode: "uninstall",
    removedCount: removed.length,
    removedPaths: removed,
  };
}

function fallbackUninstall(runtimeKey, runtimeRoot, scarabTarget, removed) {
  if (fs.existsSync(scarabTarget)) {
    removePath(scarabTarget);
    removed.push(scarabTarget);
  }
  const cleanup = FALLBACK_UNINSTALL_HANDLERS[runtimeKey];
  if (cleanup) {
    cleanup(runtimeRoot, removed);
  }
}

function uninstallClaudeFallback(runtimeRoot, removed) {
  const commandsDir = path.join(runtimeRoot, "commands", "scarab");
  if (!fs.existsSync(commandsDir)) {
    return;
  }
  removePath(commandsDir);
  removed.push(commandsDir);
}

function uninstallOpenCodeFallback(runtimeRoot, removed) {
  const commandsDir = path.join(runtimeRoot, "commands");
  if (!fs.existsSync(commandsDir)) {
    return;
  }
  const entries = fs.readdirSync(commandsDir);
  for (const name of entries) {
    if (!OPENCODE_COMMAND_FILE_RE.test(name)) {
      continue;
    }
    const file = path.join(commandsDir, name);
    removePath(file);
    removed.push(file);
  }
}

function uninstallCodexFallback(runtimeRoot, removed) {
  const skillsDir = path.join(runtimeRoot, "skills");
  if (!fs.existsSync(skillsDir)) {
    return;
  }
  const entries = fs.readdirSync(skillsDir);
  for (const name of entries) {
    if (!CODEX_SKILL_DIR_RE.test(name)) {
      continue;
    }
    const skillPath = path.join(skillsDir, name);
    removePath(skillPath);
    removed.push(skillPath);
  }
}

function installClaudeAgents(runtimeRoot, installedPaths) {
  if (!fs.existsSync(AGENTS_SOURCE_DIR)) {
    return 0;
  }

  const agentFiles = listMarkdownFiles(AGENTS_SOURCE_DIR);
  const targetDir = path.join(runtimeRoot, "agents");
  ensureDirectory(targetDir);

  let count = 0;
  for (const fileName of agentFiles) {
    const source = path.join(AGENTS_SOURCE_DIR, fileName);
    const target = path.join(targetDir, fileName);
    fs.copyFileSync(source, target);
    installedPaths.push(target);
    count += 1;
  }

  return count;
}

function generateClaudeCommandStubs(runtimeRoot, workflows, installedPaths) {
  const commandsDir = path.join(runtimeRoot, "commands", "scarab");
  ensureDirectory(commandsDir);

  let count = 0;
  for (const wf of workflows) {
    const targetFile = path.join(commandsDir, `${wf.phase}.md`);
    const content = [
      "---",
      `description: \"${escapeQuotes(wf.description)}\"`,
      "allowed-tools:",
      "  - Bash",
      "  - Read",
      "  - Write",
      "  - Edit",
      "  - Task",
      "  - Glob",
      "  - Grep",
      "---",
      "",
      "$ARGUMENTS",
      "",
      `@~/.claude/scarab/workflows/${wf.phase}.md`,
      "",
    ].join("\n");

    fs.writeFileSync(targetFile, content, "utf8");
    installedPaths.push(targetFile);
    count += 1;
  }

  return count;
}

function generateOpenCodeCommandStubs(runtimeRoot, workflows, installedPaths) {
  const commandsDir = path.join(runtimeRoot, "commands");
  ensureDirectory(commandsDir);

  let count = 0;
  for (const wf of workflows) {
    const targetFile = path.join(commandsDir, `scarab-${wf.phase}.md`);
    const content = [
      "---",
      `description: \"${escapeQuotes(wf.description)}\"`,
      "---",
      "",
      "$ARGUMENTS",
      "",
      `Read and follow the instructions in: ~/.config/opencode/scarab/workflows/${wf.phase}.md`,
      "",
    ].join("\n");

    fs.writeFileSync(targetFile, content, "utf8");
    installedPaths.push(targetFile);
    count += 1;
  }

  return count;
}

function generateCodexSkills(runtimeRoot, workflows, installedPaths) {
  const skillsRoot = path.join(runtimeRoot, "skills");
  ensureDirectory(skillsRoot);

  let count = 0;
  for (const wf of workflows) {
    const skillDir = path.join(skillsRoot, `scarab-${wf.phase}`);
    const targetFile = path.join(skillDir, "SKILL.md");
    ensureDirectory(skillDir);

    const content = [
      "<codex_skill_adapter>",
      `name: scarab-${wf.phase}`,
      `description: ${wf.description}`,
      `source: ~/.codex/scarab/workflows/${wf.phase}.md`,
      "</codex_skill_adapter>",
      "",
      `# Scarab Migration ${wf.phase}`,
      "",
      "Read and execute the workflow below:",
      "",
      wf.raw,
      "",
    ].join("\n");

    fs.writeFileSync(targetFile, content, "utf8");
    installedPaths.push(skillDir);
    count += 1;
  }

  return count;
}

function generateStandaloneCommands(runtimeKey, runtimeRoot, installedPaths) {
  const agentPath = path.join(AGENTS_SOURCE_DIR, "scarab-quality.md");
  if (!fs.existsSync(agentPath)) return;

  const raw = fs.readFileSync(agentPath, "utf8");
  const parsed = parseFrontmatter(raw);
  const desc = parsed.description || "Code quality check";

  if (runtimeKey === "claude") {
    const dir = path.join(runtimeRoot, "commands", "scarab");
    ensureDirectory(dir);
    const target = path.join(dir, "quality.md");
    const content = [
      "---",
      `description: "${escapeQuotes(desc)}"`,
      "allowed-tools:",
      "  - Bash",
      "  - Read",
      "  - Glob",
      "  - Grep",
      "---",
      "",
      "$ARGUMENTS",
      "",
      "@~/.claude/scarab/agents/scarab-quality.md",
      "",
    ].join("\n");
    fs.writeFileSync(target, content, "utf8");
    installedPaths.push(target);
  } else if (runtimeKey === "opencode") {
    const dir = path.join(runtimeRoot, "commands");
    ensureDirectory(dir);
    const target = path.join(dir, "scarab-quality.md");
    const content = [
      "---",
      `description: "${escapeQuotes(desc)}"`,
      "---",
      "",
      "$ARGUMENTS",
      "",
      "Read and follow the instructions in: ~/.config/opencode/scarab/agents/scarab-quality.md",
      "",
    ].join("\n");
    fs.writeFileSync(target, content, "utf8");
    installedPaths.push(target);
  } else if (runtimeKey === "codex") {
    const skillsRoot = path.join(runtimeRoot, "skills");
    const skillDir = path.join(skillsRoot, "scarab-quality");
    ensureDirectory(skillDir);
    const target = path.join(skillDir, "SKILL.md");
    const content = [
      "---",
      "name: scarab-quality",
      `description: "${escapeQuotes(desc)}"`,
      `source: ~/.codex/scarab/agents/scarab-quality.md`,
      "---",
      "",
      raw,
    ].join("\n");
    fs.writeFileSync(target, content, "utf8");
    installedPaths.push(target);
  }
}

function convertAgentSkills(runtimeKey, runtimeRoot, installedPaths) {
  if (!fs.existsSync(AGENTS_SOURCE_DIR)) {
    return 0;
  }

  const agentFiles = listMarkdownFiles(AGENTS_SOURCE_DIR);
  if (agentFiles.length === 0) {
    return 0;
  }

  const skillsRoot = path.join(runtimeRoot, "skills");
  ensureDirectory(skillsRoot);
  const formatter = AGENT_SKILL_CONTENT_WRITERS[runtimeKey];
  if (!formatter) {
    throw new Error(`Unsupported runtime for agent conversion: ${runtimeKey}`);
  }

  let count = 0;
  for (const fileName of agentFiles) {
    const source = path.join(AGENTS_SOURCE_DIR, fileName);
    const raw = fs.readFileSync(source, "utf8");
    const parsed = parseFrontmatter(raw);
    const baseName = slugify(path.basename(fileName, path.extname(fileName)));
    const skillName = `scarab-agent-${baseName}`;
    const skillDir = path.join(skillsRoot, skillName);
    const skillPath = path.join(skillDir, "SKILL.md");
    ensureDirectory(skillDir);

    const content = formatter(skillName, parsed, raw);

    fs.writeFileSync(skillPath, content, "utf8");
    installedPaths.push(skillDir);
    count += 1;
  }

  return count;
}

function formatOpenCodeAgentSkill(skillName, parsed, raw) {
  return [
    `# ${skillName}`,
    "",
    parsed.description
      ? `Description: ${parsed.description}`
      : "Description: Converted from Scarab agent definition.",
    "",
    parsed.body || raw,
    "",
  ].join("\n");
}

function formatCodexAgentSkill(skillName, parsed, raw) {
  return [
    "<codex_skill_adapter>",
    `name: ${skillName}`,
    `description: ${parsed.description || "Converted Scarab agent skill"}`,
    "</codex_skill_adapter>",
    "",
    `# ${skillName}`,
    "",
    parsed.body || raw,
    "",
  ].join("\n");
}

function getMigrationWorkflows() {
  const files = listMarkdownFiles(WORKFLOWS_DIR).sort();
  return files.map((fileName) => {
    const filePath = path.join(WORKFLOWS_DIR, fileName);
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = parseFrontmatter(raw);
    const phase = path.basename(fileName, path.extname(fileName));
    return {
      phase,
      description: parsed.description || `Scarab migration ${phase}`,
      raw,
    };
  });
}

function parseFrontmatter(raw) {
  if (!raw.startsWith(FRONTMATTER_DELIMITER)) {
    return { description: "", body: raw };
  }

  const lines = raw.split(FRONTMATTER_LINE_SPLIT_RE);
  if (lines.length < 3 || lines[0].trim() !== FRONTMATTER_DELIMITER) {
    return { description: "", body: raw };
  }

  let endIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    if (lines[i].trim() === FRONTMATTER_DELIMITER) {
      endIndex = i;
      break;
    }
  }

  if (endIndex === -1) {
    return { description: "", body: raw };
  }

  const headerLines = lines.slice(1, endIndex);
  let description = "";
  for (const line of headerLines) {
    const match = line.match(FRONTMATTER_DESCRIPTION_RE);
    if (match) {
      description = stripWrappingQuotes(match[1].trim());
      break;
    }
  }

  const body = lines.slice(endIndex + 1).join("\n");
  return { description, body };
}

function stripWrappingQuotes(value) {
  if (
    value.length >= 2 &&
    ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))
  ) {
    return value.slice(1, -1);
  }
  return value;
}

function copyDirectory(source, target) {
  ensureDirectory(target);
  const entries = fs.readdirSync(source, { withFileTypes: true });

  for (const entry of entries) {
    if (entry.name === ".scarab") {
      continue;
    }
    const sourcePath = path.join(source, entry.name);
    const targetPath = path.join(target, entry.name);

    if (entry.isDirectory()) {
      copyDirectory(sourcePath, targetPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(sourcePath, targetPath);
    }
  }
}

function listMarkdownFiles(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"),
    )
    .map((entry) => entry.name);
}

function ensureDirectory(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function removePath(targetPath) {
  fs.rmSync(targetPath, { recursive: true, force: true });
}

function safeReadJson(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function writeInstallManifest(runtimeRoot, data) {
  const manifestPath = path.join(
    runtimeRoot,
    "scarab",
    "install-manifest.json",
  );
  ensureDirectory(path.dirname(manifestPath));
  fs.writeFileSync(manifestPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function isInsideRoot(candidatePath, rootPath) {
  const normalizedCandidate = path.resolve(candidatePath).toLowerCase();
  const normalizedRoot = path.resolve(rootPath).toLowerCase();
  return (
    normalizedCandidate === normalizedRoot ||
    normalizedCandidate.startsWith(`${normalizedRoot}${path.sep.toLowerCase()}`)
  );
}

async function promptSelection(rl, title, options) {
  while (true) {
    console.log(`\n${title}`);
    options.forEach((opt, idx) => {
      console.log(`  ${idx + 1}) ${opt.label}`);
    });

    const answer = (await ask(rl, "Enter number: ")).trim();
    const selectedIndex = Number.parseInt(answer, 10) - 1;
    if (
      Number.isNaN(selectedIndex) ||
      selectedIndex < 0 ||
      selectedIndex >= options.length
    ) {
      console.log("Invalid selection, please try again.");
      continue;
    }
    return options[selectedIndex].value;
  }
}

function ask(rl, question) {
  return new Promise((resolve) => {
    rl.question(question, resolve);
  });
}

function escapeQuotes(value) {
  return String(value || "")
    .replace(ESCAPE_BACKSLASH_RE, "\\\\")
    .replace(/\"/g, '\\\"');
}

function slugify(input) {
  return String(input || "")
    .toLowerCase()
    .replace(SLUG_NON_ALNUM_RE, "-")
    .replace(SLUG_EDGE_DASH_RE, "")
    .replace(SLUG_MULTI_DASH_RE, "-");
}

function toTildePath(absPath) {
  const home = process.env.HOME || process.env.USERPROFILE || "";
  if (!home) {
    return absPath;
  }
  const normalizedAbs = path.resolve(absPath);
  const normalizedHome = path.resolve(home);
  if (normalizedAbs.toLowerCase().startsWith(normalizedHome.toLowerCase())) {
    const rel = normalizedAbs.slice(normalizedHome.length);
    return `~${rel}`;
  }
  return absPath;
}

function printPostInstallSummary(results, scope, uninstall) {
  console.log(
    uninstall
      ? `\n✅ Scarab v${VERSION} uninstalled successfully!`
      : `\n✅ Scarab v${VERSION} installed successfully!`,
  );
  for (const result of results) {
    printRuntimeSummaryHeader(result, scope);
    if (uninstall) {
      printRuntimeUninstallSummary(result);
      continue;
    }
    printRuntimeInstallSummary(result);
    printRuntimeUsageSummary(result);
  }
}

function printRuntimeSummaryHeader(result, scope) {
  console.log("\n----------------------------------------");
  console.log(`Runtime: ${result.runtimeLabel} (${scope})`);
  console.log(`Location: ${toTildePath(result.location)}`);
}

function printRuntimeUninstallSummary(result) {
  console.log("Removed:");
  console.log(`  - ${result.removedCount} path(s)`);
}

function printRuntimeInstallSummary(result) {
  const lines = ["  - scarab/ (CLI tools + workflows + templates)"];
  appendCountLine(lines, result.agentsCount, "agent definition(s)");
  appendCountLine(lines, result.commandCount, "command stub(s)");
  appendCountLine(lines, result.codexSkillsCount, "Codex skill(s) (scarab-*)");
  appendCountLine(
    lines,
    result.convertedAgentSkillsCount,
    "converted agent skill(s)",
  );
  console.log("Installed:");
  lines.forEach((line) => {
    console.log(line);
  });
}

function appendCountLine(lines, count, label) {
  if (count > 0) {
    lines.push(`  - ${count} ${label}`);
  }
}

function printRuntimeUsageSummary(result) {
  if (!result.usageCommands || result.usageCommands.length === 0) {
    return;
  }
  console.log("\nUsage:");
  result.usageCommands.forEach((cmd) => {
    const usageLine = result.usageHint ? `${cmd}${result.usageHint}` : cmd;
    console.log(`  ${usageLine}`);
  });
}
