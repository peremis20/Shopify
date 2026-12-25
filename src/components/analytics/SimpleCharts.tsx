"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { niceTop, type Move, type Tag } from "@/lib/analytics/simple-screen";
import { formatCompact, formatNumber, formatShortDate } from "./format";

/** The dashboard's own charts: few, thin and labelled in plain words. */

const UP = "#0F6B2F";
const DOWN = "#D97706";
/** Everything from Google Analytics is blue, everything from Google search green, so the two never mix. */
export const SITE = "#2F6BDE";

/** One number a day as a line over a light wash, with the day's number on touch or hover. */
export function DayChart({ dates, values, label, color = UP, height = 170 }: { dates: string[]; values: number[]; label: string; color?: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(600);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const n = values.length;
  if (n < 2) return null;
  const ink = "#5B5F58";
  const grid = "#E6E1D8";
  const pad = { top: 10, right: 8, bottom: 26, left: 44 };
  const w = Math.max(10, width - pad.left - pad.right);
  const h = height - pad.top - pad.bottom;
  const top = niceTop(Math.max(...values));
  const x = (i: number) => pad.left + (i / (n - 1)) * w;
  const y = (v: number) => pad.top + h - (v / top) * h;
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const left = e.currentTarget.getBoundingClientRect().left;
    setAt(Math.min(n - 1, Math.max(0, Math.round(((e.clientX - left - pad.left) / w) * (n - 1)))));
  };
  return (
    <div
      ref={ref}
      className="relative w-full rounded-md focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#2F6BDE]"
      style={{ height }}
      tabIndex={0}
      role="group"
      aria-label={`${label}, day by day. Use the left and right arrow keys.`}
      onFocus={() => setAt((v) => v ?? n - 1)}
      onBlur={() => setAt(null)}
      onKeyDown={(e) => {
        const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
        if (!step) return;
        e.preventDefault();
        setAt((v) => Math.min(n - 1, Math.max(0, (v ?? n - 1) + step)));
      }}
    >
      <svg width={width} height={height} className="block" style={{ touchAction: "pan-y" }} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setAt(null)} aria-hidden>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad.left} x2={pad.left + w} y1={y(top * f)} y2={y(top * f)} stroke={grid} />
            <text x={pad.left - 10} y={y(top * f)} dy="0.32em" textAnchor="end" fontSize="13" fill={ink}>{top >= 10_000 ? formatCompact(top * f) : formatNumber(top * f)}</text>
          </g>
        ))}
        {[0, Math.floor((n - 1) / 2), n - 1].map((i, k) => (
          <text key={i} x={x(i)} y={height - 4} textAnchor={k === 0 ? "start" : k === 2 ? "end" : "middle"} fontSize="13" fill={ink}>{formatShortDate(dates[i])}</text>
        ))}
        <path d={`${path}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={color} fillOpacity={0.1} />
        <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {at !== null && <line x1={x(at)} x2={x(at)} y1={pad.top} y2={pad.top + h} stroke={ink} />}
        <circle cx={x(at ?? n - 1)} cy={y(values[at ?? n - 1])} r={5} fill={color} stroke="#fff" strokeWidth={2} />
      </svg>
      {at !== null && (
        <p role="status" className="pointer-events-none absolute top-0 whitespace-nowrap rounded-lg bg-white px-3 py-1.5 text-[15px] text-[#5B5F58] shadow-lg" style={{ left: Math.min(Math.max(x(at) - 60, 0), Math.max(0, width - 130)) }}>
          <strong className="text-[#0B1F12]">{formatNumber(values[at])}</strong> {formatShortDate(dates[at])}
        </p>
      )}
    </div>
  );
}

/** Bars from one line, longest first, with the number at the end. */
export function BarList({ items, color = SITE }: { items: { name: string; value: number; note?: string }[]; color?: string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.name}>
          <span className="flex items-baseline justify-between gap-4"><span className="min-w-0 break-words">{i.name}</span>{i.note && <span className="shrink-0 text-[15px] text-[#5B5F58]">{i.note}</span>}</span>
          <span className="flex items-center gap-2.5">
            <span aria-hidden className="h-4 rounded-r" style={{ width: `calc((100% - 64px) * ${i.value / max})`, minWidth: 2, background: color }} />
            <strong className="font-semibold tabular-nums">{formatNumber(i.value)}</strong>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Places run from 1 (left) to 30 and beyond (right); page one is the tinted part. */
const END = 30;
const spot = (p: number) => ((Math.min(END, Math.max(1, p)) - 1) / (END - 1)) * 100;

function Track({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden className="relative my-1 block h-5">
      <span className="absolute inset-y-0 left-0 rounded bg-[#FCEBC0]" style={{ width: `${spot(10.5)}%` }} />
      <span className="absolute inset-x-0 top-1/2 h-px bg-[#D9D4C9]" />
      <span className="absolute inset-x-2 inset-y-0 block">{children}</span>
    </span>
  );
}
const Dot = ({ at, color, hollow }: { at: number; color: string; hollow?: boolean }) => (
  <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white" style={{ left: `${spot(at)}%`, background: hollow ? "#fff" : color, border: hollow ? `2px solid ${color}` : undefined }} />
);

export function TrackKey() {
  return (
    <p className="flex justify-between text-[15px] text-[#5B5F58]">
      <span className="flex items-center gap-1.5"><span aria-hidden className="h-3.5 w-5 rounded bg-[#F6D888]" />1 to 10 is page one</span>
      <span>{END}+</span>
    </p>
  );
}

export function Places({ items }: { items: { query: string; place: number }[] }) {
  return (
    <ul className="space-y-3">
      {items.map((q) => (
        <li key={q.query}>
          <span className="flex items-baseline justify-between gap-4"><span className="min-w-0 break-words">{q.query}</span><strong className="shrink-0 font-semibold">{Math.max(1, Math.round(q.place))}</strong></span>
          <Track><Dot at={q.place} color={UP} /></Track>
        </li>
      ))}
    </ul>
  );
}

/** From where to where: the open dot is before, the full dot is after. */
export function Moves({ items }: { items: Move[] }) {
  return (
    <ul className="space-y-3">
      {items.map((m) => {
        const color = m.up ? UP : DOWN;
        const a = spot(m.from);
        const b = spot(m.to ?? END);
        return (
          <li key={m.query}>
            <span className="flex items-baseline justify-between gap-4">
              <span className="min-w-0 break-words">{m.query}</span>
              <strong className="shrink-0 font-semibold"><span aria-hidden style={{ color }}>{m.up ? "▲" : "▼"}</span> <span className="sr-only">{m.up ? "Up from" : "Down from"} {m.from} to </span><span aria-hidden>{m.from} to </span>{m.to ?? "off page one"}</strong>
            </span>
            <Track>
              <span className="absolute top-1/2 h-1 -translate-y-1/2 rounded" style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(a - b)}%`, background: color }} />
              <Dot at={m.from} color={color} hollow />
              {m.to !== null && <Dot at={m.to} color={color} />}
            </Track>
          </li>
        );
      })}
    </ul>
  );
}

export function Tags({ items }: { items: Tag[] }) {
  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      {items.map((t) => (
        <span key={t.label} className={`rounded-full px-3 py-1 text-[15px] ${t.yours ? "bg-[#FBE3BF]" : "bg-[#E6EEFC]"}`}>{t.label}</span>
      ))}
    </span>
  );
}
