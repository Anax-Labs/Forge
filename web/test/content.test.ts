import { afterEach, expect, test } from "bun:test";

import { ObjectStore, asText, cidFromDigest, loadContent } from "../lib/content.ts";
import { decodeBranch } from "../lib/decode.ts";

// A bundle produced by `forge push` for the public hello-forge demo repository.
const FIXTURE = new URL("./fixtures/hello-forge.car", import.meta.url);
const BUNDLE = "bafkreibpa6tegnhetrgfwjnqagjeavtogjwz45b75nqupkhoe67t5xqlny";
const HEAD = "30b8d59f866449aa0db9f8a062771ecc613a0ad0e1f56ddcc331bf5a10d25c80";
const car = new Uint8Array(await Bun.file(FIXTURE).arrayBuffer());
const digest = (bytes: Uint8Array) => new Uint8Array(new Bun.CryptoHasher("sha256").update(bytes).digest());
const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function serve(files: Record<string, Uint8Array>) {
  globalThis.fetch = (async (url: string) => {
    const body = files[String(url).split("/").pop() ?? ""];
    return body ? new Response(new Uint8Array(body)) : new Response("missing", { status: 404 });
  }) as unknown as typeof fetch;
}

test("CID text matches the Rust CLI", () => {
  expect(cidFromDigest(digest(car))).toBe(BUNDLE);
});

test("reads commits, folders and files from a real bundle", async () => {
  const store = await ObjectStore.fromCar(car);
  const commit = store.commit(HEAD);
  expect(commit.subject).toBe("Add hello.txt");
  expect(store.commit(commit.parents[0]).subject).toBe("Initial commit");
  const entries = store.list(HEAD, []);
  expect(entries.map((entry) => entry.name)).toEqual(["hello.txt", "README.md"]);
  expect(asText(store.blob(entries[0].oid))).toBe("Hello from Forge on Solana devnet.\n");
  expect(() => store.list(HEAD, ["nope"])).toThrow("not found");
});

test("altered content is never served", async () => {
  const changed = car.slice();
  changed[changed.length - 2] ^= 1;
  const store = await ObjectStore.fromCar(changed);
  const read = () => store.list(HEAD, []).forEach((entry) => store.blob(entry.oid));
  expect(read).toThrow("missing");
});

test("rejects truncated bundles", async () => {
  await expect(ObjectStore.fromCar(car.slice(0, car.length - 5))).rejects.toThrow("truncated");
});

test("binary files are not shown as text", () => {
  expect(asText(new Uint8Array([0x89, 0x50, 0, 1]))).toBeNull();
  expect(asText(new Uint8Array([0xff, 0xfe, 0x41]))).toBeNull();
});

test("loads content only when the manifest matches the onchain digest", async () => {
  const manifest = new TextEncoder().encode(
    JSON.stringify({ version: 1, head: `sha256:${HEAD}`, bundle: BUNDLE, attestations: BUNDLE }),
  );
  const onchain = digest(manifest);
  serve({ [cidFromDigest(onchain)]: manifest, [BUNDLE]: car });
  const content = await loadContent(["https://gateway.test"], onchain);
  expect(content.store.commit(content.head).subject).toBe("Add hello.txt");

  serve({ [cidFromDigest(onchain)]: new TextEncoder().encode("{}"), [BUNDLE]: car });
  await expect(loadContent(["https://gateway.test"], onchain)).rejects.toThrow("wrong content");
});

test("decodeBranch reads the manifest from the reserved bytes", () => {
  const account = new Uint8Array(187);
  account.set(new Uint8Array(32).fill(9), 155);
  expect(Array.from(decodeBranch("addr", account).manifest)).toEqual(Array(32).fill(9));
});
