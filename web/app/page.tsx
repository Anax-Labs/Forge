"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Avatar, Badge, Skeletons } from "@/components/ui";
import { shortAddress } from "@/lib/base58";
import { PROGRAM_ID, RPC_URL } from "@/lib/config";
import { decodeRepo, type RepoAccount } from "@/lib/decode";
import { accountDiscriminatorBase58 } from "@/lib/discriminator";
import { b64ToBytes, getProgramAccounts } from "@/lib/rpc";

export default function HomePage() {
  const [repos, setRepos] = useState<RepoAccount[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    accountDiscriminatorBase58("RepositoryAccount")
      .then((disc) =>
        getProgramAccounts(RPC_URL, PROGRAM_ID, [{ memcmp: { offset: 0, bytes: disc } }]),
      )
      .then((accounts) =>
        setRepos(
          accounts
            .map((a) => {
              try {
                return decodeRepo(a.pubkey, b64ToBytes(a.account.data[0]));
              } catch {
                return null;
              }
            })
            .filter((r): r is RepoAccount => r !== null && r.name.length > 0),
        ),
      )
      .catch((err) => setError(String(err)));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (repos ?? [])
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.owner.toLowerCase().includes(q))
      .sort((a, b) => b.commitCount - a.commitCount);
  }, [repos, query]);

  return (
    <>
      <section className="hero">
        <h1>Version control, anchored on Solana.</h1>
        <p>
          Every commit, branch, and signature is verifiable onchain. Browse repositories and check
          their history yourself — nothing here is taken on trust.
        </p>
      </section>

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <input
          className="input"
          placeholder="Find a repository or owner…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {error && (
        <div className="verify bad">
          <span className="ico">⚠</span>
          <div>
            <strong>Couldn&apos;t reach the RPC.</strong>
            <div className="muted">{error}</div>
          </div>
        </div>
      )}
      {!repos && !error && <Skeletons />}
      {repos && (
        <div className="box">
          <div className="box-header">
            {filtered.length} {filtered.length === 1 ? "repository" : "repositories"}
          </div>
          {filtered.length === 0 && (
            <div className="empty">
              <h3>No repositories found</h3>
              <div className="mono">{PROGRAM_ID}</div>
            </div>
          )}
          <div style={{ padding: "0 16px" }}>
            {filtered.map((repo) => (
              <div className="repo-card" key={repo.address}>
                <div style={{ minWidth: 0 }}>
                  <h3>
                    <Link href={`/repo/${repo.address}`}>
                      <span className="muted" style={{ fontWeight: 400 }}>
                        {shortAddress(repo.owner)} /{" "}
                      </span>
                      {repo.name}
                    </Link>{" "}
                    <Badge>Public</Badge>
                  </h3>
                  <div className="stats">
                    <span>⎇ {repo.defaultBranch}</span>
                    <span>● {repo.commitCount} {repo.commitCount === 1 ? "commit" : "commits"}</span>
                    <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                      <Avatar address={repo.owner} size={16} /> {shortAddress(repo.owner)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
