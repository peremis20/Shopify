"use client";

import { useEffect, useState } from "react";
import type { AiVisibility } from "@/lib/analytics/autopilot/ai-visibility";
import { BarList } from "./SimpleCharts";
import { api } from "./seo-ui";

interface Loaded {
  visibility: (Pick<AiVisibility, "at" | "keywords" | "blocked" | "visits" | "history"> & { answers: { keyword: string; assistant: string; named: boolean; cited: boolean }[]; sources: { domain: string; answers: number }[] }) | null;
  canAsk: boolean;
  /** The autopilot is on; nothing is asked while it is off. */
  on: boolean;
  /** What is missing before AI can be asked. */
  waiting: string | null;
  chatgpt: boolean;
}
const H2 = "text-[26px] font-bold leading-tight tracking-tight sm:text-[28px]";
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "long", day: "numeric" });

/** Do AI assistants recommend this business: the score, each question asked, and the websites they get answers from. */
export function AiRecommends({ refresh, admin, onKeys }: { refresh?: string; admin: boolean; onKeys: () => void }) {
  const [d, setD] = useState<Loaded | null | "failed">(null);
  useEffect(() => {
    api<Loaded>("/api/ai-visibility").then(setD).catch(() => setD("failed"));
  }, [refresh]);
  if (d === null) return null;
  const v = d === "failed" ? null : d.visibility;
  const named = v?.answers.filter((a) => a.named).length ?? 0;
  const total = v?.answers.length ?? 0;
  const prev = v && v.history.length > 1 ? v.history[v.history.length - 2] : null;
  const last = v?.history[v.history.length - 1];
  // Only weeks that asked the same assistants the same questions can be compared.
  const same = prev && last && prev.answered.join("|") === last.answered.join("|");
  return (
    <div className="bg-white px-5 py-9 sm:px-10 sm:py-12 lg:px-16">
      <section className="mx-auto w-full max-w-[1072px] space-y-6">
        <h2 className={H2}>Does AI recommend you?</h2>
        {d === "failed" ? <p role="alert">This part didn&apos;t load. Refresh the page to try again.</p> : !v ? (
          <p className="text-[#5B5F58]">{!d.on ? "Turn on the autopilot and AI is asked once a week." : d.waiting ? d.waiting : d.canAsk ? "Not checked yet. AI is asked your buyers' questions once a week." : "This needs an AI key first."}</p>
        ) : (
          <>
            <div>
              <p className="text-[44px] font-extrabold leading-none sm:text-[56px]">{named} of {total}</p>
              <p className="mt-2 text-[17px] text-[#5B5F58]">AI answers named you on {day(v.at)}{same ? `. It was ${prev!.named} the time before.` : "."}</p>
            </div>
            <div className="grid grid-cols-1 gap-x-[72px] gap-y-9 md:grid-cols-2">
              <ul className="divide-y divide-[#EEEAE2]">
                {v.keywords.filter((k) => v.answers.some((a) => a.keyword === k)).map((k) => (
                  <li key={k} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
                    <span className="min-w-0 break-words">{k}</span>
                    <span className="flex gap-2">
                      {v.answers.filter((a) => a.keyword === k).map((a) => (
                        <span key={a.assistant} className={`rounded-full px-3 py-1 text-[15px] font-semibold ${a.named ? "bg-[#ECB52B] text-[#0B1F12]" : "border border-[#CFC9BD] text-[#5B5F58]"}`}>
                          <span aria-hidden>{a.named ? "✓ " : ""}</span>{a.assistant}<span className="sr-only">{a.named ? " named you" : " didn't name you"}</span>
                        </span>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
              {v.sources.length > 0 && (
                <div className="space-y-4 rounded-2xl bg-[#F7F4EE] p-6">
                  <h3 className="text-[19px] font-semibold">Where AI gets its answers</h3>
                  <BarList items={v.sources.map((s) => ({ name: s.domain, value: s.answers }))} />
                </div>
              )}
            </div>
            {v.visits && <p className="text-[#5B5F58]">AI sent you <strong className="text-[#0B1F12]">{v.visits.now}</strong> {v.visits.now === 1 ? "visit" : "visits"} in four weeks, was {v.visits.before}.</p>}
            {v.blocked && v.blocked.length > 0 && <p role="alert">Your robots.txt file keeps out {v.blocked.join(", ")}. Let {v.blocked.length === 1 ? "it" : "them"} in so AI can read your site.</p>}
          </>
        )}
        {d !== "failed" && admin && !d.chatgpt && (
          <button onClick={onKeys} className="min-h-12 rounded-xl bg-[#ECB52B] px-6 font-semibold text-[#0B1F12]">Add ChatGPT</button>
        )}
      </section>
    </div>
  );
}
