import { expect, test } from "bun:test";

import { accountDiscriminator } from "../lib/discriminator.ts";
import { classify, demoNetwork, summarizeRepos, topContributors } from "../lib/network.ts";
import { gitBlobId, toHex } from "../lib/verify.ts";
import { ObjectStore } from "../lib/content.ts";

async function account(kind: string, size: number, set: (b: Uint8Array) => void) {
  const bytes = new Uint8Array(size);
  bytes.set(await accountDiscriminator(kind));
  set(bytes);
  return {
    pubkey: kind,
    account: { data: [Buffer.from(bytes).toString("base64"), "base64"] as [string, "base64"], owner: "", executable: false, lamports: 10 },
  };
}

test("classify separates account types and totals rent", async () => {
  const n = await classify([
    await account("RepositoryAccount", 256, (b) => b.set(new TextEncoder().encode("demo"), 72)),
    await account("CommitAccount", 282, () => {}),
    await account("BranchAccount", 187, (b) => b.set(new TextEncoder().encode("main"), 40)),
    await account("TagAccount", 178, () => {}),
    await account("PermissionAccount", 90, () => {}),
  ]);
  expect([n.repos.length, n.commits.length, n.branches.length, n.tags.length]).toEqual([1, 1, 1, 1]);
  expect(n.repos[0].name).toBe("demo");
  expect(n.lamports).toBe(50);
});

test("repository summaries count only their own records", () => {
  const n = demoNetwork();
  const rows = summarizeRepos(n);
  expect(rows.reduce((sum, r) => sum + n.commits.filter((c) => c.repo === r.repo.address).length, 0)).toBe(n.commits.length);
  expect(rows.map((r) => r.published)).toEqual([true, false, true, false, true]);
  const top = topContributors(n);
  expect(top[0].commits).toBeGreaterThanOrEqual(top[top.length - 1].commits);
});

test("the fingerprint demo gives the real ID of a file", async () => {
  const car = new Uint8Array(await Bun.file(new URL("./fixtures/hello-forge.car", import.meta.url)).arrayBuffer());
  const head = "30b8d59f866449aa0db9f8a062771ecc613a0ad0e1f56ddcc331bf5a10d25c80";
  const file = (await ObjectStore.fromCar(car)).list(head, []).find((e) => e.name === "hello.txt");
  expect(toHex(await gitBlobId("Hello from Forge on Solana devnet.\n"))).toBe(file?.oid ?? "");
});
