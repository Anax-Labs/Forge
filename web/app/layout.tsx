import type { ReactNode } from "react";
import Link from "next/link";

import "./globals.css";
import { SolanaLogo } from "@/components/SolanaLogo";
import { NavLinks } from "@/components/NavLinks";
import { PROGRAM_ID, SOURCE_URL, cluster, explorerUrl } from "@/lib/config";

export const metadata = {
  title: { default: "Forge — onchain version control on Solana", template: "%s · Forge" },
  description: "Git-like repositories whose history and authorship are anchored on Solana",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const c = cluster();
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <nav className="nav">
            <Link href="/" className="brand">
              <SolanaLogo size={26} /> Forge <span className="beta">Beta</span>
            </Link>
            <NavLinks />
            <span className="net"><span className="dot" /> {c}</span>
            <a className="btn" href={explorerUrl(PROGRAM_ID)} target="_blank" rel="noreferrer">View program ↗</a>
          </nav>
          {children}
          <footer className="footer">
            Beta on Solana {c}. Not independently audited. Everything published here is public.{" "}
            <a href={SOURCE_URL} target="_blank" rel="noreferrer">Source code ↗</a>
          </footer>
        </div>
      </body>
    </html>
  );
}
