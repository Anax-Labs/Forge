"use client";

import Link from "next/link";
import { useMemo } from "react";

import { AreaChart, BarList, Heatmap } from "@/components/charts";
import { DemoBanner, LoadError, SolanaCard, useNetwork } from "@/components/network";
import { QuickStart } from "@/components/QuickStart";
import { SolanaLogo } from "@/components/SolanaLogo";
import { Avatar, Badge, CopyButton, Skeletons, timeAgo } from "@/components/ui";
import { shortAddress } from "@/lib/base58";
import { PROGRAM_ID } from "@/lib/config";
import { summarizeRepos, topContributors } from "@/lib/network";
import { summarize } from "@/lib/overview";
import { toHex } from "@/lib/verify";

const FEATURES = [
  ["Signed by the author", "Every commit carries a signature from its author’s wallet. The Solana program checks it and rejects commits without one."],
  ["History you can recheck", "Commits are folded into one running fingerprint onchain. Your browser recomputes it on every repository page."],
  ["Files stored on IPFS", "Owners can publish their files so anyone can browse or clone them. Every file is checked against its fingerprint."],
  ["Familiar commands", "The forge CLI works like Git: init, add, commit, push, pull, branch and clone."],
  ["Shared repositories", "Owners can give other wallets a role: reader, writer, maintainer or admin."],
  ["Program provenance", "Link a deployed Solana program to the source commit its author says it was built from."],
];

export function OverviewView() {
  const { data, error, demo } = useNetwork();
  const v = useMemo(() => {
    if (!data) return null;
    const repos = summarizeRepos(data);
    return {
      s: summarize(data),
      published: repos.filter((r) => r.published).length,
      names: new Map(data.repos.map((r) => [r.address, r.name])),
      recent: [...data.commits].sort((a, b) => b.authoredAt - a.authoredAt || b.seq - a.seq).slice(0, 6),
      top: topContributors(data),
      active: [...data.repos].sort((a, b) => b.commitCount - a.commitCount).slice(0, 5),
    };
  }, [data]);

  return (
    <>
      {demo && <DemoBanner />}
      <section className="hero">
        <div className="card hero-card">
          <Badge kind="ok">Live on Solana devnet</Badge>
          <h2>Version control you can verify, not just trust.</h2>
          <p>
            Forge works like Git, but records who wrote each commit, and in what order, on the Solana
            blockchain. Files stay in low-cost storage while Solana keeps the proof, so a changed or
            missing commit can be detected by anyone.
          </p>
          <div className="actions">
            <Link className="btn" href="/repos">Browse repositories</Link>
            <Link className="btn ghost" href="/how-it-works">How it works</Link>
          </div>
        </div>
        <div className="card" style={{ display: "grid", placeItems: "center", minHeight: 220 }}>
          <div style={{ textAlign: "center" }}>
            <SolanaLogo size={110} />
            <p className="muted" style={{ marginTop: 16 }}>A commit costs about 0.0011 SOL on devnet, whatever the size of your files.</p>
          </div>
        </div>
      </section>

      <div className="title-row" style={{ marginTop: 28 }}>
        <h1>Network overview</h1>
        <span className="sp" />
        <span className="muted">Program</span> <CopyButton text={PROGRAM_ID} label={shortAddress(PROGRAM_ID, 5)} />
      </div>

      {error && <LoadError message={error} />}
      {!data && !error && <Skeletons />}

      {v && data && (
        <>
          <div className="grid g4">
            <div className="card stat"><div className="label">Repositories</div><div className="num">{v.s.repoCount}</div><div className="sub">{v.published} with published files</div></div>
            <div className="card stat"><div className="label">Commits</div><div className="num">{v.s.commitCount}</div><div className="sub">{v.s.last7} in the last 7 days</div></div>
            <div className="card stat"><div className="label">Contributors</div><div className="num">{v.s.authorCount}</div><div className="sub">Wallets that signed a commit</div></div>
            <div className="card stat"><div className="label">SOL held as rent</div><div className="num">{(data.lamports / 1e9).toFixed(4)}</div><div className="sub">Across all Forge records</div></div>
          </div>

          <div className="grid g-main mt">
            <div className="card">
              <h3>Commits per day · last 30 days</h3>
              <AreaChart values={v.s.daily} labels={v.s.labels} />
            </div>
            <SolanaCard />
          </div>

          <div className="grid g-main mt">
            <div className="card feed">
              <h3>Latest commits</h3>
              {v.recent.length === 0 && <div className="empty">No commits yet.</div>}
              {v.recent.map((c) => {
                const inner = (
                  <>
                    <Avatar address={c.author} size={28} />
                    <div className="main">
                      <div className="repo-name">{v.names.get(c.repo) ?? "Unknown repository"}</div>
                      <div className="stats"><span>by {shortAddress(c.author)}</span><span>{timeAgo(c.authoredAt)}</span></div>
                    </div>
                    <code className="muted">{toHex(c.commitOid).slice(0, 8)}</code>
                  </>
                );
                return demo
                  ? <div className="repo" key={c.address}>{inner}</div>
                  : <Link className="repo" key={c.address} href={`/repo/${c.repo}`}>{inner}</Link>;
              })}
            </div>
            <div className="card">
              <h3>Commit activity · 16 weeks</h3>
              <Heatmap counts={v.s.heat} />
            </div>
          </div>

          <div className="grid g-side mt">
            <div className="card">
              <h3>Commits by repository <Link className="more" href="/repos">See all</Link></h3>
              <BarList rows={v.active.map((r) => ({ key: r.address, label: r.name, value: r.commitCount }))} />
            </div>
            <div className="card">
              <h3>Commits by contributor</h3>
              <BarList rows={v.top.map((t) => ({ key: t.address, label: <><Avatar address={t.address} /> {shortAddress(t.address)}</>, value: t.commits }))} />
            </div>
            <div className="card">
              <h3>Records on Solana</h3>
              <BarList rows={[
                { key: "c", label: "Commits", value: data.commits.length },
                { key: "r", label: "Repositories", value: data.repos.length },
                { key: "b", label: "Branches", value: data.branches.length },
                { key: "t", label: "Tags", value: data.tags.length },
              ]} />
            </div>
          </div>
        </>
      )}

      <h2 className="section-title">What Forge gives you</h2>
      <div className="grid g-side">
        {FEATURES.map(([title, text]) => <div className="card feature" key={title}><h4>{title}</h4><p>{text}</p></div>)}
      </div>

      <h2 className="section-title">Try it</h2>
      <QuickStart />
    </>
  );
}
