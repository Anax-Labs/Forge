"use client";

import { type ReactNode, useState } from "react";

export function Badge({ kind = "neutral", children }: { kind?: "ok" | "bad" | "warn" | "neutral"; children: ReactNode }) {
  return <span className={`badge ${kind === "neutral" ? "" : kind}`}>{children}</span>;
}

/** Deterministic gradient avatar derived from an address. */
export function Avatar({ address, size = 20 }: { address: string; size?: number }) {
  let h = 0;
  for (let i = 0; i < address.length; i += 1) h = (h * 31 + address.charCodeAt(i)) >>> 0;
  const a = h % 360;
  const b = (a + 60 + (h % 80)) % 360;
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${a} 70% 55%), hsl(${b} 70% 45%))` }}
      aria-hidden
    />
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="sha"
      title={`Copy ${text}`}
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1200);
      }}
    >
      {done ? "copied ✓" : label}
    </button>
  );
}

export function timeAgo(unixSeconds: number): string {
  if (!unixSeconds) return "unknown time";
  const s = Math.max(0, Date.now() / 1000 - unixSeconds);
  const units: [number, string][] = [[31536000, "year"], [2592000, "month"], [86400, "day"], [3600, "hour"], [60, "minute"]];
  for (const [secs, name] of units) {
    if (s >= secs) {
      const n = Math.floor(s / secs);
      return `${n} ${name}${n > 1 ? "s" : ""} ago`;
    }
  }
  return "just now";
}

export function dayLabel(unixSeconds: number): string {
  if (!unixSeconds) return "Unknown date";
  return new Date(unixSeconds * 1000).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

export function Skeletons({ n = 4 }: { n?: number }) {
  return <>{Array.from({ length: n }, (_, i) => <div className="skeleton" key={i} />)}</>;
}
