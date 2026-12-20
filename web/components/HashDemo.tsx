"use client";

import { useEffect, useState } from "react";

import { gitBlobId, historyRootChain, toHex } from "@/lib/verify";

const ORIGINAL = ["Add login page", "Fix password check", "Release v1.0"];

// A stand-in repository address, so the chain uses Forge's real formula.
const REPO = new Uint8Array(32);

async function root(entries: string[]): Promise<string> {
  const oids = await Promise.all(entries.map(gitBlobId));
  return toHex(await historyRootChain(REPO, oids.map((oid, seq) => ({ oid, seq }))));
}

/** Lets a visitor see why changed files and rewritten history are detectable. */
export function HashDemo() {
  const [text, setText] = useState("Hello, Forge!");
  const [entries, setEntries] = useState(ORIGINAL);
  const [result, setResult] = useState<{ id: string; recorded: string; current: string } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([gitBlobId(text), root(ORIGINAL), root(entries)]).then(([id, recorded, current]) => {
      if (active) setResult({ id: toHex(id), recorded, current });
    });
    return () => {
      active = false;
    };
  }, [text, entries]);

  const matches = result?.current === result?.recorded;
  return (
    <div className="grid g2">
      <div className="card">
        <h3>A file’s fingerprint</h3>
        <label className="field">
          <span>Edit this text. Even one character changes the whole fingerprint.</span>
          <textarea className="input" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <span className="muted">Fingerprint (the same ID Git uses in SHA-256 mode)</span>
        <code className="hash">{result?.id ?? "…"}</code>
      </div>
      <div className="card">
        <h3>A repository’s history</h3>
        {entries.map((entry, i) => (
          <label className="field" key={ORIGINAL[i]}>
            <span>Commit {i + 1}</span>
            <input className="input" value={entry} onChange={(e) => setEntries(entries.map((v, j) => (j === i ? e.target.value : v)))} />
          </label>
        ))}
        {result && (
          <div className={`verify ${matches ? "ok" : "bad"}`} style={{ marginBottom: 10 }} role="status">
            <span className="ico">{matches ? "✓" : "⚠"}</span>
            <div>
              <strong>{matches ? "History matches" : "Change detected"}</strong>
              <div className="root mono">Recorded {result.recorded.slice(0, 16)}… · now {result.current.slice(0, 16)}…</div>
            </div>
          </div>
        )}
        <button type="button" className="btn ghost" onClick={() => setEntries(ORIGINAL)}>Reset</button>
        <p className="muted mt">Simplified: real commits also include their files, parents, author and date. Nothing here is sent anywhere.</p>
      </div>
    </div>
  );
}
