export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type JsonObject = { [key: string]: JsonValue };

const YAML_SPECIAL = /^(?:$|\s|\s$|[-?:,[\]{}#&*!|>'"%@`]|.*:\s|.*\s#)|[\n\r\t]/;
const YAML_LOOKS_NON_STRING = /^(?:true|false|null|~|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)$/i;

function isScalar(v: JsonValue): v is string | number | boolean | null {
  return v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
}

function isEmptyContainer(v: JsonValue): boolean {
  if (Array.isArray(v)) return v.length === 0;
  return typeof v === "object" && v !== null && Object.keys(v).length === 0;
}

function yamlQuote(s: string): string {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t")}"`;
}

function needsQuotes(s: string): boolean {
  return (
    s.length === 0 ||
    /^\s/.test(s) ||
    /\s$/.test(s) ||
    /^[-?:,[\]{}#&*!|>'"%@`]/.test(s) ||
    /:\s/.test(s) ||
    /\s#/.test(s) ||
    /[\n\r\t]/.test(s) ||
    YAML_LOOKS_NON_STRING.test(s) ||
    /^\d{4}-\d{2}-\d{2}/.test(s)
  );
}

function yamlScalar(v: Exclude<JsonValue, JsonValue[] | JsonObject>): string {
  if (v === null) return "null";
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  return needsQuotes(v) ? yamlQuote(v) : v;
}

function yamlKey(key: string): string {
  return needsQuotes(key) ? yamlQuote(key) : key;
}

const pad = (n: number) => "  ".repeat(n);

function writeNode(v: JsonValue, indent: number, out: string[]): void {
  if (isScalar(v)) {
    out.push(pad(indent) + yamlScalar(v));
  } else if (isEmptyContainer(v)) {
    out.push(pad(indent) + (Array.isArray(v) ? "[]" : "{}"));
  } else {
    writeContainer(v, indent, out);
  }
}

function writeContainer(v: Exclude<JsonValue, string | number | boolean | null>, indent: number, out: string[], dashPrefix?: string): void {
  const padAll = pad(indent);
  if (Array.isArray(v)) {
    v.forEach((item) => {
      if (isScalar(item)) out.push(`${dashPrefix ?? padAll}- ${yamlScalar(item)}`);
      else if (isEmptyContainer(item)) out.push(`${dashPrefix ?? padAll}- ${Array.isArray(item) ? "[]" : "{}"}`);
      else if (Array.isArray(item)) {
        out.push(`${dashPrefix ?? padAll}-`);
        writeContainer(item, indent + 1, out);
      } else {
        writeContainer(item, indent + 1, out, `${dashPrefix ?? padAll}- `);
      }
    });
  } else {
    Object.entries(v).forEach(([key, val]) => {
      const p = dashPrefix !== undefined && Object.keys(v).indexOf(key) === 0 ? dashPrefix : padAll;
      writeEntry(key, val, indent, out, p);
    });
  }
}

function writeEntry(key: string, val: JsonValue, indent: number, out: string[], p: string): void {
  if (isScalar(val)) {
    out.push(`${p}${yamlKey(key)}: ${yamlScalar(val)}`);
  } else if (isEmptyContainer(val)) {
    out.push(`${p}${yamlKey(key)}: ${Array.isArray(val) ? "[]" : "{}"}`);
  } else {
    out.push(`${p}${yamlKey(key)}:`);
    writeContainer(val, indent + 1, out);
  }
}

export function jsonToYaml(value: JsonValue): string {
  const out: string[] = [];
  writeNode(value, 0, out);
  return out.join("\n").trimEnd() + "\n";
}

function tomlEscape(s: string): string {
  let out = "";
  for (const ch of s) {
    if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "\r") out += "\\r";
    else if (ch === "\t") out += "\\t";
    else if (ch.charCodeAt(0) < 32) out += "\\u" + ch.charCodeAt(0).toString(16).padStart(4, "0");
    else out += ch;
  }
  return `"${out}"`;
}

function tomlKey(key: string): string {
  return /^[A-Za-z0-9_-]+$/.test(key) ? key : tomlEscape(key);
}

function isPlainObjectArray(v: JsonValue): v is JsonObject[] {
  return Array.isArray(v) && v.length > 0 && v.every((it) => typeof it === "object" && it !== null && !Array.isArray(it));
}

function tomlInline(v: JsonValue): string {
  if (v === null) return '""';
  if (typeof v === "string") return tomlEscape(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (typeof v === "number") return String(v);
  if (Array.isArray(v)) return `[${v.map(tomlInline).join(", ")}]`;
  return `{ ${(Object.entries(v) as [string, JsonValue][]).map(([k, val]) => `${tomlKey(k)} = ${tomlInline(val)}`).join(", ")} }`;
}

export function jsonToToml(value: JsonValue): string {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TypeError("root-must-be-object");
  }
  const lines: string[] = [];
  tomlBody(value as JsonObject, [], lines);
  return lines.join("\n").trimEnd() + "\n";
}

function tomlHeader(kind: "table" | "array", path: string[], lines: string[]): void {
  if (lines.length > 0) lines.push("");
  const dotted = path.map(tomlKey).join(".");
  lines.push(kind === "table" ? `[${dotted}]` : `[[${dotted}]]`);
}

function tomlBody(obj: JsonObject, path: string[], lines: string[]): void {
  const subTables: [string, JsonObject][] = [];
  const tableArrays: [string, JsonObject[]][] = [];

  for (const [key, val] of Object.entries(obj)) {
    if (val === null) {
      lines.push(`${tomlKey(key)} = ""`);
    } else if (isScalar(val)) {
      lines.push(`${tomlKey(key)} = ${tomlInline(val)}`);
    } else if (isPlainObjectArray(val)) {
      tableArrays.push([key, val]);
    } else if (Array.isArray(val)) {
      lines.push(`${tomlKey(key)} = ${tomlInline(val)}`);
    } else if (isEmptyContainer(val)) {
      lines.push(`${tomlKey(key)} = {}`);
    } else {
      subTables.push([key, val as JsonObject]);
    }
  }

  for (const [key, child] of subTables) {
    const childPath = [...path, key];
    tomlHeader("table", childPath, lines);
    tomlBody(child, childPath, lines);
  }

  for (const [key, arr] of tableArrays) {
    const childPath = [...path, key];
    for (const item of arr) {
      tomlHeader("array", childPath, lines);
      tomlBody(item, childPath, lines);
    }
  }
}
