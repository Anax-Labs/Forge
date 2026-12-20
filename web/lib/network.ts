// Everything the dashboard pages show, read from the chain in one request.

import {
  decodeBranch, decodeCommit, decodeRepo, decodeTag,
  type BranchAccount, type CommitAccount, type RepoAccount, type TagAccount,
} from "./decode.ts";
import { accountDiscriminator } from "./discriminator.ts";
import { demoOverview } from "./overview.ts";
import { b64ToBytes, getProgramAccounts, rpc, type RpcAccount } from "./rpc.ts";
import { isZero, toHex } from "./verify.ts";

export interface Network {
  repos: RepoAccount[];
  commits: CommitAccount[];
  branches: BranchAccount[];
  tags: TagAccount[];
  /** Lamports held by all Forge accounts as rent. */
  lamports: number;
}

/** Sorts raw program accounts by type, using Anchor's 8-byte discriminators. */
export async function classify(accounts: RpcAccount[]): Promise<Network> {
  const [repo, commit, branch, tag] = await Promise.all(
    ["RepositoryAccount", "CommitAccount", "BranchAccount", "TagAccount"].map(async (name) =>
      toHex(await accountDiscriminator(name)),
    ),
  );
  const out: Network = { repos: [], commits: [], branches: [], tags: [], lamports: 0 };
  for (const { pubkey, account } of accounts) {
    const bytes = b64ToBytes(account.data[0]);
    const kind = toHex(bytes.subarray(0, 8));
    out.lamports += account.lamports;
    if (kind === repo) out.repos.push(decodeRepo(pubkey, bytes));
    else if (kind === commit) out.commits.push(decodeCommit(pubkey, bytes));
    else if (kind === branch) out.branches.push(decodeBranch(pubkey, bytes));
    else if (kind === tag) out.tags.push(decodeTag(pubkey, bytes));
  }
  out.repos = out.repos.filter((r) => r.name.length > 0);
  return out;
}

const MAX_AGE = 30_000;
let cached: { at: number; value: Promise<Network> } | null = null;

/** Loads the network, reusing a recent result when moving between pages. */
export function loadNetwork(url: string, programId: string): Promise<Network> {
  if (cached && Date.now() - cached.at < MAX_AGE) return cached.value;
  const value = getProgramAccounts(url, programId).then(classify);
  const entry = { at: Date.now(), value };
  cached = entry;
  value.catch(() => {
    if (cached === entry) cached = null;
  });
  return value;
}

export interface RepoSummary {
  repo: RepoAccount;
  branches: number;
  tags: number;
  contributors: number;
  /** Unix seconds of the newest commit, or 0. */
  lastCommit: number;
  /** Whether any branch records published files (ADR 0010). */
  published: boolean;
}

export function summarizeRepos(n: Network): RepoSummary[] {
  return n.repos.map((repo) => {
    const commits = n.commits.filter((c) => c.repo === repo.address);
    const branches = n.branches.filter((b) => b.repo === repo.address);
    return {
      repo,
      branches: branches.length,
      tags: n.tags.filter((t) => t.repo === repo.address).length,
      contributors: new Set(commits.map((c) => c.author)).size,
      lastCommit: commits.reduce((max, c) => Math.max(max, c.authoredAt), 0),
      published: branches.some((b) => !isZero(b.manifest)),
    };
  });
}

export function topContributors(n: Network, limit = 5): { address: string; commits: number }[] {
  const counts = new Map<string, number>();
  for (const c of n.commits) counts.set(c.author, (counts.get(c.author) ?? 0) + 1);
  return [...counts]
    .map(([address, commits]) => ({ address, commits }))
    .sort((a, b) => b.commits - a.commits)
    .slice(0, limit);
}

export interface SolanaStatus {
  slot: number;
  epoch: number;
  epochPct: number;
  tps: number;
}

export async function loadSolanaStatus(url: string): Promise<SolanaStatus> {
  const [info, samples] = await Promise.all([
    rpc<{ absoluteSlot: number; epoch: number; slotIndex: number; slotsInEpoch: number }>(url, "getEpochInfo", []),
    rpc<{ numTransactions: number; samplePeriodSecs: number }[]>(url, "getRecentPerformanceSamples", [1]),
  ]);
  const s = samples[0];
  return {
    slot: info.absoluteSlot,
    epoch: info.epoch,
    epochPct: (info.slotIndex / info.slotsInEpoch) * 100,
    tps: s ? s.numTransactions / s.samplePeriodSecs : 0,
  };
}

/** Sample network for `?demo`. */
export function demoNetwork(): Network {
  const { repos, commits } = demoOverview();
  const branches = repos.map((r, i): BranchAccount => ({
    address: `${r.address}b`, repo: r.address, name: "main", headCommit: new Uint8Array(32).fill(1),
    headSeq: 1, authority: r.owner, manifest: new Uint8Array(32).fill(i % 2 ? 0 : 1),
  }));
  return { repos, commits, branches, tags: [], lamports: commits.length * 1_055_750 + repos.length * 1_799_925 };
}
