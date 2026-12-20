"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { AreaChart, Gauge, Heatmap } from "@/components/charts";
import { SolanaLogo } from "@/components/SolanaLogo";
import { Avatar, Badge, Skeletons } from "@/components/ui";
import { shortAddress } from "@/lib/base58";
import { PROGRAM_ID, RPC_URL } from "@/lib/config";
import { decodeCommit, decodeRepo, type RepoAccount } from "@/lib/decode";
import { accountDiscriminatorBase58 } from "@/lib/discriminator";
import { demoOverview, summarize, type Overview } from "@/lib/overview";
import { b64ToBytes, getProgramAccounts } from "@/lib/rpc";

async function load(): Promise<Overview> {
  const [rd, cd] = await Promise.all([
    accountDiscriminatorBase58("RepositoryAccount"),
    accountDiscriminatorBase58("CommitAccount"),
  ]);
  const [ra, ca] = await Promise.all([
    getProgramAccounts(RPC_URL, PROGRAM_ID, [{ memcmp: { offset: 0, bytes: rd } }]),
    getProgramAccounts(RPC_URL, PROGRAM_ID, [{ memcmp: { offset: 0, bytes: cd } }]),
  ]);
  return {
    repos: ra.map((a) => decodeRepo(a.pubkey, b64ToBytes(a.account.data[0]))).filter((r) => r.name.length > 0),
    commits: ca.map((a) => decodeCommit(a.pubkey, b64ToBytes(a.account.data[0]))),
  };
}

const STEPS = [
  ["Commit locally", "Use the forge CLI like Git. Files are hashed with Git-compatible SHA-256 object IDs, so history is portable."],
  ["Store the content offchain", "File data goes to content-addressed storage (IPFS bundles, Arweave for tags) pinned in at least two places."],
  ["Anchor the proof onchain", "Each commit’s hash, parents, author and wallet signature are written to a Solana program, and folded into a running history root."],
  ["Verify anywhere", "Anyone can recompute the history root from the commits and compare it to the chain. No server has to be trusted."],
];

export default function HomePage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [demo, setDemo] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("demo")) {
      setDemo(true);
      setData(demoOverview());
      return;
    }
    load().then(setData).catch((e) => setError(String(e)));
  }, []);

  const s = useMemo(() => (data ? summarize(data) : null), [data]);
  const repos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.repos ?? [])
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.owner.toLowerCase().includes(q))
      .sort((a: RepoAccount, b: RepoAccount) => b.commitCount - a.commitCount);
  }, [data, query]);

  return (
    <>
      {demo && <div className="demo-banner">Demo mode: sample data for previewing the design. Remove <code>?demo</code> from the URL to see live chain data.</div>}

      <section className="hero" id="how-hero">
        <div className="card hero-card">
          <span className="badge ok">Live on Solana devnet</span>
          <h2>Version control you can verify, not just trust.</h2>
          <p>
            Forge is Git-style source control where the history, authorship and branch state live on
            Solana. File contents stay in cheap content-addressed storage; the onchain program holds the
            cryptographic proof. Nobody — including the host — can quietly rewrite the past.
          </p>
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <a className="btn" href="#repos">Browse repositories</a>
            <a className="btn ghost" href="#how">How it works</a>
          </div>
        </div>
        <div className="card" style={{ display: "grid", placeItems: "center", minHeight: 220 }}>
          <div style={{ textAlign: "center" }}>
            <SolanaLogo size={120} />
            <p className="muted" style={{ marginTop: 16 }}>Each commit costs about 0.0011 SOL on devnet, almost all of it account rent.</p>
          </div>
        </div>
      </section>

      <div className="title-row" id="overview">
        <h1>Network overview</h1>
        <span className="sp" />
        <span className="badge">Program <code>{shortAddress(PROGRAM_ID, 5)}</code></span>
      </div>

      {error && <div className="verify bad"><span className="ico">⚠</span><div><strong>Couldn’t reach the RPC.</strong><div className="muted">{error}</div></div></div>}
      {!data && !error && <Skeletons />}

      {s && data && (
        <>
          <div className="grid g4">
            <div className="card stat"><div className="label">Repositories</div><div className="num">{s.repoCount}</div></div>
            <div className="card stat"><div className="label">Total commits <span className="delta">+{s.last7} this week</span></div><div className="num">{s.commitCount}</div></div>
            <div className="card stat"><div className="label">Contributors</div><div className="num">{s.authorCount}</div></div>
            <div className="card stat"><div className="label">Signed commits</div><div className="num">{s.signedPct.toFixed(0)}%</div></div>
          </div>

          <div className="grid g-main" style={{ marginTop: 14 }}>
            <div className="card">
              <h3>Commit activity · last 30 days</h3>
              <AreaChart values={s.daily} labels={s.labels} />
            </div>
            <div className="card">
              <h3>Signature verification</h3>
              <div className="gauges">
                <Gauge pct={s.signedPct} color="g" label="Signed" />
                <Gauge pct={data.commits.length ? 100 - s.signedPct : 0} color="r" label="Unsigned" />
              </div>
              <p className="muted" style={{ marginTop: 14, fontSize: 12 }}>
                Signed commits carry an Ed25519 attestation from the author’s wallet, checked by the program.
              </p>
            </div>
          </div>

          <div className="grid g-main" style={{ marginTop: 14 }} id="repos">
            <div className="card">
              <h3>Repositories</h3>
              <input className="input" placeholder="Find a repository or owner…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ marginBottom: 8 }} />
              {repos.length === 0 && (
                <div className="empty"><h3>No repositories yet</h3>Run <code>forge init &amp;&amp; forge push</code> to create the first one.</div>
              )}
              {repos.map((r) => {
                const inner = (
                  <>
                    <Avatar address={r.owner} size={32} />
                    <div className="main">
                      <div className="repo-name">{r.name}</div>
                      <div className="stats"><span>by {shortAddress(r.owner)}</span><span>⎇ {r.defaultBranch}</span></div>
                    </div>
                    <Badge>{r.commitCount} commits</Badge>
                  </>
                );
                return demo ? <div className="repo" key={r.address}>{inner}</div> : <Link className="repo" key={r.address} href={`/repo/${r.address}`}>{inner}</Link>;
              })}
            </div>
            <div className="card">
              <h3>Activity heatmap · 16 weeks</h3>
              <Heatmap counts={s.heat} />
            </div>
          </div>
        </>
      )}

      <h2 className="section-title" id="how">How Forge works</h2>
      <div className="steps">
        {STEPS.map(([t, d], i) => (
          <div className="card step" key={t}><div className="n">{i + 1}</div><h4>{t}</h4><p>{d}</p></div>
        ))}
      </div>

      <div className="grid g-side" style={{ marginTop: 14 }}>
        <div className="card"><h3>Why onchain?</h3><p className="muted">A hosted Git service can edit or delete history. Here, every commit is an append-only record on a public ledger.</p></div>
        <div className="card"><h3>Why Solana?</h3><p className="muted">Sub-second confirmation and low transaction fees make it practical to anchor every single commit, not just releases.</p></div>
        <div className="card"><h3>Program provenance</h3><p className="muted">Link a deployed Solana program to the exact source commit it was built from, and verify the match.</p></div>
      </div>
    </>
  );
}
