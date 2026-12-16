"use client";

import { useEffect, useRef, useState } from "react";

type Result = {
  ok: boolean;
  dryRun?: boolean;
  error?: string;
  errors?: { path: string; message: string }[];
  counts?: Record<string, number>;
};

export function ImportPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => setReady(true), []);

  async function send(dryRun: boolean) {
    const chosen = inputRef.current?.files?.[0] ?? file;
    if (!chosen) {
      setResult({ ok: false, error: "Choose a JSON or CSV file." });
      return;
    }
    setPending(true);
    const body = new FormData();
    body.set("file", chosen);
    let json: Result;
    try {
      const response = await fetch(`/api/import?dryRun=${dryRun ? "1" : "0"}`, { method: "POST", body });
      json = (await response.json()) as Result;
    } catch {
      json = { ok: false, error: "The import could not be read." };
    }
    setResult(json);
    setPending(false);
    if (!dryRun && json.ok) window.location.href = "/history";
  }

  const counts = result?.counts;
  return (
    <div className="stack">
      <p className="fine">JSON or CSV, up to 2 MB. The file stays on this device until you upload it. Nothing is written until you confirm.</p>
      <div className="row">
        <a className="btn" href="/api/import/template?format=json">JSON template</a>
        <a className="btn" href="/api/import/template?format=csv">CSV template</a>
      </div>
      <input ref={inputRef} type="file" accept=".json,.csv,application/json,text/csv" onChange={(event) => { setFile(event.target.files?.[0] ?? null); setResult(null); }} />
      <button className="btn" type="button" disabled={!ready || pending} onClick={() => send(true)}>Check file</button>
      {counts ? (
        <div className="card">
          <p>Medicines {counts.medication ?? 0} · Lung tests {counts.spirometry ?? 0} · Weights {counts.weight ?? 0}</p>
          <p>Conditions {counts.condition ?? 0} · Care team {counts.careTeam ?? 0} · Appointments {counts.appointment ?? 0} · Labs {counts.lab ?? 0}</p>
        </div>
      ) : null}
      {result?.errors?.length ? (
        <ul>{result.errors.slice(0, 8).map((error) => <li key={`${error.path}${error.message}`}>{error.path}: {error.message}</li>)}</ul>
      ) : null}
      {result?.error ? <p className="error">{result.error}</p> : null}
      <button className="btn primary" type="button" disabled={!ready || pending || !result?.ok} onClick={() => send(false)}>
        Import into my record
      </button>
    </div>
  );
}
