import type { ReactNode } from "react";
import Link from "next/link";

import "./globals.css";
import { SolanaLogo } from "@/components/SolanaLogo";
import { PROGRAM_ID, RPC_URL } from "@/lib/config";

export const metadata = {
  title: "Forge — onchain version control on Solana",
  description: "Git-like repositories whose history and authorship are anchored on Solana",
};

function cluster(): string {
  if (RPC_URL.includes("devnet")) return "devnet";
  if (RPC_URL.includes("testnet")) return "testnet";
  if (RPC_URL.includes("localhost") || RPC_URL.includes("127.0.0.1")) return "localnet";
  return "mainnet-beta";
}

export default function RootLayout({ children }: { children: ReactNode }) {
  const c = cluster();
  const explorer = `https://explorer.solana.com/address/${PROGRAM_ID}${c === "mainnet-beta" ? "" : `?cluster=${c}`}`;
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <nav className="nav">
            <Link href="/" className="brand">
              <SolanaLogo size={26} /> Forge <span className="beta">Beta</span>
            </Link>
            <div className="pill-nav">
              <Link href="/#overview" className="on">Overview</Link>
              <Link href="/#repos">Repositories</Link>
              <Link href="/#how">How it works</Link>
            </div>
            <span className="net"><span className="dot" /> {c}</span>
            <a className="btn" href={explorer} target="_blank" rel="noreferrer">View program ↗</a>
          </nav>
          {children}
          <footer className="footer">
            Beta on Solana {c}. Not independently audited. Everything published here is public.
          </footer>
        </div>
      </body>
    </html>
  );
}
