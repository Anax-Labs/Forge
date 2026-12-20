// Runtime configuration for the explorer.

export const PROGRAM_ID =
  process.env.NEXT_PUBLIC_FORGE_PROGRAM_ID ??
  "JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT";

export const RPC_URL =
  process.env.NEXT_PUBLIC_FORGE_RPC ?? "https://api.devnet.solana.com";

/** Cluster name implied by the RPC address. */
export function cluster(): string {
  if (RPC_URL.includes("devnet")) return "devnet";
  if (RPC_URL.includes("testnet")) return "testnet";
  if (RPC_URL.includes("localhost") || RPC_URL.includes("127.0.0.1")) return "localnet";
  return "mainnet-beta";
}

export function explorerUrl(address: string): string {
  const c = cluster();
  return `https://explorer.solana.com/address/${address}${c === "mainnet-beta" ? "" : `?cluster=${c}`}`;
}

export const SOURCE_URL = "https://github.com/Anax-Labs/Forge";

/** Public IPFS gateways, tried in order. Their responses are always re-hashed. */
export const IPFS_GATEWAYS = (
  process.env.NEXT_PUBLIC_FORGE_IPFS_GATEWAYS ??
  "https://gateway.pinata.cloud,https://ipfs.io,https://dweb.link"
)
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean);
