import type { ReactNode } from "react";
import Link from "next/link";

import "./globals.css";
import { RPC_URL } from "@/lib/config";

export const metadata = {
  title: "Forge — onchain version control",
  description: "Git-like repositories anchored on Solana",
};

function network(): string {
  if (RPC_URL.includes("devnet")) return "devnet";
  if (RPC_URL.includes("testnet")) return "testnet";
  if (RPC_URL.includes("localhost") || RPC_URL.includes("127.0.0.1")) return "localnet";
  return "mainnet";
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">
            <span className="logo">F</span> Forge
          </Link>
          <span className="spacer" />
          <span className="net">● {network()}</span>
        </header>
        <div className="container">{children}</div>
      </body>
    </html>
  );
}
