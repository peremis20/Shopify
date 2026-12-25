"use client";

import { useEffect, useState } from "react";
import type { AutopilotSettingsView } from "@/lib/analytics/autopilot/settings";
import { api } from "./seo-ui";

type Has = NonNullable<AutopilotSettingsView["platform"]>;
interface Tool {
  name: string;
  use: string;
  /** Where the owner gets the key. */
  site: string;
  has: keyof Has;
  fields: { key: string; label: string; plain?: boolean }[];
}

const key = (k: string) => [{ key: k, label: "API key" }];
/** Only the tools the ranking work runs on. The full list, with limits and social apps, stays under Content, Platform keys. */
const TOOLS: Tool[] = [
  { name: "Groq", use: "Writes titles and text", site: "console.groq.com", has: "hasGroq", fields: key("groqKey") },
  { name: "Claude", use: "Checks what was written", site: "console.anthropic.com", has: "hasAnthropic", fields: key("anthropicKey") },
  { name: "ChatGPT", use: "Asks ChatGPT if it recommends you", site: "platform.openai.com", has: "hasOpenai", fields: key("openaiKey") },
  { name: "Serper", use: "Checks your place on Google", site: "serper.dev", has: "hasSerper", fields: key("serperKey") },
  { name: "Keywords Everywhere", use: "Shows how many people search", site: "keywordseverywhere.com", has: "hasKe", fields: key("keKey") },
  { name: "PageSpeed", use: "Measures how fast pages load", site: "console.cloud.google.com", has: "hasPagespeed", fields: key("pagespeedKey") },
  { name: "Open PageRank", use: "Shows how strong a website is", site: "openpagerank.keywordseverywhere.com", has: "hasOpr", fields: key("oprKey") },
  { name: "Hunter", use: "Finds email addresses for backlinks", site: "hunter.io", has: "hasHunter", fields: key("hunterApiKey") },
  { name: "Resend", use: "Sends your reports and alerts", site: "resend.com", has: "hasEmail", fields: [...key("resendKey"), { key: "alertsFrom", label: "Send from, like DashPatrol <alerts@example.com>", plain: true }] },
  { name: "Shopify app", use: "Lets pages be improved in Shopify", site: "dev.shopify.com", has: "hasShopifyApp", fields: [{ key: "shopifyClientId", label: "Client ID", plain: true }, { key: "shopifyClientSecret", label: "Client secret" }] },
];

/** The platform owner's keys for other software, one row each. A saved key is never shown again, here or anywhere. */
export function ApiKeys({ onConnectClaude }: { onConnectClaude: () => void }) {
  const [has, setHas] = useState<Has | null>(null);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tool: string; text: string; bad: boolean } | null>(null);

  useEffect(() => {
    api<{ settings: AutopilotSettingsView }>("/api/autopilot").then((d) => (d.settings?.platform ? setHas(d.settings.platform) : setError(true))).catch(() => setError(true));
  }, []);

  function toggle(name: string) {
    // What was typed for one tool is never carried over to another.
    setValues({});
    setNote(null);
    setOpen((o) => (o === name ? null : name));
  }

  async function save(e: React.FormEvent, t: Tool) {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const d = await api<{ settings: AutopilotSettingsView; claudeError?: string }>("/api/autopilot/platform", Object.fromEntries(t.fields.map((f) => [f.key, (values[f.key] ?? "").trim()])));
      if (d.settings.platform) setHas(d.settings.platform);
      setValues({});
      // Every key is tried again on a save, so the message can be about another one: it names the service.
      if (!d.claudeError) setOpen(null);
      setNote({ tool: t.name, bad: Boolean(d.claudeError), text: d.claudeError ? `Saved, but something didn't work: ${d.claudeError}` : "Saved." });
    } catch (err) {
      setNote({ tool: t.name, bad: true, text: err instanceof Error ? err.message : "That didn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  if (error) return <p role="alert" className="mt-6">Your keys didn&apos;t load. Refresh the page to try again.</p>;
  return (
    <div className="mt-6 max-w-3xl space-y-6">
      <ul className="divide-y divide-[#EEEAE2] rounded-2xl border border-[#E6E1D8] bg-white">
        {TOOLS.map((t) => {
          const saved = Boolean(has?.[t.has]);
          return (
            <li key={t.name} className="px-5 py-4">
              <div className="flex items-center gap-3">
                <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-bold ${saved ? "bg-[#0F6B2F] text-white" : "border-2 border-[#CFC9BD]"}`}>{saved ? "✓" : ""}</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{t.name} <span className="sr-only">{has ? (saved ? "is added" : "is not added") : ""}</span></p>
                  <p className="text-[15px] text-[#5B5F58]">{t.use}</p>
                </div>
                <button onClick={() => toggle(t.name)} disabled={!has || busy} aria-expanded={open === t.name} aria-label={`${open === t.name ? "Close" : saved ? "Change" : "Add"} ${t.name}`} className={`min-h-11 shrink-0 rounded-xl px-4 font-semibold disabled:opacity-50 ${saved || open === t.name ? "text-[#0F6B2F] hover:bg-[#F1F7F0]" : "bg-[#06341A] text-white hover:bg-[#0F6B2F]"}`}>
                  {open === t.name ? "Close" : saved ? "Change" : "Add key"}
                </button>
              </div>
              {open === t.name && (
                <form onSubmit={(e) => void save(e, t)} className="mt-4 space-y-3 sm:pl-10">
                  {t.fields.map((f) => (
                    <label key={f.key} className="block text-[15px]">
                      {f.label}
                      <input
                        type={f.plain ? "text" : "password"}
                        value={values[f.key] ?? ""}
                        onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                        placeholder={saved ? "Saved. Leave blank to keep it" : ""}
                        autoComplete={f.plain ? "off" : "new-password"}
                        spellCheck={false}
                        className="mt-1 block min-h-12 w-full rounded-xl border border-[#CFC9BD] bg-white px-3 text-base"
                      />
                    </label>
                  ))}
                  <div className="flex flex-wrap items-center gap-4">
                    <button type="submit" disabled={busy || !t.fields.some((f) => values[f.key]?.trim())} className="min-h-12 rounded-xl bg-[#06341A] px-6 font-semibold text-white hover:bg-[#0F6B2F] disabled:opacity-50">{busy ? "Saving" : "Save"}</button>
                    <span className="text-[15px] text-[#5B5F58]">Get it at {t.site}</span>
                  </div>
                </form>
              )}
              {note?.tool === t.name && <p role={note.bad ? "alert" : "status"} className={`mt-3 break-words text-[15px] sm:pl-10 ${note.bad ? "text-[#9A3412]" : "text-[#0F6B2F]"}`}>{note.text}</p>}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#E6EEFC] px-5 py-4">
        <div>
          <p className="font-semibold">Let Claude read your numbers</p>
          <p className="text-[15px] text-[#5B5F58]">Makes a private link. It can only read.</p>
        </div>
        <button onClick={onConnectClaude} className="min-h-11 font-semibold text-[#0F6B2F] underline">Get the link</button>
      </div>
    </div>
  );
}
