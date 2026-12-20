// Repository contents from IPFS (ADR 0010). Gateways are untrusted: the manifest
// must hash to the onchain digest, and every object is indexed by the hash of its
// own bytes, so content that does not match is never found.

import { toHex } from "./verify.ts";

export type Entry = { name: string; mode: string; oid: string; kind: "tree" | "blob" | "link" | "submodule" };
export interface CommitInfo {
  tree: string;
  parents: string[];
  subject: string;
  message: string;
}
export interface Manifest {
  version: number;
  head: string;
  bundle: string;
  attestations: string;
}

const MAX_BUNDLE = 64 * 1024 * 1024;
const CID_PREFIX = [0x01, 0x55, 0x12, 0x20]; // CIDv1, raw, sha2-256, 32 bytes
const decoder = new TextDecoder();

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes);
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", copy.buffer)));
}

/** CIDv1 (raw, sha256) text for a 32-byte digest. */
export function cidFromDigest(digest: Uint8Array): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz234567";
  const bytes = [...CID_PREFIX, ...digest];
  let out = "b";
  let buffer = 0;
  let bits = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += alphabet[(buffer >>> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
  }
  if (bits > 0) out += alphabet[(buffer << (5 - bits)) & 31];
  return out;
}

function uvarint(bytes: Uint8Array, start: number): [number, number] {
  let value = 0;
  let scale = 1;
  for (let pos = start; pos < bytes.length && pos < start + 7; pos += 1) {
    value += (bytes[pos] & 0x7f) * scale;
    if ((bytes[pos] & 0x80) === 0) return [value, pos + 1];
    scale *= 128;
  }
  throw new Error("invalid bundle length");
}

/** Git objects from a CAR, keyed by the SHA-256 of their framed bytes (the Git OID). */
export class ObjectStore {
  private constructor(private readonly objects: Map<string, { type: string; data: Uint8Array }>) {}

  static async fromCar(car: Uint8Array): Promise<ObjectStore> {
    const objects = new Map<string, { type: string; data: Uint8Array }>();
    const [headerLength, headerStart] = uvarint(car, 0);
    let pos = headerStart + headerLength;
    while (pos < car.length) {
      const [length, start] = uvarint(car, pos);
      const end = start + length;
      if (length < 36 || end > car.length) throw new Error("truncated bundle");
      const framed = car.subarray(start + 36, end);
      const zero = framed.indexOf(0);
      if (zero < 0) throw new Error("invalid object framing");
      const [type, size] = decoder.decode(framed.subarray(0, zero)).split(" ");
      const data = framed.subarray(zero + 1);
      if (Number(size) !== data.length) throw new Error("object length mismatch");
      objects.set(await sha256Hex(framed), { type, data });
      pos = end;
    }
    return new ObjectStore(objects);
  }

  private get(oid: string, type: string): Uint8Array {
    const object = this.objects.get(oid);
    if (!object || object.type !== type) throw new Error(`${type} ${oid.slice(0, 8)} is missing`);
    return object.data;
  }

  commit(oid: string): CommitInfo {
    const text = decoder.decode(this.get(oid, "commit"));
    const split = text.indexOf("\n\n");
    const headers = (split < 0 ? text : text.slice(0, split)).split("\n");
    const message = split < 0 ? "" : text.slice(split + 2).trimEnd();
    const values = (key: string) =>
      headers.filter((line) => line.startsWith(`${key} `)).map((line) => line.slice(key.length + 1));
    return {
      tree: values("tree")[0] ?? "",
      parents: values("parent"),
      subject: message.split("\n")[0],
      message,
    };
  }

  tree(oid: string): Entry[] {
    const data = this.get(oid, "tree");
    const entries: Entry[] = [];
    for (let pos = 0; pos < data.length; ) {
      const space = data.indexOf(0x20, pos);
      const zero = data.indexOf(0, space);
      if (space < 0 || zero < 0 || zero + 33 > data.length) throw new Error("invalid tree");
      const mode = decoder.decode(data.subarray(pos, space));
      const kind =
        mode === "40000" ? "tree" : mode === "120000" ? "link" : mode === "160000" ? "submodule" : "blob";
      entries.push({
        mode,
        kind,
        name: decoder.decode(data.subarray(space + 1, zero)),
        oid: toHex(data.subarray(zero + 1, zero + 33)),
      });
      pos = zero + 33;
    }
    return entries.sort(
      (a, b) => Number(b.kind === "tree") - Number(a.kind === "tree") || a.name.localeCompare(b.name),
    );
  }

  blob(oid: string): Uint8Array {
    return this.get(oid, "blob");
  }

  /** Entries at `path`, following folders from the commit's root tree. */
  list(commit: string, path: string[]): Entry[] {
    let oid = this.commit(commit).tree;
    for (const part of path) {
      const next = this.tree(oid).find((entry) => entry.name === part && entry.kind === "tree");
      if (!next) throw new Error(`folder ${part} not found`);
      oid = next.oid;
    }
    return this.tree(oid);
  }
}

/** File text, or null when the bytes are not valid UTF-8 text. */
export function asText(bytes: Uint8Array): string | null {
  if (bytes.subarray(0, 8000).includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

async function fetchCid(gateways: string[], cid: string, accept: (bytes: Uint8Array) => Promise<boolean>) {
  if (!/^[a-zA-Z0-9]{46,80}$/.test(cid)) throw new Error("invalid IPFS address");
  let last = "no IPFS gateway configured";
  for (const gateway of gateways) {
    try {
      const response = await fetch(`${gateway.replace(/\/$/, "")}/ipfs/${cid}`, {
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (Number(response.headers.get("content-length") ?? 0) > MAX_BUNDLE) throw new Error("bundle is too large");
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length > MAX_BUNDLE) throw new Error("bundle is too large");
      if (await accept(bytes)) return bytes;
      last = "gateway returned the wrong content";
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
  }
  throw new Error(last);
}

/** Loads and checks the contents recorded for a branch. */
export async function loadContent(gateways: string[], digest: Uint8Array) {
  const manifestBytes = await fetchCid(
    gateways,
    cidFromDigest(digest),
    async (bytes) => (await sha256Hex(bytes)) === toHex(digest),
  );
  const manifest = JSON.parse(decoder.decode(manifestBytes)) as Manifest;
  if (manifest.version !== 1) throw new Error("unsupported manifest version");
  const head = manifest.head.replace(/^sha256:/, "");
  let store: ObjectStore | null = null;
  await fetchCid(gateways, manifest.bundle, async (bytes) => {
    store = await ObjectStore.fromCar(bytes);
    store.commit(head);
    return true;
  });
  return { head, store: store as unknown as ObjectStore };
}
