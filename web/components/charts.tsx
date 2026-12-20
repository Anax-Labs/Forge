"use client";

import { type ReactNode, useState } from "react";

/** Smooth area chart with hover tooltip. */
export function AreaChart({ values, labels }: { values: number[]; labels: string[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 640, H = 220, P = 12;
  const max = Math.max(1, ...values);
  const x = (i: number) => P + (i * (W - 2 * P)) / Math.max(1, values.length - 1);
  const y = (v: number) => H - 24 - (v / max) * (H - 60);
  const pts = values.map((v, i) => [x(i), y(v)] as const);
  let d = pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    const cx = (x0 + x1) / 2;
    d += ` C${cx},${y0} ${cx},${y1} ${x1},${y1}`;
  }
  const area = pts.length ? `${d} L${x(values.length - 1)},${H - 24} L${x(0)},${H - 24} Z` : "";
  const h = hover ?? -1;
  return (
    <div style={{ position: "relative" }}>
      <svg className="chart" role="img" aria-label={`Commits per day, ${labels[0]} to ${labels[labels.length - 1]}. Total ${values.reduce((a, b) => a + b, 0)}.`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setHover(Math.round(((e.clientX - r.left) / r.width) * (values.length - 1)));
        }}>
        <defs>
          <linearGradient id="area-g" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#9945ff" stopOpacity="0.55" />
            <stop offset="1" stopColor="#9945ff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={P} x2={W - P} y1={24 + f * (H - 60)} y2={24 + f * (H - 60)} stroke="#ffffff0f" />
        ))}
        {area && <path d={area} fill="url(#area-g)" />}
        {d && <path d={d} fill="none" stroke="#b985ff" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />}
        {h >= 0 && pts[h] && (
          <>
            <line x1={pts[h][0]} x2={pts[h][0]} y1={10} y2={H - 24} stroke="#ffffff30" strokeDasharray="3 3" />
            <circle cx={pts[h][0]} cy={pts[h][1]} r="5" fill="#fff" stroke="#9945ff" strokeWidth="3" />
          </>
        )}
      </svg>
      {h >= 0 && pts[h] && (
        <span className="tip" style={{ left: `${(pts[h][0] / W) * 100}%`, top: `${(pts[h][1] / H) * 100}%` }}>
          {values[h]} commits · {labels[h]}
        </span>
      )}
      <div className="muted" style={{ display: "flex", justifyContent: "space-between", fontSize: 11, padding: "0 6px" }}>
        <span>{labels[0]}</span><span>{labels[labels.length - 1]}</span>
      </div>
    </div>
  );
}

/** GitHub-style contribution heatmap: weeks as columns, 7 rows. */
export function Heatmap({ counts }: { counts: number[] }) {
  const max = Math.max(1, ...counts);
  const level = (c: number) => (c === 0 ? 0 : Math.min(4, Math.ceil((c / max) * 4)));
  return (
    <>
      <div className="heat">
        {counts.map((c, i) => <i key={i} data-l={level(c)} title={`${c} commits`} />)}
      </div>
      <div className="legend">
        Less {[0, 1, 2, 3, 4].map((l) => <i key={l} className="heat-l" style={{ background: ["#ffffff0d", "#9945ff40", "#9945ff80", "#9945ffc0", "#b985ff"][l] }} />)} More
      </div>
    </>
  );
}

/** Horizontal bars for comparing counts. One hue: length carries the value. */
export function BarList({ rows }: { rows: { key: string; label: ReactNode; value: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="barlist">
      {rows.map((r) => (
        <li key={r.key}>
          <div className="barlist-top"><span>{r.label}</span><b>{r.value}</b></div>
          <div className="barlist-track"><i style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
