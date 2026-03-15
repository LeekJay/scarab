const fs = require("node:fs");
const path = require("node:path");

const frontmatter = require("./frontmatter.cjs");
const { ensureDir, timestamp } = require("./core.cjs");

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getBody(content) {
  return frontmatter.parse(content || "").content;
}

function stateExtractField(content, fieldName) {
  const body = getBody(content);
  const field = escapeRegExp(fieldName);
  const pattern = new RegExp(
    `^\\s*(?:\\*\\*)?${field}(?:\\*\\*)?\\s*:\\s*(.*?)\\s*$`,
    "im",
  );
  const match = body.match(pattern);
  return match ? match[1].trim() : null;
}

function stateUpdateField(content, fieldName, newValue) {
  const parsed = frontmatter.parse(content || "");
  const body = parsed.content;
  const field = escapeRegExp(fieldName);
  const pattern = new RegExp(
    `^(\\s*(?:\\*\\*)?${field}(?:\\*\\*)?\\s*:\\s*)(.*?)\\s*$`,
    "im",
  );

  let updatedBody;
  if (pattern.test(body)) {
    updatedBody = body.replace(pattern, `$1${newValue}`);
  } else {
    const spacer = body.endsWith("\n") || body.length === 0 ? "" : "\n";
    updatedBody = `${body}${spacer}${fieldName}: ${newValue}\n`;
  }

  if (
    (content || "").startsWith("---\n") ||
    (content || "").startsWith("---\r\n")
  ) {
    return frontmatter.stringify(parsed.data, updatedBody);
  }

  return updatedBody;
}

function parseCurrentPhase(value) {
  if (!value) {
    return { index: null, total: null, name: null };
  }

  const text = String(value).trim();
  const detailed = text.match(/^(\d+)\s+of\s+(\d+)\s*\(([^)]+)\)/i);
  if (detailed) {
    return {
      index: Number(detailed[1]),
      total: Number(detailed[2]),
      name: detailed[3].trim(),
    };
  }

  const fallback = text.match(/^(\d+)(?:\s+of\s+(\d+))?/i);
  if (fallback) {
    return {
      index: Number(fallback[1]),
      total: fallback[2] ? Number(fallback[2]) : null,
      name: null,
    };
  }

  return { index: null, total: null, name: text };
}

function extractProgressPct(body) {
  const match = body.match(/^\s*Progress\s*:\s*\[[^\]]*\]\s*(\d+)%\s*$/im);
  if (!match) return null;
  return Number(match[1]);
}

function parsePhaseStatusRows(body) {
  const rows = [];
  const lines = body.replace(/\r\n/g, "\n").split("\n");

  for (const line of lines) {
    if (!line.trim().startsWith("|")) continue;
    const cols = line
      .split("|")
      .slice(1, -1)
      .map((part) => part.trim());

    if (cols.length !== 5) continue;
    if (cols[0] === "#" || /^-+$/.test(cols[0])) continue;

    const index = Number(cols[0]);
    if (Number.isNaN(index)) continue;

    rows.push({
      index,
      phase: cols[1],
      status: cols[2],
      started: cols[3],
      completed: cols[4],
    });
  }

  return rows;
}

function normalizeStatus(raw) {
  if (!raw) return "initialized";
  return String(raw).trim().toLowerCase().replace(/\s+/g, "_");
}

function derivePhaseStats(body, existing) {
  const phaseField = stateExtractField(body, "Phase");
  const phaseInfo = parseCurrentPhase(phaseField);
  const rows = parsePhaseStatusRows(body);
  const progressFromBody = extractProgressPct(body);

  const total =
    phaseInfo.total || rows.length || Number(existing.phases_total) || 0;
  const completed = rows.filter((row) =>
    ["completed", "done"].includes(row.status.toLowerCase()),
  ).length;
  const pct =
    progressFromBody !== null
      ? progressFromBody
      : total > 0
        ? Math.round((completed / total) * 100)
        : Number(existing.progress_pct) || 0;

  const currentPhase =
    phaseInfo.name ||
    (phaseInfo.index && rows[phaseInfo.index - 1]
      ? rows[phaseInfo.index - 1].phase
      : null) ||
    existing.current_phase ||
    "";

  return { total, completed, pct, currentPhase };
}

function syncStateFrontmatter(content, cwd) {
  void cwd;
  const parsed = frontmatter.parse(content || "");
  const body = parsed.content;
  const existing = parsed.data || {};

  const workflow =
    stateExtractField(body, "Workflow") || existing.workflow || "";
  const status = normalizeStatus(
    stateExtractField(body, "Status") || existing.status || "initialized",
  );
  const stats = derivePhaseStats(body, existing);

  return frontmatter.stringify(
    {
      workflow,
      current_phase: stats.currentPhase,
      status,
      created_at: existing.created_at || timestamp(),
      phases_total: stats.total,
      phases_completed: stats.completed,
      progress_pct: stats.pct,
    },
    body,
  );
}

function readStateMd(statePath) {
  const raw = fs.readFileSync(statePath, "utf8");
  const parsed = frontmatter.parse(raw);
  return {
    frontmatter: parsed.data || {},
    body: parsed.content || "",
    raw,
  };
}

function writeStateMd(statePath, content, cwd) {
  ensureDir(path.dirname(statePath));
  const synced = syncStateFrontmatter(content, cwd);
  fs.writeFileSync(statePath, synced, "utf8");
  return synced;
}

function stateToJson(statePath) {
  return readStateMd(statePath).frontmatter;
}

function progressBar(percent) {
  const width = 10;
  const filled = Math.round(
    (Math.max(0, Math.min(100, percent)) / 100) * width,
  );
  return `[${"#".repeat(filled)}${"-".repeat(width - filled)}]`;
}

function normalizePhaseName(phase) {
  if (typeof phase === "string") return phase;
  if (phase && typeof phase === "object") {
    return phase.name || phase.phase || String(phase.id || "").trim();
  }
  return "";
}

function buildInitialBody(workflowName, phaseList, createdDate) {
  const total = phaseList.length;
  const current = phaseList[0] || "map";
  const phaseLabel =
    total > 0 ? `1 of ${total} (${current})` : `0 of 0 (${current})`;

  const rows = phaseList
    .map((phase, i) => `| ${i + 1} | ${phase} | pending | - | - |`)
    .join("\n");

  return [
    "# Scarab Workflow State",
    "",
    "## Current Position",
    `Workflow: ${workflowName}`,
    `Phase: ${phaseLabel}`,
    "Status: Initialized",
    `Last activity: ${createdDate} - Workflow created`,
    "",
    `Progress: ${progressBar(0)} 0%`,
    "",
    "## Phase Status",
    "| # | Phase | Status | Started | Completed |",
    "|---|-------|--------|---------|-----------|",
    rows,
    "",
  ]
    .filter((line, i, arr) => !(line === "" && arr[i - 1] === ""))
    .join("\n");
}

function initStateMd(scarabRoot, workflowName, phases) {
  const statePath = path.join(scarabRoot, ".scarab", "STATE.md");
  const createdAt = timestamp();
  const phaseList = (Array.isArray(phases) ? phases : [])
    .map(normalizePhaseName)
    .filter(Boolean);

  const body = buildInitialBody(
    workflowName,
    phaseList,
    createdAt.slice(0, 10),
  );
  const current = phaseList[0] || "map";

  const initial = frontmatter.stringify(
    {
      workflow: workflowName,
      current_phase: current,
      status: "initialized",
      created_at: createdAt,
      phases_total: phaseList.length,
      phases_completed: 0,
      progress_pct: 0,
    },
    body,
  );

  return writeStateMd(statePath, initial, scarabRoot);
}

module.exports = {
  initStateMd,
  readStateMd,
  stateExtractField,
  stateToJson,
  stateUpdateField,
  syncStateFrontmatter,
  writeStateMd,
};
