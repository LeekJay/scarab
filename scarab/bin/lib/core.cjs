const fs = require("node:fs");
const path = require("node:path");

const { version } = require("../../../package.json");

const SCARAB_VERSION = version;

const MODEL_PROFILES = {
  "scarab-planner": { quality: "opus", balanced: "opus", budget: "sonnet" },
  "scarab-executor": { quality: "opus", balanced: "sonnet", budget: "sonnet" },
  "scarab-verifier": { quality: "sonnet", balanced: "sonnet", budget: "haiku" },
  "scarab-researcher": { quality: "opus", balanced: "sonnet", budget: "haiku" },
  "scarab-checker": { quality: "sonnet", balanced: "sonnet", budget: "haiku" },
};

function resolveModel(agentName, profile) {
  const roleProfiles = MODEL_PROFILES[agentName] || {};
  const selectedProfile = profile || "balanced";
  return roleProfiles[selectedProfile] || roleProfiles.balanced || null;
}

function findArtifactRoot(cwd) {
  if (!cwd) return null;

  let current = path.resolve(cwd);
  while (true) {
    const artifactDir = path.join(current, ".scarab");
    try {
      if (fs.statSync(artifactDir).isDirectory()) {
        return artifactDir;
      }
    } catch (_) {
      // Continue walking up until the filesystem root.
    }

    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJsonSafe(filePath) {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw);
  } catch (_) {
    return null;
  }
}

function writeJsonSafe(filePath, data) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function timestamp() {
  const now = new Date();
  const tzOffsetMin = -now.getTimezoneOffset();
  const sign = tzOffsetMin >= 0 ? "+" : "-";
  const abs = Math.abs(tzOffsetMin);
  const hh = String(Math.floor(abs / 60)).padStart(2, "0");
  const mm = String(abs % 60).padStart(2, "0");

  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  const hours = String(now.getHours()).padStart(2, "0");
  const minutes = String(now.getMinutes()).padStart(2, "0");
  const seconds = String(now.getSeconds()).padStart(2, "0");

  return `${year}-${month}-${day}T${hours}:${minutes}:${seconds}${sign}${hh}:${mm}`;
}

function slugify(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function parsePhaseNumber(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const normalized = String(value).trim().toUpperCase();
  const match = normalized.match(/^(\d+)(?:([A-Z]))?(?:\.(\d+))?$/);
  if (!match) {
    return null;
  }

  const major = Number(match[1]);
  const letter = match[2] || null;
  const decimal = match[3] ? Number(match[3]) : null;

  let type = "integer";
  let sequence = 0;

  if (decimal !== null) {
    type = "decimal";
    sequence = decimal;
  } else if (letter) {
    type = "letter";
    sequence = letter.charCodeAt(0) - 64;
  }

  return {
    raw: normalized,
    major,
    letter,
    decimal,
    type,
    sortable: [
      major,
      type === "integer" ? 0 : type === "decimal" ? 1 : 2,
      sequence,
    ],
  };
}

function comparePhaseNumbers(a, b) {
  const left = parsePhaseNumber(a);
  const right = parsePhaseNumber(b);

  if (!left && !right) return String(a).localeCompare(String(b));
  if (!left) return 1;
  if (!right) return -1;

  for (let i = 0; i < left.sortable.length; i += 1) {
    if (left.sortable[i] < right.sortable[i]) return -1;
    if (left.sortable[i] > right.sortable[i]) return 1;
  }

  return left.raw.localeCompare(right.raw);
}

module.exports = {
  MODEL_PROFILES,
  SCARAB_VERSION,
  comparePhaseNumbers,
  ensureDir,
  findArtifactRoot,
  parsePhaseNumber,
  readJsonSafe,
  resolveModel,
  slugify,
  timestamp,
  writeJsonSafe,
};
