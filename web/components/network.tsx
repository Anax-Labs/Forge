"use client";

import { useEffect, useState } from "react";

import { PROGRAM_ID, RPC_URL, cluster } from "@/lib/config";
import { demoNetwork, loadNetwork, loadSolanaStatus, type Network, type SolanaStatus } from "@/lib/network";

export function useNetwork() {
  const [data, setData] = useState<Network | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("demo")) {
      setDemo(true);
      setData(demoNetwork());
      return;
    }
    let active = true;
    loadNetwork(RPC_URL, PROGRAM_ID)
      .then((n) => active && setData(n))
      .catch((e) => active && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      active = false;
    };
  }, []);
  return { data, error, demo };
}

export function DemoBanner() {
  return <div className="demo-banner">Demo mode: sample data for previewing the design. Remove <code>?demo</code> from the URL to see live chain data.</div>;
}

export function LoadError({ message }: { message: string }) {
  return (
    <div className="verify bad">
      <span className="ico">⚠</span>
      <div><strong>Couldn’t load data from Solana.</strong><div className="muted">{message}</div></div>
    </div>
  );
}

/** Live Solana figures, refreshed while the tab is visible. */
export function SolanaCard() {
  const [s, setS] = useState<SolanaStatus | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () => {
      if (document.hidden) return;
      loadSolanaStatus(RPC_URL).then(
        (v) => {
          if (!active) return;
          setS(v);
          setFailed(false);
        },
        () => active && setFailed(true),
      );
    };
    refresh();
    const timer = setInterval(refresh, 20_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  const show = (v: string | undefined) => v ?? "…";
  return (
    <div className="card">
      <h3><span className="dot" /> Solana {cluster()}</h3>
      {failed && !s ? (
        <p className="muted">Live figures are unavailable right now.</p>
      ) : (
        <dl className="kv">
          <div><dt>Current slot</dt><dd>{show(s?.slot.toLocaleString())}</dd></div>
          <div><dt>Transactions per second</dt><dd>{show(s && Math.round(s.tps).toLocaleString() || undefined)}</dd></div>
          <div><dt>Epoch</dt><dd>{show(s?.epoch.toLocaleString())}</dd></div>
          <div><dt>Epoch progress</dt><dd>{show(s ? `${s.epochPct.toFixed(0)}%` : undefined)}</dd></div>
        </dl>
      )}
      {failed && s && <p className="muted mt">Last update failed, so these figures may be old.</p>}
    </div>
  );
}
