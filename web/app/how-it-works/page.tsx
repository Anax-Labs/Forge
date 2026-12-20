import Link from "next/link";
import type { ReactNode } from "react";

import { HashDemo } from "@/components/HashDemo";
import { QuickStart } from "@/components/QuickStart";
import { SOURCE_URL } from "@/lib/config";

export const metadata = { title: "How it works" };

const STEPS = [
  ["Commit", "You commit on your own computer, as with Git. Each file and commit gets a fingerprint made from its contents."],
  ["Sign", "Your wallet signs the commit. This proves which wallet approved it."],
  ["Push", "Files go to IPFS if you choose to publish them. The commit’s fingerprint, order and signature proof go to Solana."],
  ["Verify", "Anyone can recompute the fingerprints and compare them with Solana. If anything was changed, they won’t match."],
];

const COMPARE = [
  ["Who keeps the official history", "The hosting company", "A Solana program"],
  ["Who wrote a commit", "A name and email anyone can type, unless signing is set up", "A wallet signature, required for every commit"],
  ["Spotting rewritten history", "You need your own older copy to compare", "Compare with the record on Solana"],
  ["Where files live", "The host’s servers", "IPFS, or only the author’s computer until published"],
  ["Private repositories", "Yes", "No. Published files are public"],
  ["Issues and pull requests", "Yes", "Not yet"],
  ["Cost", "Often free", "A small amount of SOL per commit"],
];

// Rent measured on devnet, 2026-12-20.
const COSTS = [
  ["Create a repository with its first branch", "0.0018"],
  ["Each commit", "0.0011"],
  ["Each extra branch", "0.0008"],
];

const FAQ: [string, ReactNode][] = [
  ["Do I need a wallet to look around?", "No. Browsing and verifying are free and need no wallet or account."],
  ["Does it use real money?", "No. Forge runs on devnet, Solana’s test network, where SOL is free and has no value."],
  ["Are my files stored on Solana?", "No. Solana stores fingerprints, wallet addresses and dates. File contents go to IPFS, and only if you turn publishing on."],
  ["Can I delete something after I publish it?", "Don’t count on it. Records on Solana are public, and others may keep copies of files published to IPFS. Never publish passwords or private keys."],
  ["What does “History verified” mean?", "Your browser recomputed the repository’s history from its commits and got the same fingerprint that Solana holds. It doesn’t mean the code is safe or bug-free."],
  ["What could still go wrong?", "Forge is a beta and hasn’t been independently audited. One key can currently upgrade the program. Published files are only available while someone keeps hosting them, and a stolen wallet can sign commits as its owner."],
];

export default function Page() {
  return (
    <>
      <div className="title-row"><h1>How Forge works</h1></div>
      <p className="lead">
        Forge separates the code from the proof. Files stay in ordinary storage, where space is cheap.
        Solana keeps a small, signed record that shows whether anything was changed.
      </p>

      <div className="steps">
        {STEPS.map(([title, text], i) => <div className="card step" key={title}><div className="n">{i + 1}</div><h4>{title}</h4><p>{text}</p></div>)}
      </div>

      <h2 className="section-title">Where everything lives</h2>
      <div className="card flow">
        <div><h4>Your computer</h4><ul><li>Your files and full history</li><li>Your wallet key, which never leaves it</li><li>The forge CLI</li></ul></div>
        <span aria-hidden>→</span>
        <div><h4>IPFS</h4><ul><li>Published files</li><li>Commit messages</li><li>Signed statements for each commit</li></ul></div>
        <span aria-hidden>→</span>
        <div><h4>Solana</h4><ul><li>Commit fingerprints, order and authors</li><li>Branches, tags and roles</li><li>Where to find the published files</li></ul></div>
      </div>

      <h2 className="section-title">See it for yourself</h2>
      <HashDemo />

      <h2 className="section-title">Compared with a hosted Git service</h2>
      <div className="card table-wrap">
        <table className="table">
          <thead><tr><th scope="col" /><th scope="col">Hosted Git service</th><th scope="col">Forge</th></tr></thead>
          <tbody>{COMPARE.map(([what, git, forge]) => <tr key={what}><th scope="row">{what}</th><td className="muted">{git}</td><td>{forge}</td></tr>)}</tbody>
        </table>
      </div>

      <div className="grid g2" style={{ marginTop: 36 }}>
        <div className="card">
          <h3>What it costs on devnet</h3>
          <table className="table">
            <thead><tr><th scope="col">Action</th><th scope="col" className="r">SOL</th></tr></thead>
            <tbody>{COSTS.map(([what, sol]) => <tr key={what}><td>{what}</td><td className="r">{sol}</td></tr>)}</tbody>
          </table>
          <p className="muted mt">This is the deposit Solana requires to store each record. Small transaction fees are extra. File size doesn’t affect it.</p>
        </div>
        <div className="card faq">
          <h3>Common questions</h3>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </div>

      <h2 className="section-title">Try it</h2>
      <QuickStart />
      <div className="actions">
        <Link className="btn" href="/repos">Browse repositories</Link>
        <a className="btn ghost" href={SOURCE_URL} target="_blank" rel="noreferrer">Source code ↗</a>
      </div>
    </>
  );
}
