"use client";

import { useState } from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

import { asText, type Entry, type ObjectStore } from "@/lib/content";

const ICONS: Record<Entry["kind"], string> = { tree: "📁", blob: "📄", link: "↪", submodule: "⧉" };
const MAX_TEXT = 512 * 1024;

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** README text. Raw HTML is not rendered and remote images are not loaded. */
function Readme({ text }: { text: string }) {
  return (
    <div className="markdown">
      <Markdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ children, href }) =>
            href && /^https?:/.test(href) ? (
              <a href={href} target="_blank" rel="noreferrer nofollow">{children}</a>
            ) : (
              <span>{children}</span>
            ),
          img: ({ alt }) => <span className="muted">[image: {alt || "no description"}]</span>,
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}

function FileView({ store, entry }: { store: ObjectStore; entry: Entry }) {
  const bytes = store.blob(entry.oid);
  const text = bytes.length <= MAX_TEXT ? asText(bytes) : null;
  if (text === null) {
    return <div className="empty">{bytes.length > MAX_TEXT ? "This file is too large to show." : "Binary file."}</div>;
  }
  if (/\.(md|markdown)$/i.test(entry.name)) return <Readme text={text} />;
  const lines = text.replace(/\n$/, "").split("\n");
  return (
    <div className="code">
      <pre aria-hidden className="lines">{lines.map((_, i) => i + 1).join("\n")}</pre>
      <pre>{lines.join("\n")}</pre>
    </div>
  );
}

export function CodeBrowser({ store, head, repoName }: { store: ObjectStore; head: string; repoName: string }) {
  const [path, setPath] = useState<string[]>([]);
  const [file, setFile] = useState<Entry | null>(null);

  let entries: Entry[] = [];
  let readme: string | null = null;
  let problem: string | null = null;
  try {
    entries = store.list(head, path);
    const entry = entries.find((e) => e.kind === "blob" && /^readme(\.(md|markdown|txt))?$/i.test(e.name));
    if (entry && !file) readme = asText(store.blob(entry.oid));
    if (file) store.blob(file.oid);
  } catch (error) {
    problem = error instanceof Error ? error.message : String(error);
  }

  const open = (next: string[]) => {
    setPath(next);
    setFile(null);
  };

  return (
    <>
      <nav className="crumbs" aria-label="Folder">
        <button type="button" onClick={() => open([])}>{repoName}</button>
        {path.map((part, i) => (
          <span key={path.slice(0, i + 1).join("/")}>
            {" / "}
            <button type="button" onClick={() => open(path.slice(0, i + 1))}>{part}</button>
          </span>
        ))}
        {file && <span> / {file.name}</span>}
      </nav>

      <div className="box">
        {problem ? (
          <div className="empty">Couldn’t read this content: {problem}</div>
        ) : file ? (
          <>
            <div className="box-header file-header">
              {file.name} <span className="muted">{formatSize(store.blob(file.oid).length)}</span>
            </div>
            <FileView store={store} entry={file} />
          </>
        ) : (
          entries.map((entry) => {
            const usable = entry.kind === "tree" || entry.kind === "blob";
            return (
              <button
                type="button"
                className="entry"
                key={entry.name}
                disabled={!usable}
                onClick={() => (entry.kind === "tree" ? open([...path, entry.name]) : setFile(entry))}
              >
                <span aria-hidden>{ICONS[entry.kind]}</span> {entry.name}
              </button>
            );
          })
        )}
      </div>

      {!problem && !file && readme !== null && (
        <div className="box" style={{ marginTop: 14 }}>
          <div className="box-header">README</div>
          <Readme text={readme} />
        </div>
      )}
    </>
  );
}
