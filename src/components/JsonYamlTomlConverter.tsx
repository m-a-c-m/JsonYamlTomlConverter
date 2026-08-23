"use client";

import { useState, useCallback } from "react";
import { FiCopy, FiCheck, FiFileText, FiUpload } from "react-icons/fi";
import { jsonToYaml, jsonToToml } from "@/lib/jsonYamlToml";

interface Props { locale?: string; }

type Target = "yaml" | "toml";

const SAMPLE = {
  server: { host: "0.0.0.0", port: 8080 },
  database: { url: "postgres://localhost/app", pool: 10, ssl: false },
  features: ["auth", "logs"],
};

export default function JsonYamlTomlConverter({ locale = "es" }: Props) {
  const isEs = locale === "es";

  const [input, setInput] = useState(JSON.stringify(SAMPLE, null, 2));
  const [target, setTarget] = useState<Target>("yaml");
  const [copied, setCopied] = useState(false);

  const parseResult = useCallback((): { ok: true; value: unknown } | { ok: false; error: string } => {
    try {
      return { ok: true, value: JSON.parse(input) };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : String(e) };
    }
  }, [input]);

  const parsed = parseResult();
  let output = "";
  let convertError: string | null = parsed.ok ? null : parsed.error;
  if (parsed.ok) {
    try {
      output = target === "yaml" ? jsonToYaml(parsed.value as never) : jsonToToml(parsed.value as never);
    } catch {
      convertError = isEs
        ? "La raíz del JSON debe ser un objeto para generar TOML válido."
        : "JSON root must be an object to generate valid TOML.";
    }
  }

  const copy = useCallback(async () => {
    await navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [output]);

  const download = useCallback(() => {
    const blob = new Blob([output], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = target === "yaml" ? "output.yaml" : "output.toml";
    a.click();
    URL.revokeObjectURL(url);
  }, [output, target]);

  return (
    <div className="space-y-5">
      <div className="space-y-4 rounded-xl border border-border/20 bg-surface/30 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {([["yaml", "YAML"], ["toml", "TOML"]] as const).map(([id, label]) => (
              <button key={id} onClick={() => setTarget(id)} className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${target === id ? "border-primary/50 bg-primary/10 text-primary" : "border-border/30 bg-surface/60 text-text-muted hover:text-text"}`}>{label}</button>
            ))}
          </div>
          <button onClick={() => setInput(JSON.stringify(SAMPLE, null, 2))} className="flex items-center gap-1.5 rounded-lg border border-border/30 bg-surface/60 px-3 py-1.5 text-xs font-medium text-text-muted transition-colors hover:text-text"><FiFileText /> {isEs ? "Ejemplo" : "Sample"}</button>
        </div>
        <div>
          <label className="mb-1 block text-xs text-text-muted/70">JSON</label>
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={10} spellCheck={false} className="w-full resize-none rounded-xl border border-border/30 bg-surface/40 px-4 py-3 font-mono text-xs leading-relaxed text-text" />
        </div>
        {convertError && (
          <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 font-mono text-xs text-red-400">{convertError}</p>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium uppercase text-text-muted">{target}</label>
          <div className="flex gap-2">
            <button onClick={download} disabled={!parsed.ok} className="flex items-center gap-1.5 rounded-lg border border-border/30 bg-surface/60 px-2.5 py-1 text-xs font-medium text-text-muted transition-colors hover:text-text disabled:opacity-40"><FiUpload className="rotate-180 text-xs" /> .{target}</button>
            <button onClick={copy} disabled={!parsed.ok} className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary transition-colors hover:bg-primary/20 disabled:opacity-40">
              {copied ? <><FiCheck className="text-xs" /> {isEs ? "Copiado" : "Copied"}</> : <><FiCopy className="text-xs" /> {isEs ? "Copiar" : "Copy"}</>}
            </button>
          </div>
        </div>
        <pre className="max-h-[420px] overflow-auto rounded-xl border border-border/30 bg-surface/40 px-4 py-3 font-mono text-xs leading-relaxed text-text">{output}</pre>
      </div>

      <p className="text-xs leading-relaxed text-text-muted/50">
        {isEs
          ? "El emisor genera YAML y TOML en su sintaxis moderna (bloque y tablas). En TOML los valores null se convierten en cadena vacía porque el formato no tiene null."
          : "The emitter produces modern-syntax YAML and TOML (block style and tables). In TOML, null values become empty strings because the format has no null."}
      </p>
    </div>
  );
}
