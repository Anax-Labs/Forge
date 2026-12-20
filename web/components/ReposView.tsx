"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { DemoBanner, LoadError, useNetwork } from "@/components/network";
import { Avatar, Badge, Skeletons, timeAgo } from "@/components/ui";
import { shortAddress } from "@/lib/base58";
import { summarizeRepos, type RepoSummary } from "@/lib/network";

const SORTS = {
  recent: ["Recently updated", (a: RepoSummary, b: RepoSummary) => b.lastCommit - a.lastCommit],
  commits: ["Most commits", (a: RepoSummary, b: RepoSummary) => b.repo.commitCount - a.repo.commitCount],
  name: ["Name", (a: RepoSummary, b: RepoSummary) => a.repo.name.localeCompare(b.repo.name)],
} as const;
type Sort = keyof typeof SORTS;

const plural = (n: number, word: string) => (n === 1 ? word : `${word}${word.endsWith("ch") ? "es" : "s"}`);

function RepoCard({ r, link }: { r: RepoSummary; link: boolean }) {
  const inner = (
    <>
      <div className="top">
        <Avatar address={r.repo.owner} size={36} />
        <div>
          <div className="repo-name">{r.repo.name}</div>
          <div className="muted">by {shortAddress(r.repo.owner)}</div>
        </div>
        {r.published ? <Badge kind="ok">Files published</Badge> : <Badge>History only</Badge>}
      </div>
      <div className="nums">
        <span><b>{r.repo.commitCount}</b>{plural(r.repo.commitCount, "commit")}</span>
        <span><b>{r.branches}</b>{plural(r.branches, "branch")}</span>
        <span><b>{r.tags}</b>{plural(r.tags, "tag")}</span>
        <span><b>{r.contributors}</b>{plural(r.contributors, "contributor")}</span>
      </div>
      <div className="muted">{r.lastCommit ? `Last commit ${timeAgo(r.lastCommit)}` : "No commits yet"}</div>
    </>
  );
  return link ? <Link className="card repo-card" href={`/repo/${r.repo.address}`}>{inner}</Link> : <div className="card repo-card">{inner}</div>;
}

export function ReposView() {
  const { data, error, demo } = useNetwork();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("recent");
  const [publishedOnly, setPublishedOnly] = useState(false);

  useEffect(() => {
    setQuery(new URLSearchParams(window.location.search).get("q") ?? "");
  }, []);

  const all = useMemo(() => (data ? summarizeRepos(data) : []), [data]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return all
      .filter((r) => !publishedOnly || r.published)
      .filter((r) => !q || [r.repo.name, r.repo.owner, r.repo.address].some((t) => t.toLowerCase().includes(q)))
      .sort(SORTS[sort][1]);
  }, [all, query, sort, publishedOnly]);

  return (
    <>
      {demo && <DemoBanner />}
      <div className="title-row"><h1>Repositories</h1></div>
      <p className="lead">
        Every repository recorded on Solana. “Files published” means you can read and clone the code.
        “History only” means the commits are onchain but the owner hasn’t shared the files.
      </p>
      {error && <LoadError message={error} />}
      {!data && !error && <Skeletons />}
      {data && (
        <>
          <div className="grid g4">
            <div className="card stat"><div className="label">Repositories</div><div className="num">{all.length}</div></div>
            <div className="card stat"><div className="label">Files published</div><div className="num">{all.filter((r) => r.published).length}</div></div>
            <div className="card stat"><div className="label">Owners</div><div className="num">{new Set(all.map((r) => r.repo.owner)).size}</div></div>
            <div className="card stat"><div className="label">Commits</div><div className="num">{data.commits.length}</div></div>
          </div>
          <div className="toolbar">
            <input className="input" aria-label="Search repositories" placeholder="Search by name, owner or address…" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select className="input" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {(Object.keys(SORTS) as Sort[]).map((k) => <option key={k} value={k}>{SORTS[k][0]}</option>)}
            </select>
            <label className="check"><input type="checkbox" checked={publishedOnly} onChange={(e) => setPublishedOnly(e.target.checked)} /> Files published</label>
          </div>
          {shown.length === 0 ? (
            <div className="card empty">
              <h3 style={{ justifyContent: "center" }}>{all.length ? "No matching repositories" : "No repositories yet"}</h3>
              {all.length ? "Try a different search or filter." : <>Run <code>forge init</code> and <code>forge push</code> to create the first one.</>}
            </div>
          ) : (
            <div className="grid g2">{shown.map((r) => <RepoCard key={r.repo.address} r={r} link={!demo} />)}</div>
          )}
        </>
      )}
    </>
  );
}
