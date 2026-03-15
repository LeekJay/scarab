const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

function splitInlineItems(text) {
  const items = [];
  let current = "";
  let quote = null;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if ((ch === '"' || ch === "'") && text[i - 1] !== "\\") {
      if (!quote) {
        quote = ch;
      } else if (quote === ch) {
        quote = null;
      }
      current += ch;
      continue;
    }

    if (ch === "," && !quote) {
      items.push(current.trim());
      current = "";
      continue;
    }

    current += ch;
  }

  if (current.trim() !== "") {
    items.push(current.trim());
  }

  return items;
}

function parseScalar(raw) {
  const value = raw.trim();
  if (value === "") return "";
  if (value === "true") return true;
  if (value === "false") return false;
  if (value === "null" || value === "~") return null;

  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    return value.slice(1, -1);
  }

  if (/^-?\d+(\.\d+)?$/.test(value)) {
    return Number(value);
  }

  if (value.startsWith("[") && value.endsWith("]")) {
    const body = value.slice(1, -1).trim();
    if (!body) return [];
    return splitInlineItems(body).map((item) => parseScalar(item));
  }

  if (value.startsWith("{") && value.endsWith("}")) {
    const body = value.slice(1, -1).trim();
    if (!body) return {};
    const obj = {};
    splitInlineItems(body).forEach((entry) => {
      const index = entry.indexOf(":");
      if (index === -1) return;
      const key = entry.slice(0, index).trim();
      const val = entry.slice(index + 1).trim();
      obj[key] = parseScalar(val);
    });
    return obj;
  }

  return value;
}

function lineIndent(line) {
  return line.match(/^\s*/)[0].length;
}

function skipBlanks(lines, start) {
  let j = start;
  while (j < lines.length && lines[j].trim() === "") j += 1;
  return j;
}

function parseBlockArray(lines, start, baseIndent) {
  const items = [];
  let k = start;
  while (k < lines.length) {
    const current = lines[k];
    if (!current.trim()) {
      k += 1;
      continue;
    }
    if (lineIndent(current) <= baseIndent) break;
    const trimmed = current.trim();
    if (!trimmed.startsWith("- ")) break;
    items.push(parseScalar(trimmed.slice(2).trim()));
    k += 1;
  }
  return { value: items, end: k };
}

function parseBlockObject(lines, start, baseIndent) {
  const child = {};
  let k = start;
  while (k < lines.length) {
    const current = lines[k];
    if (!current.trim()) {
      k += 1;
      continue;
    }
    if (lineIndent(current) <= baseIndent) break;
    const m = current.match(/^(\s*)([^:#\n][^:\n]*):\s*(.*)$/);
    if (!m) {
      k += 1;
      continue;
    }
    child[m[2].trim()] = parseScalar(m[3] || "");
    k += 1;
  }
  return { value: child, end: k };
}

function parseNestedValue(lines, start, baseIndent) {
  const j = skipBlanks(lines, start);
  if (j >= lines.length) return { value: "", end: j };

  if (lineIndent(lines[j]) <= baseIndent) return { value: "", end: j };

  if (lines[j].trim().startsWith("- ")) {
    return parseBlockArray(lines, j, baseIndent);
  }
  return parseBlockObject(lines, j, baseIndent);
}

const KEY_VALUE_RE = /^(\s*)([^:#\n][^:\n]*):\s*(.*)$/;

function parseYaml(yaml) {
  const lines = yaml.replace(/\r\n/g, "\n").split("\n");
  const root = {};
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith("#")) {
      i += 1;
      continue;
    }

    const match = lines[i].match(KEY_VALUE_RE);
    if (!match) {
      i += 1;
      continue;
    }

    const baseIndent = match[1].length;
    const key = match[2].trim();
    const rest = (match[3] || "").trim();

    if (rest !== "") {
      root[key] = parseScalar(rest);
      i += 1;
      continue;
    }

    const nested = parseNestedValue(lines, i + 1, baseIndent);
    root[key] = nested.value;
    i = nested.end;
  }

  return root;
}

function formatScalar(value) {
  if (value === null || value === undefined) return "null";
  if (typeof value === "boolean" || typeof value === "number")
    return String(value);

  const str = String(value);
  if (str === "" || /[:\[\]{}#,]|^\s|\s$/.test(str)) {
    return JSON.stringify(str);
  }
  return str;
}

function stringifyYaml(data, indent = 0) {
  const pad = " ".repeat(indent);
  return Object.entries(data || {})
    .map(([key, value]) => {
      if (Array.isArray(value)) {
        if (!value.length) return `${pad}${key}: []`;
        const lines = value.map((item) => `${pad}  - ${formatScalar(item)}`);
        return `${pad}${key}:\n${lines.join("\n")}`;
      }

      if (value && typeof value === "object") {
        const nested = stringifyYaml(value, indent + 2);
        return `${pad}${key}:\n${nested}`;
      }

      return `${pad}${key}: ${formatScalar(value)}`;
    })
    .join("\n");
}

function parse(content) {
  const source = content || "";
  const match = source.match(FRONTMATTER_RE);
  if (!match) {
    return { data: {}, content: source };
  }

  return {
    data: parseYaml(match[1]),
    content: source.slice(match[0].length),
  };
}

function stringify(data, content) {
  const yaml = stringifyYaml(data || {});
  const body = content || "";
  return `---\n${yaml}\n---\n${body}`;
}

module.exports = {
  parse,
  stringify,
};
