"use client";

import { useEffect, useState } from "react";
import type { CompetitorView } from "@/lib/analytics/autopilot/competitors";
import { api } from "./seo-ui";

interface Loaded {
  view: CompetitorView | null;
  /** Pages the agents changed in four weeks for searches a competitor holds. */
  worked: number;
  on: boolean;
  /** Why there is nothing to show yet. */
  waiting: string | null;
}
const YOU = "#0F6B2F";
const THEM = "#D97706";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

/** Two thin bars on the same scale, this site and one competitor. */
function Versus({ label, you, them, max, digits = 0 }: { label: string; you: number; them: number; max: number; digits?: number }) {
  return (
    <div>
      <p className="text-[15px] text-[#5B5F58]">{label}</p>
      {([["You", you, YOU], ["Them", them, THEM]] as const).map(([who, n, color]) => (
        <p key={who} className="mt-1 flex items-center gap-2.5 text-[15px]">
          <span className="w-11 shrink-0">{who}</span>
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <span aria-hidden className="h-3 rounded-r" style={{ width: `calc((100% - 40px) * ${n / Math.max(max, 1)})`, minWidth: 2, background: color }} />
            <strong className="font-semibold tabular-nums">{n.toFixed(digits)}</strong>
          </span>
        </p>
      ))}
    </div>
  );
}

/** The three competitors above this site on its own searches: how it compares, and what the agents do about it. */
export function TopCompetitors({ refresh }: { refresh?: string }) {
  const [d, setD] = useState<Loaded | null | "failed">(null);
  useEffect(() => {
    api<Loaded>("/api/competitors").then(setD).catch(() => setD("failed"));
  }, [refresh]);
  if (d === null) return null;
  const v = d === "failed" ? null : d.view;
  const most = Math.max(1, ...(v?.competitors ?? []).flatMap((c) => [c.ahead, c.behind]));
  return (
    <div className="bg-[#EEF4FD] px-5 py-9 sm:px-10 sm:py-12 lg:px-16">
      <section className="mx-auto w-full max-w-[1072px] space-y-6">
        <h2 className="text-[26px] font-bold leading-tight tracking-tight sm:text-[28px]">Your top competitors</h2>
        {v && <p className="!mt-2 text-[17px] text-[#33402F]">{v.grown ? "Businesses close to your size, bigger ones included now that you have grown." : "Small and medium businesses to pass first. Bigger ones come in as you grow."}</p>}
        {d === "failed" ? <p role="alert">This part didn&apos;t load. Refresh the page to try again.</p> : !v ? (
          <p className="text-[#5B5F58]">{!d.on ? "Turn on the autopilot and your competitors are found once a week." : d.waiting ?? "Not checked yet. Your competitors are found once a week."}</p>
        ) : (
          <>
            <ul className="grid grid-cols-1 gap-5 md:grid-cols-3">
              {v.competitors.map((c) => (
                <li key={c.domain} className="space-y-5 rounded-2xl bg-white p-6">
                  <h3 className="break-words text-[19px] font-semibold">{c.domain}</h3>
                  <Versus label="Searches won on Google page one" you={c.behind} them={c.ahead} max={most} />
                  {v.strength !== null && c.strength !== null && <Versus label="Site strength, out of 10" you={v.strength} them={c.strength} max={10} digits={1} />}
                  {c.searches.length > 0 && (
                    <div>
                      <p className="text-[15px] text-[#5B5F58]">Where to pass them next</p>
                      <ul className="divide-y divide-[#EEEAE2]">
                        {c.searches.map((s) => (
                          <li key={s.keyword} className="py-2">
                            <p className="break-words">{s.keyword}</p>
                            <p className="text-[15px] text-[#5B5F58]">Them #{s.theirs}, you {s.yours ? `#${s.yours}` : "not on page one"}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <p>
              {d.on ? "The app works on your pages for these searches first and looks for websites that mention or link to them." : "Turn on the autopilot and the app works on these searches first."}
              {d.worked > 0 && <> <strong>{d.worked}</strong> {d.worked === 1 ? "page" : "pages"} improved for these searches in four weeks.</>}
            </p>
            <p className="text-[15px] text-[#5B5F58]">From Google results saved {day(v.from) === day(v.to) ? day(v.to) : `${day(v.from)} to ${day(v.to)}`}.</p>
          </>
        )}
      </section>
    </div>
  );
}
