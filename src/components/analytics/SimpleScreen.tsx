"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { PageHealth } from "@/lib/analytics/autopilot/health";
import type { Problem } from "@/lib/analytics/autopilot/inspector";
import type { LeadView } from "@/lib/analytics/autopilot/leads";
import type { AutopilotSettingsView } from "@/lib/analytics/autopilot/settings";
import type { RankWatchRow } from "@/lib/analytics/autopilot/tracking";
import type { AutopilotChange } from "@/lib/analytics/autopilot/types";
import { direction, headline, lateDays, moves, needs, nextKeywords, needsTitle, rankNote, searchMetrics, visitMetrics, weekChanges, type Metric, type Need } from "@/lib/analytics/simple-screen";
import type { Opportunity } from "@/lib/analytics/seo-types";
import type { OverviewResponse } from "@/lib/analytics/types";
import { AiRecommends } from "./AiRecommends";
import { TopCompetitors } from "./TopCompetitors";
import { isEmbedded } from "./embedded-client";
import { formatRange } from "./format";
import { Leads } from "./Leads";
import { MenuIcon } from "./Icons";
import { goToGoogle } from "./Onboarding";
import { api } from "./seo-ui";
import type { SimplePage } from "./Sidebar";
import { BarList, DayChart, Moves, Places, SITE, Tags, TrackKey } from "./SimpleCharts";
import { useIsMember } from "./team-role";

const WRAP = "mx-auto w-full max-w-[1072px]";
const PAD = "px-5 sm:px-10 lg:px-16";
const H2 = "text-[26px] font-bold leading-tight tracking-tight sm:text-[28px]";
const SHOWN = 5;

const updatedAt = (iso: string) => {
  const d = new Date(iso);
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString() ? `today at ${time}` : `${d.toLocaleDateString("en-US", { month: "short", day: "numeric" })} at ${time}`;
};

type Loaded<T> = T | null | "failed";
const got = <T,>(v: Loaded<T>): T | null => (v === "failed" ? null : v);

/**
 * The dashboard: one page about ranking on Google. Am I going up, the few numbers that matter from Search Console and
 * Analytics, what needs me, where I rank and what changed. The ranking tools are in the side menu.
 */
export function SimpleScreen({ data, loading, failed, onGo, onMenu, onSettings, onRetry, children }: {
  data: OverviewResponse | null;
  loading: boolean;
  failed: string | null;
  onGo: (p: SimplePage) => void;
  onMenu: () => void;
  /** Opens the panel where the Google properties are chosen. */
  onSettings: () => void;
  onRetry: () => void;
  /** Invites, setup steps and notices, shown under the headline only when there are any. */
  children?: ReactNode;
}) {
  const [pilot, setPilot] = useState<Loaded<{ changes: AutopilotChange[]; settings: AutopilotSettingsView | null }>>(null);
  const [watch, setWatch] = useState<Loaded<{ ranks: RankWatchRow[]; health: PageHealth[] }>>(null);
  const [problems, setProblems] = useState<Loaded<Problem[]>>(null);
  const [leads, setLeads] = useState<Loaded<LeadView[]>>(null);
  const [chances, setChances] = useState<Loaded<Opportunity[]>>(null);
  const [allNeeds, setAllNeeds] = useState(false);
  const [allChanges, setAllChanges] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const member = useIsMember();

  useEffect(() => {
    api<{ changes: AutopilotChange[]; recent?: AutopilotChange[]; settings: AutopilotSettingsView }>("/api/autopilot")
      .then((d) => setPilot({ changes: d.recent ?? d.changes ?? [], settings: d.settings ?? null }))
      .catch(() => setPilot("failed"));
    api<{ ranks: RankWatchRow[]; health: PageHealth[] }>("/api/autopilot/watch")
      .then((d) => setWatch({ ranks: d.ranks ?? [], health: d.health ?? [] }))
      .catch(() => setWatch("failed"));
    api<{ problems: Problem[] }>("/api/inspector").then((d) => setProblems(d.problems ?? [])).catch(() => setProblems("failed"));
    api<{ leads: LeadView[] }>("/api/leads").then((d) => setLeads(d.leads ?? [])).catch(() => setLeads("failed"));
    api<{ opportunities: Opportunity[]; source?: string; failed?: boolean }>("/api/seo/opportunities?range=28d")
      .then((d) => setChances(d.failed ? "failed" : d.source === "search-console" ? d.opportunities : []))
      .catch(() => setChances("failed"));
    // Again after a setup step or a refresh brought new numbers, so a card for something just done goes away. Requests
    // made moments ago are shared, not repeated.
  }, [data?.generatedAt]);

  // Four weeks only, and only live numbers: another range or sample numbers would make the headline untrue.
  const fourWeeks = data?.rangeKey === "28d" ? data : null;
  const gsc = fourWeeks?.gsc?.status === "live" ? fourWeeks.gsc : null;
  const total = gsc?.data?.totals.clicks ?? null;
  const settings = got(pilot)?.settings ?? null;
  const changes = got(pilot)?.changes ?? [];
  const ranks = got(watch)?.ranks ?? [];

  // The server says which property still has to be chosen; anything else is Google not answering.
  const why = (r: { status: string; error?: string } | undefined, name: string) =>
    r?.status !== "error" ? `Connect ${name} to see these numbers.` : /^Choose a /.test(r.error ?? "") ? r.error! : `${name} didn't answer. Try again in a while, or reconnect it in Settings.`;
  const cards = needs({ problems: got(problems) ?? [], settings, changes, health: got(watch)?.health ?? [], admin: data?.account?.admin ?? false, google: fourWeeks && !gsc ? { text: why(fourWeeks.gsc, "Google Search Console"), setup: fourWeeks.gsc?.status !== "error" || /^Choose a /.test(fourWeeks.gsc.error ?? "") } : null });
  const waitingForCards = pilot === null || watch === null || problems === null;
  const cardsFailed = (Boolean(failed) && !data) || pilot === "failed" || watch === "failed" || problems === "failed";
  const week = weekChanges(changes);
  const moved = moves(changes).slice(0, SHOWN);
  const next = nextKeywords(got(chances) ?? []).slice(0, SHOWN);
  const note = rankNote(ranks, got(problems) ?? []);
  const requests = got(leads) ?? [];
  const comparable = gsc?.data?.comparable !== false && (gsc?.data?.totals.impressions.previous ?? 0) > 0;
  const late = gsc?.data ? lateDays(gsc.data.daily) : 0;
  const head = total ? headline(total, comparable, late) : null;
  const domain = settings?.website?.domain ?? settings?.shopDomain ?? null;
  // The report goes out by itself only while the autopilot and its emails are on.
  const emailed = Boolean(!member && settings?.enabled && settings.emailAlerts && settings.alertEmail && settings.emailReady);
  const ga = fourWeeks?.ga?.status === "live" ? fourWeeks.ga : null;
  const top = [...(gsc?.data?.topQueries ?? [])].sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).slice(0, SHOWN);
  const access = (got(problems) ?? []).some((p) => p.id === "leads:access");

  function allowShopify() {
    if (settings?.shopDomain && !isEmbedded()) window.location.href = `/api/shopify/install?shop=${encodeURIComponent(settings.shopDomain)}`;
    else onGo("content");
  }

  function act(card: Need) {
    if (card.action === "google") {
      setGoogleError(null);
      void goToGoogle("recrawl").catch((e) => setGoogleError(e instanceof Error && e.message ? e.message : "Google's permission screen didn't open. Please try again."));
    } else if (card.action === "search-console") window.open("https://search.google.com/search-console", "_blank", "noopener");
    else if (card.action === "settings") onSettings();
    else if (card.action === "keys") onGo("keys");
    else if (card.action === "keywords") onGo("keywords");
    else onGo("content");
  }

  return (
    <div className="min-h-screen bg-white text-[17px] leading-normal text-[#0B1F12]" style={{ fontFamily: 'Outfit, "Inter", system-ui, sans-serif' }}>
      <div className={`bg-[#FBF1E1] pb-10 pt-6 sm:pb-14 ${PAD}`}>
        <div className={`${WRAP} space-y-9 sm:space-y-12`}>
          <header className="flex flex-wrap items-center justify-between gap-3">
            <span className="flex items-center gap-3 text-xl font-bold">
              <button onClick={onMenu} aria-label="Open menu" className="flex h-11 w-11 items-center justify-center rounded-xl bg-white lg:hidden"><MenuIcon className="h-6 w-6" /></button>
              Dashboard
            </span>
            {domain && <span className="min-w-0 break-words text-base text-[#5B5F58]">{domain}</span>}
          </header>
          <div className="flex flex-wrap items-end gap-x-[72px] gap-y-9">
            <div className="min-w-0 flex-[1_1_300px] space-y-4" aria-live="polite">
              {head ? (
                <>
                  <h1 className="text-balance text-[38px] font-bold leading-[1.05] tracking-tight sm:text-[56px]">{head.title}</h1>
                  <p className="max-w-[30em] text-[19px] text-[#33402F]">{head.text}</p>
                  {gsc && <p className="text-[15px] text-[#5B5F58]">{formatRange(gsc.range)}. Google reports about 3 days late.{data?.generatedAt ? ` Updated ${updatedAt(data.generatedAt)}.` : ""}</p>}
                  {failed && <p role="alert" className="text-[15px]">These are your last saved numbers. The new ones didn&apos;t load. <button onClick={onRetry} className="min-h-11 font-semibold text-[#0F6B2F] underline">Try again</button></p>}
                </>
              ) : failed ? (
                <>
                  <h1 className="text-[38px] font-bold leading-[1.05] tracking-tight sm:text-[56px]">Your numbers didn&apos;t load</h1>
                  <p className="text-[19px] text-[#33402F]">{failed}</p>
                  <button onClick={onRetry} className="min-h-12 rounded-xl bg-[#06341A] px-6 font-semibold text-white">Try again</button>
                </>
              ) : loading || !fourWeeks ? (
                <h1 className="text-[38px] font-bold leading-[1.05] tracking-tight sm:text-[56px]">Getting your numbers</h1>
              ) : (
                <>
                  <h1 className="text-[38px] font-bold leading-[1.05] tracking-tight sm:text-[56px]">No Google numbers yet</h1>
                  <p className="text-[19px] text-[#33402F]">{why(fourWeeks.gsc, "Google Search Console")}</p>
                  {member ? <p className="text-[15px]">Only the main sign in can do this.</p> : <button onClick={onSettings} className="min-h-12 rounded-xl bg-[#06341A] px-6 font-semibold text-white">Open Settings</button>}
                </>
              )}
            </div>
            {total && comparable && !late && direction(total) !== "none" && <Bars before={total.previous} now={total.value} />}
          </div>
          {gsc?.data && total && total.value > 0 && (
            <div className="space-y-3">
              <h2 className="text-[17px] font-semibold text-[#33402F]">Clicks from Google each day</h2>
              <DayChart label="Clicks from Google" dates={gsc.data.daily.map((d) => d.date)} values={gsc.data.daily.map((d) => d.clicks)} />
            </div>
          )}
        </div>
      </div>

      <div className={`bg-[#F7F3EC] font-dash text-base ${PAD} [&:has(>div:empty)]:hidden`}>
        <div className={`${WRAP} [&:not(:empty)]:py-6`}>{children}</div>
      </div>

      <TopCompetitors refresh={data?.generatedAt} />

      <AiRecommends refresh={data?.generatedAt} admin={(data?.account?.admin ?? false) && !member} onKeys={() => onGo("keys")} />

      {fourWeeks && (gsc || ga) && (
        <div className={`py-9 sm:py-12 ${PAD}`}>
          <div className={`${WRAP} grid grid-cols-1 gap-x-[72px] gap-y-11 md:grid-cols-2`}>
            <Source title="Google search" from={gsc ? `Google Search Console, ${formatRange(gsc.range)}` : "Google Search Console"} why={why(fourWeeks.gsc, "Google Search Console")} items={gsc?.data ? searchMetrics(late ? { ...gsc.data, comparable: false } : gsc.data) : null}
              chart={gsc?.data && gsc.data.totals.impressions.value > 0 && <DayChart label="Times you showed up on Google" dates={gsc.data.daily.map((d) => d.date)} values={gsc.data.daily.map((d) => d.impressions)} />} />
            <Source title="Your website" from={ga ? `Google Analytics, ${formatRange(ga.range)}` : "Google Analytics"} why={why(fourWeeks.ga, "Google Analytics")} items={ga?.data ? visitMetrics(ga.data) : null}
              chart={ga?.data && ga.data.totals.users.value > 0 && <DayChart color={SITE} label="People on your site" dates={ga.data.daily.map((d) => d.date)} values={ga.data.daily.map((d) => d.users)} />} />
          </div>
        </div>
      )}

      {!waitingForCards && (cards.length > 0 || cardsFailed) && (
        <div className={`bg-[#E6EEFC] py-9 sm:py-12 ${PAD}`}>
          <section className={`${WRAP} space-y-5`}>
            <h2 className={H2}>{cards.length === 0 ? "We couldn't check everything" : needsTitle(cards.length)}</h2>
            {cardsFailed && <p role="alert">Part of the check didn&apos;t load. Refresh the page to try again.</p>}
            {cards.length > 0 && (
              <>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  {(allNeeds ? cards : cards.slice(0, 2)).map((c) => (
                    <div key={c.id} className="flex min-w-0 flex-col gap-2 rounded-2xl bg-white p-6">
                      <h3 className="text-[21px] font-semibold leading-tight">{c.title}</h3>
                      <p className="mb-3 break-words">{c.text}</p>
                      {c.button && (member && c.ownerOnly ? (
                        <p className="mt-auto text-[15px] text-[#5B5F58]">Only the main sign in can do this.</p>
                      ) : (
                        <button onClick={() => act(c)} className="mt-auto min-h-12 self-start rounded-xl bg-[#06341A] px-6 font-semibold text-white hover:bg-[#0F6B2F]">{c.button}</button>
                      ))}
                      {c.action === "google" && googleError && <p role="alert" className="text-[15px] text-[#9A3412]">{googleError}</p>}
                    </div>
                  ))}
                </div>
                {cards.length > 2 && <More open={allNeeds} onClick={() => setAllNeeds((v) => !v)} label={`Show ${cards.length - 2} more`} />}
              </>
            )}
          </section>
        </div>
      )}

      <div className={`py-9 sm:py-14 ${PAD}`}>
        <div className={`${WRAP} grid grid-cols-1 gap-x-[72px] gap-y-12 md:grid-cols-2`}>
          <section className="min-w-0 space-y-4 md:col-span-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className={H2}>Best keywords to win next</h2>
              <p className="text-[15px] text-[#5B5F58]">US searches a month</p>
            </div>
            {next.length > 0 ? <BarList color="#ECB52B" items={next.map((k) => ({ name: k.query, value: k.searches, note: `You're at ${Math.round(k.place)}` }))} />
              : chances === null ? <p className="text-[#5B5F58]">Loading</p>
              : chances === "failed" ? <p role="alert">This part didn&apos;t load. Refresh the page to try again.</p>
              : <p className="text-[#5B5F58]">{gsc ? (got(chances) ?? []).length ? "No search counts for your keywords yet." : "None yet. They show here once you rank from 4 to 20." : "These need Google Search Console."}</p>}
          </section>
          <section className="min-w-0 space-y-4">
            <h2 className={H2}>Your place on Google</h2>
            {top.length > 0 ? (
              <>
                <Places items={top.map((q) => ({ query: q.query, place: q.position }))} />
                <TrackKey />
              </>
            ) : <p className="text-[#5B5F58]">{gsc ? "No searches to show yet." : fourWeeks ? why(fourWeeks.gsc, "Google Search Console") : failed ? "This part didn't load." : "Loading"}</p>}
            {note && <p className="text-[15px] text-[#5B5F58]">{note}</p>}
          </section>
          <section className="min-w-0 space-y-4">
            <h2 className={H2}>Four weeks after our edits</h2>
            {pilot === null ? <p className="text-[#5B5F58]">Loading</p> : pilot === "failed" ? <p role="alert">This part didn&apos;t load. Refresh the page to try again.</p> : moved.length === 0 ? (
              <p className="text-[#5B5F58]">Nothing measured yet. It takes four weeks.</p>
            ) : (
              <>
                <Moves items={moved} />
                <TrackKey />
              </>
            )}
          </section>
          {ga?.data && ga.data.channels.length > 0 && (
            <section className="min-w-0 space-y-4">
              <h2 className={H2}>Where visits come from</h2>
              <BarList items={ga.data.channels.slice(0, SHOWN).map((c) => ({ name: c.name, value: c.sessions }))} />
            </section>
          )}
          <section className="min-w-0 space-y-4">
            <h2 className={H2}>What changed this week</h2>
            {pilot === null ? <p className="text-[#5B5F58]">Loading</p> : pilot === "failed" ? <p role="alert">This part didn&apos;t load. Refresh the page to try again.</p> : week.length === 0 ? (
              <p className="text-[#5B5F58]">{settings?.enabled ? "No changes." : "Nothing yet. The autopilot isn't on."}</p>
            ) : (
              <>
                <ul className="space-y-4">
                  {(allChanges ? week : week.slice(0, SHOWN)).map((w) => (
                    <li key={w.url} className="break-words"><strong className="font-semibold">{w.page}</strong><Tags items={w.tags} /></li>
                  ))}
                </ul>
                {week.length > SHOWN && <More open={allChanges} onClick={() => setAllChanges((v) => !v)} label={`Show ${week.length - SHOWN} more`} />}
              </>
            )}
          </section>
        </div>
        {leads === "failed" && <p role="alert" className={`${WRAP} mt-10`}>Your website requests didn&apos;t load. Refresh the page to try again.</p>}
        {requests.length > 0 && (
          <details className={`${WRAP} mt-10 rounded-2xl border border-[#E6E1D8] px-5 py-2`}>
            <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-[#0F6B2F]">
              {requests.length === 1 ? "One person wrote to you from your website" : `${requests.length >= 50 ? "The latest 50" : requests.length} requests came from your website`}
            </summary>
            <div className="pb-4 font-dash text-base">
              {access && (member ? <p>Shopify needs permission from the main sign in to save these people.</p> : (
                <p>Shopify needs your permission to save these people. <button onClick={allowShopify} className="min-h-11 font-semibold text-[#0F6B2F] underline">Give permission</button></p>
              ))}
              <Leads />
            </div>
          </details>
        )}
      </div>

      <footer className={`bg-[#F7F4EE] py-4 ${PAD}`}>
        <div className={`${WRAP} flex flex-wrap items-center justify-between gap-x-6`}>
          <span>
            {waitingForCards ? "" : cards.length === 0 && !cardsFailed ? (settings && !settings.platformReady ? "The autopilot is still being set up on our side." : <><span aria-hidden className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#0F6B2F] text-sm font-bold text-white">✓</span>Nothing needs you.</>) : ""}
            {emailed ? " A short report comes by email every week." : ""}
          </span>
        </div>
      </footer>
    </div>
  );
}


/** One Google source: its daily chart, then its numbers as tiles, each with what it was in the four weeks before. */
function Source({ title, from, items, why, chart }: { title: string; from: string; items: Metric[] | null; why: string; chart: ReactNode }) {
  const [main, ...rest] = items ?? [];
  return (
    <section className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className={H2}>{title}</h2>
        <p className="text-[15px] text-[#5B5F58]">{from}</p>
      </div>
      {!main ? <p>{why}</p> : (
        <>
          <Tile m={main} big />
          {chart}
          <div className="grid grid-cols-2 gap-4">{rest.map((m) => <Tile key={m.label} m={m} />)}</div>
        </>
      )}
    </section>
  );
}

function Tile({ m, big }: { m: Metric; big?: boolean }) {
  return (
    <div className={big ? "" : "min-w-0 rounded-2xl bg-[#F7F4EE] p-4"}>
      <p className="text-[15px] text-[#5B5F58]">{m.label}</p>
      <p className={`font-bold leading-tight tracking-tight ${big ? "text-[40px]" : "text-[26px]"}`}>{m.value}</p>
      {m.was !== null && (
        <p className="text-[15px]">
          {m.tone !== "flat" && <span aria-hidden className={m.tone === "good" ? "text-[#0F6B2F]" : "text-[#D97706]"}>{m.tone === "good" ? "▲ " : "▼ "}</span>}
          {m.tone === "flat" ? "Same as before" : `${m.tone === "good" ? "Up" : "Down"} from ${m.was}`}
        </p>
      )}
    </div>
  );
}

function More({ open, onClick, label }: { open: boolean; onClick: () => void; label: string }) {
  return <button onClick={onClick} aria-expanded={open} className="min-h-12 font-semibold text-[#0F6B2F] underline">{open ? "Show less" : label}</button>;
}

/** Two bars on the same scale, starting at zero. */
function Bars({ before, now }: { before: number; now: number }) {
  const max = Math.max(before, now, 1);
  const tall = (v: number) => (v > 0 ? Math.max(4, Math.round((v / max) * 150)) : 2);
  return (
    <div role="img" aria-label={`Clicks from Google: ${before} in the four weeks before, ${now} in the latest four weeks`} className="flex min-w-0 flex-[1_1_260px] items-end gap-5">
      <div className="flex flex-1 flex-col gap-2">
        <span className="text-3xl font-bold leading-none">{before.toLocaleString("en-US")}</span>
        <span className="block rounded-t-md bg-[#E3D5BB]" style={{ height: tall(before) }} />
        <span className="text-[15px] text-[#5B5F58]">Four weeks before</span>
      </div>
      <div className="flex flex-1 flex-col gap-2">
        <span className="text-[44px] font-extrabold leading-none">{now.toLocaleString("en-US")}</span>
        <span className="block rounded-t-md bg-[#ECB52B]" style={{ height: tall(now) }} />
        <span className="text-[15px] text-[#5B5F58]">Latest four weeks</span>
      </div>
    </div>
  );
}
