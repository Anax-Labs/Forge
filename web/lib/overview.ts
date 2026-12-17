// Aggregates onchain data for the dashboard, plus an opt-in demo dataset.

import { decodeCommit, decodeRepo, type CommitAccount, type RepoAccount } from "./decode.ts";

export interface Overview {
  repos: RepoAccount[];
  commits: CommitAccount[];
}

const DAY = 86400;

export function summarize({ repos, commits }: Overview, now = Date.now() / 1000) {
  const signed = commits.filter((c) => c.attestationHash.some((b) => b !== 0)).length;
  const authors = new Set(commits.map((c) => c.author));
  const dayIndex = (t: number) => Math.floor((now - t) / DAY);

  // last 30 days, oldest first
  const daily = Array<number>(30).fill(0);
  const labels = Array.from({ length: 30 }, (_, i) =>
    new Date((now - (29 - i) * DAY) * 1000).toLocaleDateString(undefined, { month: "short", day: "numeric" }),
  );
  // 16 weeks heatmap, column-major (7 rows per week), oldest first
  const heat = Array<number>(16 * 7).fill(0);
  for (const c of commits) {
    const d = dayIndex(c.authoredAt);
    if (d >= 0 && d < 30) daily[29 - d] += 1;
    if (d >= 0 && d < 112) heat[111 - d] += 1;
  }
  const last7 = daily.slice(-7).reduce((a, b) => a + b, 0);
  return {
    repoCount: repos.length,
    commitCount: commits.length,
    authorCount: authors.size,
    signedPct: commits.length ? (signed / commits.length) * 100 : 0,
    last7,
    daily,
    labels,
    heat,
  };
}

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

/** Clearly-labelled sample data so the UI can be reviewed before anything is deployed. */
export function demoOverview(now = Date.now() / 1000): Overview {
  const r = rng(7);
  const addr = () => Array.from({ length: 44 }, () => "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"[Math.floor(r() * 58)]).join("");
  const names = ["forge-core", "solana-notes", "dex-router", "nft-toolkit", "dao-governance"];
  const owners = [addr(), addr(), addr()];
  const repos = names.map((name, i) => ({
    address: addr(), owner: owners[i % 3], repoId: addr(), name, defaultBranch: "main",
    historyRoot: new Uint8Array(32), commitCount: 0,
  })) as RepoAccount[];
  const commits: CommitAccount[] = [];
  for (let d = 111; d >= 0; d -= 1) {
    const n = Math.floor(r() * r() * 7 * (d < 30 ? 1.6 : 1));
    for (let k = 0; k < n; k += 1) {
      const repo = repos[Math.floor(r() * repos.length)];
      repo.commitCount += 1;
      commits.push({
        address: addr(), repo: repo.address, commitOid: new Uint8Array(32), parentCount: 1,
        parentA: new Uint8Array(32), parentB: new Uint8Array(32), treeOid: new Uint8Array(32),
        author: owners[Math.floor(r() * 3)], authoredAt: now - d * DAY - r() * DAY * 0.9,
        attestationHash: r() < 0.88 ? new Uint8Array(32).fill(1) : new Uint8Array(32), seq: commits.length,
      });
    }
  }
  return { repos, commits };
}

export { decodeCommit, decodeRepo };
