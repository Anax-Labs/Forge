"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { CodeBrowser } from "@/components/CodeBrowser";
import { Avatar, Badge, CopyButton, Skeletons, dayLabel, timeAgo } from "@/components/ui";
import { base58Decode, shortAddress } from "@/lib/base58";
import { IPFS_GATEWAYS, PROGRAM_ID, RPC_URL } from "@/lib/config";
import { type ObjectStore, loadContent } from "@/lib/content";
import {
  type BranchAccount,
  type CommitAccount,
  type ProvenanceAccount,
  type RepoAccount,
  type TagAccount,
  decodeBranch,
  decodeCommit,
  decodeProvenance,
  decodeRepo,
  decodeTag,
} from "@/lib/decode";
import { accountDiscriminatorBase58 } from "@/lib/discriminator";
import { type MemcmpFilter, b64ToBytes, getAccountInfo, getProgramAccounts } from "@/lib/rpc";
import { bytesEqual, historyRootChain, isZero, shortHex, toHex } from "@/lib/verify";

interface Loaded {
  repo: RepoAccount;
  branches: BranchAccount[];
  commits: CommitAccount[];
  tags: TagAccount[];
  provenance: ProvenanceAccount[];
  historyOk: boolean | null;
}

/** Offchain contents of the selected branch. */
type Content =
  | { state: "loading" | "none" }
  | { state: "error"; message: string }
  | { state: "ready"; store: ObjectStore; head: string };

type Tab = "code" | "commits" | "branches" | "tags" | "provenance";

export default function RepoPage() {
  const params = useParams<{ pda: string }>();
  const pda = params?.pda;
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("code");
  const [branchName, setBranchName] = useState<string | null>(null);
  const [content, setContent] = useState<Content>({ state: "loading" });

  useEffect(() => {
    if (!pda) return;
    (async () => {
      try {
        const info = await getAccountInfo(RPC_URL, pda);
        if (!info) {
          setError("Repository account not found on this cluster.");
          return;
        }
        const repo = decodeRepo(pda, b64ToBytes(info.data[0]));
        const repoFilter: MemcmpFilter = { memcmp: { offset: 8, bytes: pda } };

        const [branchDisc, commitDisc, tagDisc, provDisc] = await Promise.all([
          accountDiscriminatorBase58("BranchAccount"),
          accountDiscriminatorBase58("CommitAccount"),
          accountDiscriminatorBase58("TagAccount"),
          accountDiscriminatorBase58("ProgramSourceAttestation"),
        ]);
        const withRepo = (disc: string): MemcmpFilter[] => [
          { memcmp: { offset: 0, bytes: disc } },
          repoFilter,
        ];
        const [branchAccts, commitAccts, tagAccts, provAccts] = await Promise.all([
          getProgramAccounts(RPC_URL, PROGRAM_ID, withRepo(branchDisc)),
          getProgramAccounts(RPC_URL, PROGRAM_ID, withRepo(commitDisc)),
          getProgramAccounts(RPC_URL, PROGRAM_ID, withRepo(tagDisc)),
          getProgramAccounts(RPC_URL, PROGRAM_ID, [
            { memcmp: { offset: 0, bytes: provDisc } },
            { memcmp: { offset: 40, bytes: pda } },
          ]),
        ]);

        const branches = branchAccts.map((a) => decodeBranch(a.pubkey, b64ToBytes(a.account.data[0])));
        const commits = commitAccts
          .map((a) => decodeCommit(a.pubkey, b64ToBytes(a.account.data[0])))
          .sort((a, b) => a.seq - b.seq);
        const tags = tagAccts.map((a) => decodeTag(a.pubkey, b64ToBytes(a.account.data[0])));
        const provenance = provAccts.map((a) =>
          decodeProvenance(a.pubkey, b64ToBytes(a.account.data[0])),
        );

        let historyOk: boolean | null = null;
        if (BigInt(commits.length) === BigInt(repo.commitCount)) {
          const root = await historyRootChain(
            base58Decode(pda),
            commits.map((c) => ({ oid: c.commitOid, seq: c.seq })),
          );
          historyOk = bytesEqual(root, repo.historyRoot);
        }
        setData({ repo, branches, commits, tags, provenance, historyOk });
      } catch (err) {
        setError(String(err));
      }
    })();
  }, [pda]);

  const branch =
    data?.branches.find((b) => b.name === (branchName ?? data.repo.defaultBranch)) ?? null;

  useEffect(() => {
    if (!data) return;
    if (!branch || isZero(branch.headCommit) || isZero(branch.manifest)) {
      setContent({ state: "none" });
      return;
    }
    let active = true;
    setContent({ state: "loading" });
    loadContent(IPFS_GATEWAYS, branch.manifest)
      .then(({ store, head }) => {
        if (!active) return;
        if (head !== toHex(branch.headCommit)) {
          setContent({ state: "error", message: "The published files are older than this branch." });
        } else setContent({ state: "ready", store, head });
      })
      .catch((err) => {
        if (active) setContent({ state: "error", message: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      active = false;
    };
  }, [data, branch]);

  const subject = (oid: string): string | null => {
    if (content.state !== "ready") return null;
    try {
      return content.store.commit(oid).subject;
    } catch {
      return null;
    }
  };

  const grouped = useMemo(() => {
    const groups: { day: string; items: CommitAccount[] }[] = [];
    for (const c of [...(data?.commits ?? [])].reverse()) {
      const day = dayLabel(c.authoredAt);
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.items.push(c);
      else groups.push({ day, items: [c] });
    }
    return groups;
  }, [data]);

  if (error)
    return (
      <div className="verify bad">
        <span className="ico">⚠</span>
        <div>
          <strong>{error}</strong>
          <div>
            <Link href="/repos">← Back to repositories</Link>
          </div>
        </div>
      </div>
    );
  if (!data) return <Skeletons />;

  const { repo, branches, commits, tags, provenance, historyOk } = data;
  const tagsByCommit = new Map<string, string[]>();
  for (const t of tags) {
    const k = toHex(t.targetCommit);
    tagsByCommit.set(k, [...(tagsByCommit.get(k) ?? []), t.name]);
  }

  return (
    <>
      <div className="page-title">
        <Avatar address={repo.owner} size={24} />
        <Link href={`/repos?q=${repo.owner}`} title={repo.owner}>{shortAddress(repo.owner)}</Link>
        <span className="sep">/</span>
        <Link href={`/repo/${repo.address}`}>{repo.name}</Link>
        <Badge>Public</Badge>
      </div>

      <nav className="tabs">
        {([
          ["code", "Code", null],
          ["commits", "Commits", commits.length],
          ["branches", "Branches", branches.length],
          ["tags", "Tags", tags.length],
          ["provenance", "Provenance", provenance.length],
        ] as [Tab, string, number | null][]).map(([id, label, n]) => (
          <button key={id} className={`tab ${tab === id ? "active" : ""}`} onClick={() => setTab(id)}>
            {label} {n !== null && <span className="counter">{n}</span>}
          </button>
        ))}
      </nav>

      <div className="layout">
        <main>
          {historyOk === true && (
            <div className="verify ok">
              <span className="ico">✓</span>
              <div>
                <strong>History verified</strong>
                <div className="muted">
                  The history root was recomputed in your browser from {commits.length} commit
                  {commits.length === 1 ? "" : "s"} and matches the onchain value.
                </div>
                <div className="root mono">{toHex(repo.historyRoot)}</div>
              </div>
            </div>
          )}
          {historyOk === false && (
            <div className="verify bad">
              <span className="ico">✗</span>
              <div>
                <strong>History mismatch</strong>
                <div className="muted">
                  The recomputed history root does not match the onchain value. Do not trust this
                  RPC response.
                </div>
              </div>
            </div>
          )}
          {historyOk === null && (
            <div className="verify warn">
              <span className="ico">!</span>
              <div>
                <strong>Verification incomplete</strong>
                <div className="muted">
                  Found {commits.length} of {repo.commitCount} commits; the RPC may be truncating results.
                </div>
              </div>
            </div>
          )}

          {tab === "code" && (
            <>
              {branches.length > 1 && (
                <select
                  className="input"
                  style={{ width: "auto", marginBottom: 12 }}
                  aria-label="Branch"
                  value={branch?.name ?? ""}
                  onChange={(e) => setBranchName(e.target.value)}
                >
                  {branches.map((b) => <option key={b.address}>{b.name}</option>)}
                </select>
              )}
              {content.state === "loading" && <Skeletons n={2} />}
              {content.state === "none" && (
                <div className="box">
                  <div className="empty">
                    <h3>Files not published</h3>
                    This repository’s history is onchain, but its files haven’t been shared on IPFS.
                  </div>
                </div>
              )}
              {content.state === "error" && (
                <div className="verify warn">
                  <span className="ico">!</span>
                  <div>
                    <strong>Couldn’t load the files</strong>
                    <div className="muted">{content.message}</div>
                  </div>
                </div>
              )}
              {content.state === "ready" && (
                <CodeBrowser key={content.head} store={content.store} head={content.head} repoName={repo.name} />
              )}
            </>
          )}

          {tab === "commits" &&
            (grouped.length === 0 ? (
              <div className="box"><div className="empty"><h3>No commits yet</h3>Push with <code>forge push</code>.</div></div>
            ) : (
              grouped.map((g) => (
                <div key={g.day}>
                  <div className="date-header">Commits on {g.day}</div>
                  <div className="box">
                    {g.items.map((c) => {
                      const hex = toHex(c.commitOid);
                      return (
                        <div className="commit" key={c.address}>
                          <div className="main">
                            <div className="title">
                              {subject(hex) ?? `Commit #${c.seq}`}{" "}
                              {(tagsByCommit.get(hex) ?? []).map((t) => (
                                <Badge key={t} kind="warn">🏷 {t}</Badge>
                              ))}
                            </div>
                            <div className="meta">
                              <Avatar address={c.author} size={16} />
                              <strong title={c.author}>{shortAddress(c.author)}</strong>
                              committed {timeAgo(c.authoredAt)} · {c.parentCount} parent
                              {c.parentCount === 1 ? "" : "s"}
                            </div>
                          </div>
                          {isZero(c.attestationHash) ? (
                            <Badge>Unsigned</Badge>
                          ) : (
                            <Badge kind="ok">Verified</Badge>
                          )}
                          <CopyButton text={hex} label={shortHex(c.commitOid, 4)} />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            ))}

          {tab === "branches" && (
            <div className="box">
              <div className="box-header">Branches</div>
              {branches.length === 0 && <div className="empty">No branches</div>}
              {branches.map((b) => (
                <div className="commit" key={b.address}>
                  <div className="main">
                    <div className="title">
                      ⎇ {b.name}{" "}
                      {b.name === repo.defaultBranch && <Badge>default</Badge>}
                    </div>
                    <div className="meta">head seq {b.headSeq} · authority {shortAddress(b.authority)}</div>
                  </div>
                  {isZero(b.headCommit) ? (
                    <Badge>empty</Badge>
                  ) : (
                    <CopyButton text={toHex(b.headCommit)} label={shortHex(b.headCommit, 4)} />
                  )}
                </div>
              ))}
            </div>
          )}

          {tab === "tags" && (
            <div className="box">
              <div className="box-header">Tags</div>
              {tags.length === 0 && <div className="empty">No tags</div>}
              {tags.map((t) => (
                <div className="commit" key={t.address}>
                  <div className="main">
                    <div className="title">🏷 {t.name}</div>
                    <div className="meta">tagger {shortAddress(t.tagger)}</div>
                  </div>
                  <Badge kind={t.signed === 1 ? "ok" : "neutral"}>{t.signed === 1 ? "Verified" : "Unsigned"}</Badge>
                  <CopyButton text={toHex(t.targetCommit)} label={shortHex(t.targetCommit, 4)} />
                </div>
              ))}
            </div>
          )}

          {tab === "provenance" && (
            <div className="box">
              <div className="box-header">Program source provenance</div>
              {provenance.length === 0 && <div className="empty">No provenance claims</div>}
              {provenance.map((p) => (
                <div className="commit" key={p.address}>
                  <div className="main">
                    <div className="title mono">{p.programId}</div>
                    <div className="meta">
                      built from commit <code>{shortHex(p.commitOid)}</code> · attested by {shortAddress(p.attester)}
                    </div>
                  </div>
                  <Badge kind={p.verified === 1 ? "ok" : "warn"}>{p.verified === 1 ? "Verified" : "Claim"}</Badge>
                </div>
              ))}
            </div>
          )}
        </main>

        <aside className="sidebar">
          <h3>About</h3>
          <div className="side-item">⎇ <span>Default branch <strong>{repo.defaultBranch}</strong></span></div>
          <div className="side-item">● <span><strong>{repo.commitCount}</strong> commits</span></div>
          <div className="side-item">⑂ <span><strong>{branches.length}</strong> branches · <strong>{tags.length}</strong> tags</span></div>
          <h3 style={{ marginTop: 24 }}>Onchain</h3>
          <dl className="muted" style={{ margin: 0 }}>
            <div className="side-item"><span>Repository<br /><code>{repo.address}</code></span></div>
            <div className="side-item"><span>Owner<br /><code>{repo.owner}</code></span></div>
            <div className="side-item"><span>Program<br /><code>{PROGRAM_ID}</code></span></div>
          </dl>
        </aside>
      </div>
    </>
  );
}
