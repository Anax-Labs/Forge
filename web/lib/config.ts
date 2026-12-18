// Runtime configuration for the explorer.

export const PROGRAM_ID =
  process.env.NEXT_PUBLIC_FORGE_PROGRAM_ID ??
  "JhgsYcquoDAqBS7V49s3mmX5zx5vcVUhc9wkwUoFNUT";

export const RPC_URL =
  process.env.NEXT_PUBLIC_FORGE_RPC ?? "https://api.devnet.solana.com";
