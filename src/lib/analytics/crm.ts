import crypto from "crypto";
import { ensureSchema, sql } from "./db";
import { sendOneEmail } from "./gmail";
import { addressName, plainCompany } from "./names";
import { shopifyGql, type StoreAccess } from "./autopilot/shopify";
import { aiProvider, readPlatformSettings } from "./autopilot/settings";
import { hasSecondAi, secondCheck, writeContactIntro } from "./autopilot/writer";
import { healthRulesApply, readProfile, siteBrief } from "./profile";
import { claimProblem, cleanPost, noDashes } from "./social-agent";
import { closeNeed, postNote } from "./autopilot/team";
import { cleanProducts, matchProducts, type PitchProduct } from "./pitch";

/**
 * The owner's own CRM: contacts, a sales pipeline, and everything done with each contact (notes, calls, meetings,
 * emails and follow up tasks) on one timeline. It is kept in DashPatrol on the site's account, so it works the same
 * whatever the site is built on and never depends on another service. Website form requests become contacts on their
 * own (leads.ts). Emails go out from the owner's Gmail, one at a time, only on the owner's Send click.
 *
 * Each site keeps its own contacts only.
 */

/** A simple three step journey: not talked yet, talking, buying. Owners can rename or add steps in CRM settings. */
export const DEFAULT_STAGES = ["Cold", "Warm", "Client"];

/** Stages that count as a closed sale (for "won this month" and the open value). */
export const isWonStage = (s: string) => /^(won|client)$/i.test(s.trim());

export interface Contact {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  title: string;
  kind: string;
  /** The group the owner works them in, like Chiropractors or Naturopaths (from CRM settings); "" for none. */
  segment: string;
  stage: string;
  value: number;
  tags: string[];
  source: string;
  address: string;
  website: string;
  followUp: string | null;
  createdAt: string;
  updatedAt: string;
  lastContactAt: string | null;
  /** An email written for the owner and waiting for their Send click. */
  draft: EmailDraft | null;
  /** When it last moved to its current stage (for "won this month"). */
  stageChangedAt: string | null;
  /** Open tasks on this contact. */
  openTasks: number;
}

export type ActivityKind = "note" | "call" | "meeting" | "email" | "reply" | "task" | "stage" | "lead" | "stock" | "file";

export interface Activity {
  id: string;
  contactId: string;
  kind: ActivityKind;
  at: string;
  subject: string;
  body: string;
  due: string | null;
  done: boolean;
}

export interface Template {
  id: string;
  name: string;
  subject: string;
  body: string;
  /** The segment this template is the first email for; "" for none. */
  segment: string;
}

const cut = (v: unknown, n: number) =>
  typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, n) : "";
const EMAIL = /^[A-Za-z0-9._%+'-]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;
const day = (v: unknown): string | null => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const ID = /^\d{1,18}$/;

let ready: Promise<void> | null = null;
function schema(): Promise<void> {
  ready ??= (async () => {
    await ensureSchema();
    await sql`CREATE TABLE IF NOT EXISTS insights_crm_contacts (
      id bigserial PRIMARY KEY,
      account_id bigint NOT NULL,
      name text NOT NULL DEFAULT '',
      email text NOT NULL DEFAULT '',
      phone text NOT NULL DEFAULT '',
      company text NOT NULL DEFAULT '',
      title text NOT NULL DEFAULT '',
      kind text NOT NULL DEFAULT '',
      stage text NOT NULL DEFAULT 'New',
      value numeric NOT NULL DEFAULT 0,
      tags jsonb NOT NULL DEFAULT '[]',
      source text NOT NULL DEFAULT '',
      address text NOT NULL DEFAULT '',
      website text NOT NULL DEFAULT '',
      follow_up date,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      last_contact_at timestamptz,
      archived boolean NOT NULL DEFAULT false
    )`;
    await sql`ALTER TABLE insights_crm_contacts ADD COLUMN IF NOT EXISTS stage_changed_at timestamptz`;
    // An email written for the owner, waiting for their Send click.
    await sql`ALTER TABLE insights_crm_contacts ADD COLUMN IF NOT EXISTS draft jsonb`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_account ON insights_crm_contacts (account_id, updated_at DESC)`;
    // Segments, and the indexes that keep the CRM quick with millions of contacts: each stage's newest, each segment,
    // and the ways a duplicate is found (email, the last 10 digits of a phone, the website's host, the company).
    await sql`ALTER TABLE insights_crm_contacts ADD COLUMN IF NOT EXISTS segment text NOT NULL DEFAULT ''`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_stage ON insights_crm_contacts (account_id, stage, updated_at DESC) WHERE NOT archived`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_segment ON insights_crm_contacts (account_id, segment, stage, updated_at DESC) WHERE NOT archived`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_new ON insights_crm_contacts (account_id, stage, created_at) WHERE NOT archived AND draft IS NULL AND email <> ''`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_email ON insights_crm_contacts (account_id, email) WHERE email <> ''`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_phone ON insights_crm_contacts (account_id, (right(regexp_replace(phone, '[^0-9]', '', 'g'), 10))) WHERE phone <> ''`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_site ON insights_crm_contacts (account_id, (lower(regexp_replace(regexp_replace(website, '^https?://(www[.])?', ''), '[/?#].*$', '')))) WHERE website <> ''`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_company ON insights_crm_contacts (account_id, (lower(company))) WHERE company <> ''`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_contacts_draft ON insights_crm_contacts (account_id) WHERE draft ? 'subject' AND NOT archived`;
    await sql`CREATE TABLE IF NOT EXISTS insights_crm_activities (
      id bigserial PRIMARY KEY,
      account_id bigint NOT NULL,
      contact_id bigint NOT NULL REFERENCES insights_crm_contacts (id) ON DELETE CASCADE,
      kind text NOT NULL,
      at timestamptz NOT NULL DEFAULT now(),
      subject text NOT NULL DEFAULT '',
      body text NOT NULL DEFAULT '',
      due date,
      done boolean NOT NULL DEFAULT false
    )`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_activities_contact ON insights_crm_activities (contact_id, at DESC)`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_activities_tasks ON insights_crm_activities (account_id, done, due) WHERE kind = 'task'`;
    await sql`CREATE INDEX IF NOT EXISTS insights_crm_activities_kind ON insights_crm_activities (account_id, kind, at DESC)`;
    // Tasks the CRM adds by itself carry a key, so the same reminder is never added twice.
    await sql`ALTER TABLE insights_crm_activities ADD COLUMN IF NOT EXISTS auto_key text`;
    await sql`CREATE UNIQUE INDEX IF NOT EXISTS insights_crm_activities_auto ON insights_crm_activities (account_id, auto_key) WHERE auto_key IS NOT NULL`;
    await sql`CREATE TABLE IF NOT EXISTS insights_crm_stock (
      id bigserial PRIMARY KEY,
      account_id bigint NOT NULL,
      contact_id bigint NOT NULL REFERENCES insights_crm_contacts (id) ON DELETE CASCADE,
      product text NOT NULL,
      on_shelf integer NOT NULL DEFAULT 0,
      price numeric NOT NULL DEFAULT 0,
      every_days integer NOT NULL DEFAULT 30,
      placed_at date NOT NULL DEFAULT current_date,
      next_count date,
      closed boolean NOT NULL DEFAULT false
    )`;
    await sql`CREATE TABLE IF NOT EXISTS insights_crm_counts (
      id bigserial PRIMARY KEY,
      account_id bigint NOT NULL,
      stock_id bigint NOT NULL REFERENCES insights_crm_stock (id) ON DELETE CASCADE,
      counted_at date NOT NULL DEFAULT current_date,
      expected integer NOT NULL,
      counted integer NOT NULL,
      sold integer NOT NULL,
      restocked integer NOT NULL DEFAULT 0,
      owed numeric NOT NULL DEFAULT 0,
      paid boolean NOT NULL DEFAULT false,
      paid_at date
    )`;
    await sql`CREATE TABLE IF NOT EXISTS insights_crm_templates (
      id bigserial PRIMARY KEY,
      account_id bigint NOT NULL,
      name text NOT NULL,
      subject text NOT NULL,
      body text NOT NULL
    )`;
    // A template can be the first email for one segment.
    await sql`ALTER TABLE insights_crm_templates ADD COLUMN IF NOT EXISTS segment text NOT NULL DEFAULT ''`;
  })().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

const stagesKey = (accountId: string) => `crm_stages:${accountId}`;

/** The account's pipeline stages, in order. */
export async function readStages(accountId: string): Promise<string[]> {
  await schema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${stagesKey(accountId)}`;
  try {
    const list = row?.value ? (JSON.parse(row.value) as unknown) : null;
    if (Array.isArray(list) && list.length) return list.map(String);
  } catch {
    /* an unreadable list falls back to the defaults */
  }
  // An account that never saved its own stages was on the old six step defaults. Its contacts move to the matching
  // step of the new journey once (each move on the timeline), and the new list is saved so this runs only once.
  if (!row) await moveToJourney(accountId);
  return DEFAULT_STAGES;
}

/** Where each old default stage goes in the Cold, Warm, Client journey (Lost deals are archived instead). */
export const OLD_STAGE_TO_JOURNEY: Record<string, string> = { New: "Cold", Contacted: "Warm", Meeting: "Warm", Proposal: "Warm", Won: "Client" };

async function moveToJourney(accountId: string): Promise<void> {
  for (const [from, to] of Object.entries(OLD_STAGE_TO_JOURNEY)) {
    // stage_changed_at stays as it was, so an old sale isn't counted as won this month.
    await sql`WITH moved AS (UPDATE insights_crm_contacts SET stage = ${to}, updated_at = now()
        WHERE account_id = ${accountId} AND stage = ${from} RETURNING id)
      INSERT INTO insights_crm_activities (account_id, contact_id, kind, subject) SELECT ${accountId}, id, 'stage', ${`Moved to ${to} (the pipeline is now Cold, Warm, Client)`} FROM moved`;
  }
  // A lost deal isn't reopened as Cold: it is archived with its history, and Restore brings it back.
  await sql`WITH moved AS (UPDATE insights_crm_contacts SET archived = true, updated_at = now()
      WHERE account_id = ${accountId} AND stage = 'Lost' AND NOT archived RETURNING id)
    INSERT INTO insights_crm_activities (account_id, contact_id, kind, subject) SELECT ${accountId}, id, 'stage', 'Archived as a lost deal (the pipeline is now Cold, Warm, Client)' FROM moved`;
  await sql`INSERT INTO insights_settings (key, value) VALUES (${stagesKey(accountId)}, ${JSON.stringify(DEFAULT_STAGES)}) ON CONFLICT (key) DO NOTHING`;
}

/** Cleans a stage list the owner typed: names kept short, no repeats, 2 to 12 stages. */
export function cleanStages(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of input) {
    const name = cut(s, 30);
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      out.push(name);
    }
  }
  return out.length >= 2 && out.length <= 12 ? out : null;
}

/** Where contacts in each old stage go: a stage renamed in its place keeps its contacts, a removed one sends them to the first. */
export function stageMoves(before: string[], after: string[]): { from: string; to: string; renamed: boolean }[] {
  return before
    .map((from, i) => {
      if (after.includes(from)) return { from, to: from, renamed: false };
      const renamed = before.length === after.length && !before.includes(after[i]);
      return { from, to: renamed ? after[i] : after[0], renamed };
    })
    .filter((m) => m.from !== m.to);
}

export async function saveStages(accountId: string, input: unknown): Promise<string[]> {
  const stages = cleanStages(input);
  if (!stages) throw new Error("Use between 2 and 12 stage names.");
  const before = await readStages(accountId);
  await sql`INSERT INTO insights_settings (key, value) VALUES (${stagesKey(accountId)}, ${JSON.stringify(stages)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  // A stage that was renamed (same number of stages, same place) keeps its contacts under the new name. A contact in a
  // stage that was taken out moves to the first stage, so nobody falls off the board. Each move goes on the timeline.
  for (const { from, to, renamed } of stageMoves(before, stages)) {
    const note = renamed ? `Stage ${from} renamed to ${to}` : `Moved to ${to} (stage ${from} was taken out)`;
    // One statement moves them all and writes each one's timeline entry.
    await sql`WITH moved AS (UPDATE insights_crm_contacts SET stage = ${to}, stage_changed_at = now(), updated_at = now()
        WHERE account_id = ${accountId} AND stage = ${from} RETURNING id)
      INSERT INTO insights_crm_activities (account_id, contact_id, kind, subject) SELECT ${accountId}, id, 'stage', ${note} FROM moved`;
  }
  return stages;
}

/** A contact's fields from the owner's form or an import row, cleaned. */
export function cleanContact(input: unknown, stages: string[]): Omit<Contact, "id" | "createdAt" | "updatedAt" | "lastContactAt" | "stageChangedAt" | "openTasks" | "draft"> | null {
  if (!input || typeof input !== "object") return null;
  const b = input as Record<string, unknown>;
  const email = cut(b.email, 254).toLowerCase();
  const name = cut(b.name, 120);
  const company = cut(b.company, 120);
  if (email && !EMAIL.test(email)) return null;
  if (!name && !email && !company && !cut(b.phone, 40)) return null;
  const stage = stages.find((s) => s.toLowerCase() === cut(b.stage, 30).toLowerCase()) ?? stages[0];
  const raw = typeof b.value === "number" ? b.value : Number(String(b.value ?? "").replace(/[$,\s]/g, ""));
  const tags = (Array.isArray(b.tags) ? b.tags : String(b.tags ?? "").split(","))
    .map((t) => cut(t, 30))
    .filter(Boolean);
  return {
    name,
    email,
    phone: cut(b.phone, 40),
    company,
    title: cut(b.title, 80),
    kind: cut(b.kind, 40),
    segment: cut(String(b.segment ?? "").replace(/[\r\n]+/g, " "), 40),
    stage,
    value: Number.isFinite(raw) && raw > 0 ? Math.min(Math.round(raw * 100) / 100, 1e9) : 0,
    tags: [...new Set(tags)].slice(0, 12),
    source: cut(b.source, 80),
    address: cut(b.address, 200),
    website: cut(b.website, 200),
    followUp: day(b.followUp),
  };
}

type Row = Record<string, string | null>;
const contactOf = (r: Row): Contact => ({
  id: String(r.id),
  name: r.name ?? "",
  email: r.email ?? "",
  phone: r.phone ?? "",
  company: r.company ?? "",
  title: r.title ?? "",
  kind: r.kind ?? "",
  segment: r.segment ?? "",
  stage: r.stage ?? "",
  value: Number(r.value ?? 0),
  tags: (() => {
    try {
      const t = typeof r.tags === "string" ? JSON.parse(r.tags) : r.tags;
      return Array.isArray(t) ? t.map(String) : [];
    } catch {
      return [];
    }
  })(),
  source: r.source ?? "",
  address: r.address ?? "",
  website: r.website ?? "",
  followUp: r.follow_up ? String(r.follow_up).slice(0, 10) : null,
  createdAt: new Date(String(r.created_at)).toISOString(),
  updatedAt: new Date(String(r.updated_at)).toISOString(),
  lastContactAt: r.last_contact_at ? new Date(String(r.last_contact_at)).toISOString() : null,
  stageChangedAt: r.stage_changed_at ? new Date(String(r.stage_changed_at)).toISOString() : null,
  draft: (() => {
    try {
      const d = typeof r.draft === "string" ? JSON.parse(r.draft) : r.draft;
      return d && typeof d === "object" && typeof d.subject === "string" ? (d as EmailDraft) : null;
    } catch {
      return null;
    }
  })(),
  openTasks: Number(r.open_tasks ?? 0),
});
const activityOf = (r: Row): Activity => ({
  id: String(r.id),
  contactId: String(r.contact_id),
  kind: (r.kind ?? "note") as ActivityKind,
  at: new Date(String(r.at)).toISOString(),
  subject: r.subject ?? "",
  body: r.body ?? "",
  due: r.due ? String(r.due).slice(0, 10) : null,
  done: r.done === "t" || r.done === "true" || (r.done as unknown) === true,
});

/** First emails written per click for a segment. */
export const STAGE_CARDS = 30;

/**
 * Everything the CRM page shows, sized for any number of contacts: each stage's 30 most recently updated (in the
 * chosen segment), the contacts behind open tasks and waiting emails, and counts and totals worked out in the database.
 */
export const CARD_SIZES = [10, 30, 50, 100];

export async function crmView(accountId: string, segment = "", cards = 10) {
  await schema();
  const per = CARD_SIZES.includes(cards) ? cards : 10;
  const stages = await readStages(accountId);
  const seg = cut(segment, 40);
  const [board, extra, tasks, templates, byStage, bySegment, won] = await Promise.all([
    sql`SELECT c.*, (SELECT count(*) FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind = 'task' AND NOT a.done) AS open_tasks
      FROM unnest(string_to_array(${stages.join("\n")}, chr(10))) AS st(stage)
      CROSS JOIN LATERAL (
        SELECT * FROM insights_crm_contacts x WHERE x.account_id = ${accountId} AND NOT x.archived AND x.stage = st.stage
          AND (${seg} = '' OR x.segment = ${seg})
        ORDER BY x.updated_at DESC, x.id DESC LIMIT ${per}) c`,
    // Contacts the To do list needs, each group read on its own so none crowds out another: the contacts behind open
    // tasks, the soonest follow up dates on open deals, and the emails waiting for a Send click.
    sql`(SELECT c.*, (SELECT count(*) FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind = 'task' AND NOT a.done) AS open_tasks
        FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND NOT c.archived
          AND c.id IN (SELECT t.contact_id FROM insights_crm_activities t JOIN insights_crm_contacts k ON k.id = t.contact_id AND NOT k.archived
            WHERE t.account_id = ${accountId} AND t.kind = 'task' AND NOT t.done ORDER BY t.due NULLS LAST, t.at LIMIT 300))
      UNION ALL
      (SELECT c.*, (SELECT count(*) FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind = 'task' AND NOT a.done) AS open_tasks
        FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND NOT c.archived AND c.follow_up IS NOT NULL AND lower(c.stage) NOT IN ('won', 'client', 'lost')
        ORDER BY c.follow_up LIMIT 200)
      UNION ALL
      (SELECT c.*, (SELECT count(*) FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind = 'task' AND NOT a.done) AS open_tasks
        FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND NOT c.archived AND c.draft ? 'subject'
        ORDER BY c.updated_at DESC LIMIT 200)`,
    sql`SELECT a.* FROM insights_crm_activities a JOIN insights_crm_contacts c ON c.id = a.contact_id
      WHERE a.account_id = ${accountId} AND a.kind = 'task' AND NOT a.done AND NOT c.archived ORDER BY a.due NULLS LAST, a.at LIMIT 300`,
    sql`SELECT * FROM insights_crm_templates WHERE account_id = ${accountId} ORDER BY name`,
    sql`SELECT stage, count(*) AS n, coalesce(sum(value), 0) AS value FROM insights_crm_contacts
      WHERE account_id = ${accountId} AND NOT archived AND (${seg} = '' OR segment = ${seg}) GROUP BY stage`,
    sql`SELECT segment, count(*) AS n FROM insights_crm_contacts WHERE account_id = ${accountId} AND NOT archived GROUP BY segment`,
    sql`SELECT coalesce(sum(value), 0) AS value FROM insights_crm_contacts WHERE account_id = ${accountId} AND NOT archived
      AND lower(stage) IN ('won', 'client') AND stage_changed_at >= date_trunc('month', now()) AND (${seg} = '' OR segment = ${seg})`,
  ]);
  const seen = new Set<string>();
  const contacts = [...board, ...extra].map(contactOf).filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
  const stageCounts: Record<string, { n: number; value: number }> = {};
  for (const r of byStage) stageCounts[String(r.stage)] = { n: Number(r.n), value: Number(r.value) };
  const segmentCounts: Record<string, number> = {};
  for (const r of bySegment) segmentCounts[String(r.segment ?? "")] = Number(r.n);
  const total = Object.values(stageCounts).reduce((a, x) => a + x.n, 0);
  const openValue = Object.entries(stageCounts).filter(([st]) => !isWonStage(st) && !/^lost$/i.test(st)).reduce((a, [, x]) => a + x.value, 0);
  return {
    stages,
    segment: seg,
    contacts,
    stageCounts,
    segmentCounts,
    totals: { contacts: total, openValue, wonMonth: Number(won[0]?.value ?? 0) },
    tasks: tasks.map(activityOf),
    templates: templates.map((t) => ({ id: String(t.id), name: t.name ?? "", subject: t.subject ?? "", body: t.body ?? "", segment: t.segment ?? "" })),
  };
}

export interface ContactQuery {
  q?: string;
  stage?: string;
  segment?: string;
  tag?: string;
  /** Has an email, only a phone, or anything. */
  reach?: "" | "email" | "phone";
  page?: number;
}

export const PAGE_SIZE = 50;

/** One page of contacts matching a search, worked out in the database, with how many match in all. */
export async function searchContacts(accountId: string, f: ContactQuery, pageSize = PAGE_SIZE): Promise<{ contacts: Contact[]; total: number }> {
  await schema();
  const q = cut(f.q, 100).toLowerCase();
  const like = q ? `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : "";
  const stage = cut(f.stage, 30);
  const segment = cut(f.segment, 40);
  const tag = cut(f.tag, 30);
  const reach = f.reach === "email" || f.reach === "phone" ? f.reach : "";
  const page = Number.isInteger(f.page) && (f.page as number) > 0 ? (f.page as number) : 0;
  const size = Math.min(Math.max(pageSize, 1), 5000);
  const [rows, count] = await Promise.all([
    sql`SELECT c.*, (SELECT count(*) FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind = 'task' AND NOT a.done) AS open_tasks
      FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND NOT c.archived
        AND (${stage} = '' OR c.stage = ${stage}) AND (${segment} = '' OR c.segment = ${segment})
        AND (${tag} = '' OR c.tags ? ${tag})
        AND (${reach} = '' OR (${reach} = 'email' AND c.email <> '') OR (${reach} = 'phone' AND c.email = '' AND c.phone <> ''))
        AND (${like} = '' OR lower(c.name) LIKE ${like} OR lower(c.company) LIKE ${like} OR c.email LIKE ${like} OR c.phone LIKE ${like} OR lower(c.kind) LIKE ${like})
      ORDER BY c.updated_at DESC, c.id DESC LIMIT ${size} OFFSET ${page * size}`,
    // Counted up to 10,001, so a broad search over millions of contacts stays quick ("10,000 or more").
    sql`SELECT count(*) AS n FROM (SELECT 1 FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND NOT c.archived
        AND (${stage} = '' OR c.stage = ${stage}) AND (${segment} = '' OR c.segment = ${segment})
        AND (${tag} = '' OR c.tags ? ${tag})
        AND (${reach} = '' OR (${reach} = 'email' AND c.email <> '') OR (${reach} = 'phone' AND c.email = '' AND c.phone <> ''))
        AND (${like} = '' OR lower(c.name) LIKE ${like} OR lower(c.company) LIKE ${like} OR c.email LIKE ${like} OR c.phone LIKE ${like} OR lower(c.kind) LIKE ${like})
      LIMIT 10001) m`,
  ]);
  return { contacts: rows.map(contactOf), total: Number(count[0]?.n ?? 0) };
}

/**
 * First emails for a whole segment at once: up to 30 contacts in the first stage with an email and nothing sent yet,
 * written from the segment's template (or the AI), each waiting for the owner's own Send click. Nothing is sent.
 */
export async function draftSegment(accountId: string, segment: unknown, deadline = Date.now() + 90_000): Promise<{ written: number; failed: string[]; left: number }> {
  await schema();
  const seg = cut(segment, 40);
  if (!seg) throw new Error("Pick a segment first.");
  const stages = await readStages(accountId);
  const rows = await sql`SELECT c.id FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND NOT c.archived AND c.segment = ${seg}
      AND c.email <> '' AND c.draft IS NULL AND c.stage = ${stages[0]}
      AND NOT EXISTS (SELECT 1 FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind IN ('email', 'reply', 'call', 'meeting'))
    ORDER BY c.created_at LIMIT ${STAGE_CARDS + 1}`;
  const out = { written: 0, failed: [] as string[], left: Math.max(0, rows.length - STAGE_CARDS) };
  for (const r of rows.slice(0, STAGE_CARDS)) {
    if (Date.now() > deadline) break;
    try {
      await draftEmail(accountId, String(r.id), "intro");
      out.written++;
    } catch (e) {
      out.failed.push(String((e as Error)?.message ?? e).slice(0, 200));
      if (/Settings|AI key|offer text|template/i.test(String((e as Error)?.message))) break;
    }
  }
  return out;
}

/** One contact and its whole timeline, newest first. */
export async function contactTimeline(accountId: string, id: string) {
  await schema();
  if (!ID.test(id)) return null;
  const [c] = await sql`SELECT c.*, (SELECT count(*) FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind = 'task' AND NOT a.done) AS open_tasks
    FROM insights_crm_contacts c WHERE c.id = ${id} AND c.account_id = ${accountId}`;
  if (!c) return null;
  const acts = await sql`SELECT * FROM insights_crm_activities WHERE contact_id = ${id} AND account_id = ${accountId} ORDER BY at DESC LIMIT 500`;
  return { contact: contactOf(c), activities: acts.map(activityOf) };
}

async function owned(accountId: string, id: unknown): Promise<string | null> {
  if (typeof id !== "string" || !ID.test(id)) return null;
  const [row] = await sql`SELECT id FROM insights_crm_contacts WHERE id = ${id} AND account_id = ${accountId}`;
  return row ? String(row.id) : null;
}

async function log(accountId: string, contactId: string, kind: ActivityKind, subject: string, body = "", due: string | null = null) {
  await sql`INSERT INTO insights_crm_activities (account_id, contact_id, kind, subject, body, due)
    VALUES (${accountId}, ${contactId}, ${kind}, ${subject.slice(0, 300)}, ${body.slice(0, 20_000)}, ${due})`;
}

/** Adds a contact, or updates one (with `id`). A stage change is written on the timeline. */
export async function saveContact(accountId: string, input: unknown, id?: unknown): Promise<string> {
  await schema();
  const stages = await readStages(accountId);
  const c = cleanContact(input, stages);
  if (!c) throw new Error("Add at least a name, a company, a phone or a valid email.");
  if (id !== undefined && id !== null && id !== "") {
    const cid = await owned(accountId, id);
    if (!cid) throw new Error("That contact isn't here anymore.");
    const [before] = await sql`SELECT stage FROM insights_crm_contacts WHERE id = ${cid}`;
    await sql`UPDATE insights_crm_contacts SET name = ${c.name}, email = ${c.email}, phone = ${c.phone}, company = ${c.company}, title = ${c.title},
      kind = ${c.kind}, segment = ${c.segment}, stage = ${c.stage}, value = ${c.value}, tags = ${JSON.stringify(c.tags)}::jsonb, source = ${c.source}, address = ${c.address},
      website = ${c.website}, follow_up = ${c.followUp}, updated_at = now(),
      stage_changed_at = CASE WHEN stage_changed_at IS NULL OR ${before?.stage ?? ""} <> ${c.stage} THEN now() ELSE stage_changed_at END WHERE id = ${cid}`;
    if (before?.stage !== c.stage) await log(accountId, cid, "stage", `Moved to ${c.stage}`);
    return cid;
  }
  if (c.email) {
    const [dup] = await sql`SELECT id FROM insights_crm_contacts WHERE account_id = ${accountId} AND email = ${c.email} AND NOT archived`;
    if (dup) throw new Error("A contact with that email is already here. Search for it to open it.");
  }
  const [row] = await sql`INSERT INTO insights_crm_contacts (account_id, name, email, phone, company, title, kind, segment, stage, value, tags, source, address, website, follow_up, stage_changed_at)
    VALUES (${accountId}, ${c.name}, ${c.email}, ${c.phone}, ${c.company}, ${c.title}, ${c.kind}, ${c.segment}, ${c.stage}, ${c.value}, ${JSON.stringify(c.tags)}::jsonb,
      ${c.source || "Added by hand"}, ${c.address}, ${c.website}, ${c.followUp}, now()) RETURNING id`;
  return String(row!.id);
}

/** Moves a contact to another stage (the board's quick move). */
export async function moveContact(accountId: string, id: unknown, stage: unknown): Promise<void> {
  await schema();
  const cid = await owned(accountId, id);
  if (!cid) throw new Error("That contact isn't here anymore.");
  const stages = await readStages(accountId);
  const to = stages.find((s) => s === stage);
  if (!to) throw new Error("That stage isn't on your pipeline.");
  const [before] = await sql`UPDATE insights_crm_contacts SET stage = ${to}, stage_changed_at = now(), updated_at = now() WHERE id = ${cid} AND stage <> ${to} RETURNING id`;
  if (before) {
    await log(accountId, cid, "stage", `Moved to ${to}`);
    // A won deal is news for the whole team: the Strategist plans with it and the weekly report shows it.
    // Only a business from a public listing is named; anything else (a website request, a person) stays unnamed.
    if (isWonStage(to)) {
      const [c] = await sql`SELECT company, kind, address, source FROM insights_crm_contacts WHERE id = ${cid}`;
      const listed = c?.source === "Prospect finder";
      const who = listed ? plainCompany(c?.company ?? "") : "";
      const where = listed ? cityOf(c?.address ?? "") : "";
      await postNote(accountId, "CRM", "found", who ? `Won a deal with ${who}${c?.kind ? ` (${c.kind})` : ""}${where ? ` in ${where}` : ""}.` : "Won a deal with a contact in the CRM.", { ref: `won:${cid}` });
    }
  }
}

/** Takes a contact off the lists. Its history is kept, and Restore brings it back. */
export async function archiveContact(accountId: string, id: unknown, archived = true): Promise<void> {
  await schema();
  const cid = await owned(accountId, id);
  if (!cid) throw new Error("That contact isn't here anymore.");
  // Read first: on an account not yet moved to the new journey, this runs that move before the contact is restored.
  const stages = await readStages(accountId);
  await sql`UPDATE insights_crm_contacts SET archived = ${archived}, updated_at = now() WHERE id = ${cid}`;
  if (archived) return;
  // Restored into a stage that is no longer on the pipeline (like an old Lost deal): it goes to the first stage so it shows.
  const [moved] = await sql`UPDATE insights_crm_contacts SET stage = ${stages[0]}, stage_changed_at = now()
    WHERE id = ${cid} AND NOT (stage = ANY(string_to_array(${stages.join("\n")}, chr(10)))) RETURNING id`;
  if (moved) await log(accountId, cid, "stage", `Moved to ${stages[0]}`);
}

/** The archived contacts, so one can be restored. */
export async function archivedContacts(accountId: string): Promise<Contact[]> {
  await schema();
  const rows = await sql`SELECT c.*, 0 AS open_tasks FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND c.archived ORDER BY c.updated_at DESC LIMIT 500`;
  return rows.map(contactOf);
}

/** Adds a note, call, meeting or task to a contact. Calls and meetings count as being in touch. */
export async function addActivity(accountId: string, contactId: unknown, input: unknown): Promise<void> {
  await schema();
  const cid = await owned(accountId, contactId);
  if (!cid) throw new Error("That contact isn't here anymore.");
  const b = (input ?? {}) as Record<string, unknown>;
  const kind = (["note", "call", "meeting", "reply", "task"] as const).find((k) => k === b.kind);
  if (!kind) throw new Error("Pick note, call, meeting, reply or task.");
  const subject = cut(b.subject, 300);
  const body = cut(b.body, 20_000);
  if (!subject && !body && kind !== "reply") throw new Error(kind === "task" ? "Say what needs doing." : "Write something first.");
  const due = kind === "task" ? day(b.due) : null;
  await log(accountId, cid, kind, subject, body, due);
  if (kind === "call" || kind === "meeting" || kind === "reply") {
    await sql`UPDATE insights_crm_contacts SET last_contact_at = now(), updated_at = now() WHERE id = ${cid}`;
  } else {
    await sql`UPDATE insights_crm_contacts SET updated_at = now() WHERE id = ${cid}`;
  }
}

/** Marks a task done or open again. */
export async function setTaskDone(accountId: string, taskId: unknown, done: boolean): Promise<void> {
  await schema();
  if (typeof taskId !== "string" || !ID.test(taskId)) throw new Error("That task isn't here anymore.");
  const [row] = await sql`UPDATE insights_crm_activities SET done = ${done} WHERE id = ${taskId} AND account_id = ${accountId} AND kind = 'task' RETURNING id`;
  if (!row) throw new Error("That task isn't here anymore.");
}

/** Deletes a note or task the owner added (stage changes and sent emails stay, as the record of what happened). */
export async function deleteActivity(accountId: string, id: unknown): Promise<void> {
  await schema();
  if (typeof id !== "string" || !ID.test(id)) throw new Error("That item isn't here anymore.");
  // A reminder the CRM added is marked done instead, so the hourly check doesn't add it again.
  const [auto] = await sql`UPDATE insights_crm_activities SET done = true WHERE id = ${id} AND account_id = ${accountId} AND kind = 'task' AND auto_key IS NOT NULL RETURNING id`;
  if (auto) return;
  const [row] = await sql`DELETE FROM insights_crm_activities WHERE id = ${id} AND account_id = ${accountId} AND kind IN ('note', 'call', 'meeting', 'reply', 'task') RETURNING id`;
  if (!row) throw new Error("That item can't be deleted.");
}

/** Fills {first_name}, {name}, {company} and {my_business} in a template for one contact. */
export function fillTemplate(text: string, c: Pick<Contact, "name" | "company">, business = "", product = ""): string {
  // Each value is put in as it is (a "$" in a name is not read as a replacement pattern).
  return text
    .replace(/\{product\}/gi, () => product || "our products")
    .replace(/\{first_name\}/gi, () => addressName(c.name) || "there")
    .replace(/\{name\}/gi, () => c.name || "there")
    .replace(/\{company\}/gi, () => plainCompany(c.company) || "your business")
    .replace(/\{my_business\}/gi, () => business);
}

/**
 * Sends one email to a contact from the owner's Gmail (the owner's Send click) and puts it on the timeline. The
 * shared daily limit keeps every send from the app together, so the CRM can never be used for mass mail.
 */
export async function emailContact(accountId: string, contactId: unknown, input: unknown) {
  await schema();
  const cid = await owned(accountId, contactId);
  if (!cid) return { ok: false as const, status: 404, error: "That contact isn't here anymore." };
  const b = (input ?? {}) as Record<string, unknown>;
  const out = await sendOneEmail(accountId, { prospectUrl: `crm:${cid}:${crypto.randomUUID()}`, to: b.to, subject: b.subject, body: b.body });
  if (!out.ok) {
    // Gmail didn't answer clearly: it may have gone out, so the attempt is written down rather than lost.
    if (out.status === 502 && /may have been sent/i.test(out.error)) {
      await log(accountId, cid, "email", `${cut(b.subject, 280)} (may have been sent, check Gmail Sent)`, `To: ${cut(b.to, 254)}\n\n${cut(b.body, 20_000)}`).catch(() => undefined);
    }
    return out;
  }
  await log(accountId, cid, "email", cut(b.subject, 300), `To: ${out.to}\n\n${cut(b.body, 20_000)}`);
  await afterEmail(accountId, cid);
  return out;
}

/** Records an email the owner sent from their own email program ("Open in my email"), so the timeline stays whole. */
export async function logEmail(accountId: string, contactId: unknown, input: unknown): Promise<void> {
  await schema();
  const cid = await owned(accountId, contactId);
  if (!cid) throw new Error("That contact isn't here anymore.");
  const b = (input ?? {}) as Record<string, unknown>;
  await log(accountId, cid, "email", cut(b.subject, 300) || "Email sent from my email", cut(b.body, 20_000));
  await afterEmail(accountId, cid);
}

export async function saveTemplate(accountId: string, input: unknown): Promise<void> {
  await schema();
  const b = (input ?? {}) as Record<string, unknown>;
  const name = cut(b.name, 80);
  const subject = cut(b.subject, 300);
  const body = cut(b.body, 20_000);
  const segment = cut(String(b.segment ?? "").replace(/[\r\n]+/g, " "), 40);
  if (!name || !subject || !body) throw new Error("A template needs a name, a subject and a message.");
  if (typeof b.id === "string" && ID.test(b.id)) {
    const [before] = await sql`SELECT subject, body, segment FROM insights_crm_templates WHERE id = ${b.id} AND account_id = ${accountId}`;
    if (!before) throw new Error("That template isn't here anymore.");
    // Used for first emails (the main one, or a segment's): its words pass the claim guard first.
    const chosen = (await readCrmSettings(accountId)).firstTemplate === b.id || Boolean(segment);
    if (chosen) {
      const problem = await templateProblem(accountId, subject, body);
      if (problem) throw new Error(problem);
    }
    if (segment) await sql`UPDATE insights_crm_templates SET segment = '' WHERE account_id = ${accountId} AND segment = ${segment} AND id <> ${b.id}`;
    const [row] = await sql`UPDATE insights_crm_templates SET name = ${name}, subject = ${subject}, body = ${body}, segment = ${segment} WHERE id = ${b.id} AND account_id = ${accountId} RETURNING id`;
    if (!row) throw new Error("That template isn't here anymore.");
    // A first email template's words or segment changed: first emails still waiting are written again from it.
    const changed = before.subject !== subject || before.body !== body || (before.segment ?? "") !== segment;
    if (changed && (chosen || before.segment)) await redoIntroDrafts(accountId);
    return;
  }
  if (segment) {
    const problem = await templateProblem(accountId, subject, body);
    if (problem) throw new Error(problem);
  }
  const [n] = await sql`SELECT count(*)::int AS n FROM insights_crm_templates WHERE account_id = ${accountId}`;
  if (Number(n?.n ?? 0) >= 50) throw new Error("You have 50 templates, the most allowed. Delete one first.");
  // One first email template per segment: another one for the same segment gives it up.
  if (segment) await sql`UPDATE insights_crm_templates SET segment = '' WHERE account_id = ${accountId} AND segment = ${segment}`;
  await sql`INSERT INTO insights_crm_templates (account_id, name, subject, body, segment) VALUES (${accountId}, ${name}, ${subject}, ${body}, ${segment})`;
  if (segment) await redoIntroDrafts(accountId);
}

/**
 * With a first email template chosen, first emails written but not sent yet are written again from it right away (no
 * AI needed), and ones that failed are let through on the next run. With none chosen, waiting emails stay as they are.
 */
export async function redoIntroDrafts(accountId: string): Promise<void> {
  const { firstTemplate } = await readCrmSettings(accountId);
  const segs = (await sql`SELECT segment FROM insights_crm_templates WHERE account_id = ${accountId} AND segment <> ''`).map((r) => String(r.segment));
  if (!firstTemplate && !segs.length) return;
  const list = segs.join("\n");
  // Only first emails the old template stopped are let through again; other failures keep their wait.
  await sql`UPDATE insights_crm_contacts SET draft = NULL WHERE account_id = ${accountId} AND NOT archived AND draft ? 'failed'
    AND draft->>'failed' ILIKE '%template%'`;
  // The contacts a template now writes for: everyone with a main first email template, else the segments that have one.
  const rows = await sql`SELECT id FROM insights_crm_contacts WHERE account_id = ${accountId} AND NOT archived AND email <> ''
    AND draft ? 'subject' AND draft->>'kind' = 'intro'
    AND (${firstTemplate} <> '' OR segment = ANY(string_to_array(${list}, chr(10))))
    ORDER BY id`;
  // The first 40 now, so saving stays quick; the rest are cleared and the hourly run writes them from the template.
  for (const r of rows.slice(0, 40)) {
    await draftEmail(accountId, String(r.id), "intro").catch((e) => console.error(`first email not rewritten: ${(e as Error).message}`));
  }
  const rest = rows.slice(40).map((r) => String(r.id)).join(",");
  if (rest) await sql`UPDATE insights_crm_contacts SET draft = NULL WHERE account_id = ${accountId} AND id = ANY(string_to_array(${rest}, ',')::bigint[])`;
}

/** Why a template can't be used for first emails (the claim guard on its words), or null. */
async function templateProblem(accountId: string, subject: string, body: string): Promise<string | null> {
  const health = healthRulesApply(await readProfile(accountId));
  const problem = claimProblem(`${subject}\n${body}`, health);
  return problem ? `This template can't be used for first emails yet. ${problem}` : null;
}

export async function deleteTemplate(accountId: string, id: unknown): Promise<void> {
  await schema();
  if (typeof id !== "string" || !ID.test(id)) return;
  await sql`DELETE FROM insights_crm_templates WHERE id = ${id} AND account_id = ${accountId}`;
  // The template first emails were using is gone: first emails go back to being written around the offer.
  const settings = await readCrmSettings(accountId);
  if (settings.firstTemplate === id) await saveCrmSettings(accountId, { ...settings, firstTemplate: "" });
}

/**
 * Adds rows from a spreadsheet. A row whose email is already a contact fills in that contact's empty fields only;
 * nothing the owner already wrote is replaced. Returns how many were added, updated and skipped.
 */
export async function importContacts(accountId: string, rows: unknown): Promise<{ added: number; updated: number; skipped: number }> {
  await schema();
  if (!Array.isArray(rows)) throw new Error("Nothing to import.");
  if (rows.length > 1000) throw new Error("Import up to 1,000 rows at a time.");
  const stages = await readStages(accountId);
  const { segments } = await readCrmSettings(accountId);
  type Row = NonNullable<ReturnType<typeof cleanContact>> & { notes: string; digits: string; id?: string };
  const byKey = new Map<string, Row>();
  let skipped = 0;
  let merged = 0;
  rows.forEach((r, i) => {
    const raw = (r ?? {}) as Record<string, unknown>;
    const c = cleanContact({ ...raw, source: cut(raw.source, 80) || "Imported" }, stages);
    if (!c) {
      skipped++;
      return;
    }
    // Only the owner's own segments: a spreadsheet's word for one is matched to it, else the type and name decide.
    c.segment = segments.find((x) => x.toLowerCase() === c.segment.toLowerCase()) ?? (c.segment && guessSegment(c.segment, segments)) ?? "";
    if (!c.segment) c.segment = guessSegment(`${c.kind} ${c.company}`, segments);
    const digits = c.phone.replace(/[^0-9]/g, "").slice(-10);
    const row: Row = { ...c, notes: cut(raw.notes, 2000), digits };
    // The same person: the same email, or without one, the same phone number (its last 10 digits, so a +1 doesn't
    // matter), or the same company name when neither has a phone. Two clinics that only share a name stay apart.
    const key = c.email ? `e:${c.email}` : digits.length >= 7 ? `p:${digits}` : !digits && c.company ? `c:${c.company.toLowerCase()}` : `u:${i}`;
    const first = byKey.get(key);
    if (!first) {
      byKey.set(key, row);
      return;
    }
    // Twice in the same file: the first row keeps what it has and gains what only the later one has.
    for (const f of ["name", "phone", "company", "title", "kind", "segment", "address", "website"] as const) if (!first[f]) first[f] = row[f];
    if (row.notes && row.notes !== first.notes) first.notes = cut(`${first.notes}\n\n${row.notes}`, 2000);
    merged++;
  });
  const list = [...byKey.values()];
  const SEP = String.fromCharCode(31); // never in cleaned text, so a list can be split on it safely
  const emails = list.filter((r) => r.email).map((r) => r.email);
  const phones = list.filter((r) => !r.email && r.digits.length >= 7).map((r) => r.digits);
  const companies = list.filter((r) => !r.email && !r.digits && r.company).map((r) => r.company.toLowerCase());
  const [byEmail, byPhone, byCompany] = await Promise.all([
    emails.length
      ? sql`SELECT DISTINCT ON (email) id, email AS k FROM insights_crm_contacts WHERE account_id = ${accountId} AND NOT archived AND email <> ''
          AND email = ANY(string_to_array(${emails.join(SEP)}, chr(31))) ORDER BY email, id`
      : [],
    phones.length
      ? sql`SELECT DISTINCT ON (k) id, right(regexp_replace(phone, '[^0-9]', '', 'g'), 10) AS k FROM insights_crm_contacts
          WHERE account_id = ${accountId} AND NOT archived AND email = '' AND phone <> ''
            AND right(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = ANY(string_to_array(${phones.join(SEP)}, chr(31))) ORDER BY k, id`
      : [],
    companies.length
      ? sql`SELECT DISTINCT ON (k) id, lower(company) AS k FROM insights_crm_contacts
          WHERE account_id = ${accountId} AND NOT archived AND email = '' AND phone = '' AND company <> ''
            AND lower(company) = ANY(string_to_array(${companies.join(SEP)}, chr(31))) ORDER BY k, id`
      : [],
  ]);
  const found = new Map<string, string>();
  for (const r of byEmail) found.set(`e:${r.k}`, String(r.id));
  for (const r of byPhone) found.set(`p:${r.k}`, String(r.id));
  for (const r of byCompany) found.set(`c:${r.k}`, String(r.id));
  const keyOf = (r: Row) => (r.email ? `e:${r.email}` : r.digits.length >= 7 ? `p:${r.digits}` : !r.digits && r.company ? `c:${r.company.toLowerCase()}` : "");
  const existing: Row[] = [];
  const fresh: Row[] = [];
  for (const r of list) {
    const id = found.get(keyOf(r));
    if (id) existing.push({ ...r, id });
    else fresh.push(r);
  }
  // A contact already here keeps everything the owner wrote; only its empty fields are filled in.
  if (existing.length) {
    await sql`UPDATE insights_crm_contacts c SET
        name = CASE WHEN c.name = '' THEN x.name ELSE c.name END, phone = CASE WHEN c.phone = '' THEN x.phone ELSE c.phone END,
        company = CASE WHEN c.company = '' THEN x.company ELSE c.company END, title = CASE WHEN c.title = '' THEN x.title ELSE c.title END,
        kind = CASE WHEN c.kind = '' THEN x.kind ELSE c.kind END, segment = CASE WHEN c.segment = '' THEN x.segment ELSE c.segment END,
        address = CASE WHEN c.address = '' THEN x.address ELSE c.address END, website = CASE WHEN c.website = '' THEN x.website ELSE c.website END,
        updated_at = now()
      FROM jsonb_to_recordset(${JSON.stringify(existing.map((r) => ({ id: r.id, name: r.name, phone: r.phone, company: r.company, title: r.title, kind: r.kind, segment: r.segment, address: r.address, website: r.website })))}::jsonb)
        AS x(id bigint, name text, phone text, company text, title text, kind text, segment text, address text, website text)
      WHERE c.id = x.id AND c.account_id = ${accountId}`;
  }
  // New contacts in one statement, with their ids taken first so each one's note goes on the right timeline.
  if (fresh.length) {
    const ids = await sql`SELECT nextval(pg_get_serial_sequence('insights_crm_contacts', 'id')) AS id FROM generate_series(1, ${fresh.length}::int)`;
    fresh.forEach((r, i) => (r.id = String(ids[i]!.id)));
    await sql`INSERT INTO insights_crm_contacts (id, account_id, name, email, phone, company, title, kind, segment, stage, value, tags, source, address, website, follow_up, stage_changed_at)
      SELECT x.id, ${accountId}, x.name, x.email, x.phone, x.company, x.title, x.kind, x.segment, x.stage, x.value, x.tags, x.source, x.address, x.website, x.follow_up, now()
      FROM jsonb_to_recordset(${JSON.stringify(fresh.map((r) => ({ id: r.id, name: r.name, email: r.email, phone: r.phone, company: r.company, title: r.title, kind: r.kind, segment: r.segment, stage: r.stage, value: r.value, tags: r.tags, source: r.source, address: r.address, website: r.website, follow_up: r.followUp })))}::jsonb)
        AS x(id bigint, name text, email text, phone text, company text, title text, kind text, segment text, stage text, value numeric, tags jsonb, source text, address text, website text, follow_up date)`;
  }
  const notes = [...existing, ...fresh].filter((r) => r.notes && r.id).map((r) => ({ id: r.id, notes: r.notes }));
  if (notes.length) {
    await sql`INSERT INTO insights_crm_activities (account_id, contact_id, kind, subject, body)
      SELECT ${accountId}, x.id, 'note', 'From the import', x.notes FROM jsonb_to_recordset(${JSON.stringify(notes)}::jsonb) AS x(id bigint, notes text)
      WHERE NOT EXISTS (SELECT 1 FROM insights_crm_activities a WHERE a.contact_id = x.id AND a.kind = 'note' AND a.body = x.notes)`;
  }
  return { added: fresh.length, updated: existing.length + merged, skipped };
}

/**
 * A website form request becomes a contact (or is added to the contact with that email) at the first stage, with a
 * "Website request" entry on the timeline holding what they wrote.
 */
export async function contactFromLead(
  accountId: string,
  lead: { business: string; name: string; email: string; phone: string; interest: string; type: string; details: string; source: string },
): Promise<void> {
  await schema();
  const stages = await readStages(accountId);
  const email = lead.email.trim().toLowerCase();
  const [dup] = await sql`SELECT id FROM insights_crm_contacts WHERE account_id = ${accountId} AND email = ${email} AND NOT archived`;
  let cid = dup ? String(dup.id) : null;
  if (!cid) {
    const [row] = await sql`INSERT INTO insights_crm_contacts (account_id, name, email, phone, company, kind, stage, tags, source)
      VALUES (${accountId}, ${lead.name}, ${email}, ${lead.phone}, ${lead.business}, ${lead.type}, ${stages[0]},
        ${JSON.stringify(lead.interest ? [lead.interest.slice(0, 30)] : [])}::jsonb, ${lead.source || "Website form"}) RETURNING id`;
    cid = String(row!.id);
  }
  const body = [
    lead.business && `Business: ${lead.business}`,
    lead.type && `Business type: ${lead.type}`,
    lead.interest && `Interested in: ${lead.interest}`,
    lead.phone && `Phone: ${lead.phone}`,
    lead.details && `Details: ${lead.details}`,
  ]
    .filter(Boolean)
    .join("\n");
  await log(accountId, cid, "lead", `Website request${lead.source ? ` (${lead.source})` : ""}`, body);
  await sql`UPDATE insights_crm_contacts SET updated_at = now() WHERE id = ${cid}`;
}

/**
 * Removes what a website request copied into the CRM. A contact the owner also wrote to or about stays, as the owner's
 * own record of their dealings with that person; only the request entries go. Used when (Shopify asked to erase a customer, or a whole store): the
 * "Website request" entries, and a contact that holds nothing else. With no email, every request copy on the account.
 */
export async function forgetLeadCopies(accountId: string, email: string | null): Promise<number> {
  await schema();
  const contacts = email
    ? await sql`SELECT id FROM insights_crm_contacts WHERE account_id = ${accountId} AND email = ${email.toLowerCase()}`
    : await sql`SELECT DISTINCT contact_id AS id FROM insights_crm_activities WHERE account_id = ${accountId} AND kind = 'lead'`;
  for (const c of contacts) {
    await sql`DELETE FROM insights_crm_activities WHERE contact_id = ${c.id} AND account_id = ${accountId} AND kind = 'lead'`;
    await sql`DELETE FROM insights_crm_contacts c WHERE c.id = ${c.id} AND c.account_id = ${accountId}
      AND NOT EXISTS (SELECT 1 FROM insights_crm_activities a WHERE a.contact_id = c.id)
      AND c.source NOT IN ('Added by hand', 'Imported')`;
  }
  return contacts.length;
}

/**
 * A business the Prospect finder found, added as a new contact at the first stage with a note on where it was found.
 * One without an email gets a call task instead, due on the next weekday. Returns its id.
 */
export async function addFoundContact(
  accountId: string,
  f: { company: string; email: string | null; phone: string; address: string; website: string; kind: string; note: string },
): Promise<{ id: string; call: boolean; email: boolean } | null> {
  await schema();
  const stages = await readStages(accountId);
  // An address the site prints in an odd form is left out, and the business is added to call instead.
  const email = f.email && EMAIL.test(f.email.trim().toLowerCase()) ? f.email.trim() : "";
  const { segments } = await readCrmSettings(accountId);
  const segment = guessSegment(`${f.kind} ${f.company}`, segments);
  const c = cleanContact({ segment, company: f.company, email, phone: f.phone, address: f.address, website: f.website, kind: f.kind, source: "Prospect finder", tags: ["Found by DashPatrol"] }, stages);
  if (!c || !c.company) return null;
  const [made] = await sql`INSERT INTO insights_crm_contacts (account_id, name, email, phone, company, title, kind, segment, stage, value, tags, source, address, website, follow_up, stage_changed_at)
    VALUES (${accountId}, '', ${c.email}, ${c.phone}, ${c.company}, '', ${c.kind}, ${c.segment}, ${stages[0]}, 0, ${JSON.stringify(c.tags)}::jsonb, ${c.source}, ${c.address}, ${c.website}, NULL, now())
    RETURNING id`;
  const id = String(made!.id);
  await log(accountId, id, "note", "Found by the Prospect finder", cut(f.note, 2000));
  const call = !c.email && Boolean(c.phone);
  if (call) await log(accountId, id, "task", `Call ${plainCompany(c.company) || c.company}`, "Added by the Prospect finder: no email is printed on their website, so a call is the way in.", nextWeekday());
  return { id, call, email: Boolean(c.email) };
}

/** Tomorrow, or Monday when tomorrow is Saturday or Sunday (an ISO date). */
export function nextWeekday(from = new Date()): string {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate() + 1));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/** Whether a found business is already a contact, archived ones included (a turned down clinic isn't added again). */
export async function knownContact(accountId: string, f: { phone: string; website: string; company: string; address: string; email: string | null }): Promise<boolean> {
  await schema();
  const digits = f.phone.replace(/[^0-9]/g, "").slice(-10);
  const host = (() => {
    try {
      return f.website ? new URL(f.website).hostname.toLowerCase().replace(/^www\./, "") : "";
    } catch {
      return "";
    }
  })();
  const email = (f.email ?? "").trim().toLowerCase();
  // Each way of matching on its own, so each uses its index.
  const [hit] = await sql`
    (SELECT 1 FROM insights_crm_contacts WHERE ${email} <> '' AND account_id = ${accountId} AND email <> '' AND email = ${email} LIMIT 1)
    UNION ALL
    (SELECT 1 FROM insights_crm_contacts WHERE length(${digits}) >= 7 AND account_id = ${accountId} AND phone <> ''
      AND right(regexp_replace(phone, '[^0-9]', '', 'g'), 10) = ${digits} LIMIT 1)
    UNION ALL
    (SELECT 1 FROM insights_crm_contacts WHERE ${host} <> '' AND account_id = ${accountId} AND website <> ''
      AND lower(regexp_replace(regexp_replace(website, '^https?://(www[.])?', ''), '[/?#].*$', '')) = ${host} LIMIT 1)
    UNION ALL
    (SELECT 1 FROM insights_crm_contacts WHERE ${f.company} <> '' AND ${f.address} <> '' AND account_id = ${accountId} AND company <> ''
      AND lower(company) = lower(${f.company}) AND lower(address) = lower(${f.address}) LIMIT 1)
    LIMIT 1`;
  return Boolean(hit);
}

/** The pipeline in plain facts for the Strategist: what the owner's sales work looks like this month. */
export async function crmFacts(accountId: string): Promise<string[]> {
  await schema();
  const [counts, recent] = await Promise.all([
    sql`SELECT stage, count(*) AS n FROM insights_crm_contacts WHERE account_id = ${accountId} AND NOT archived GROUP BY stage`,
    sql`SELECT
        (SELECT count(*) FROM insights_crm_activities WHERE account_id = ${accountId} AND kind = 'email' AND at > now() - interval '7 days') AS emails,
        (SELECT count(*) FROM insights_crm_activities WHERE account_id = ${accountId} AND kind = 'reply' AND at > now() - interval '30 days') AS replies,
        (SELECT count(*) FROM insights_crm_activities WHERE account_id = ${accountId} AND kind IN ('call', 'meeting') AND at > now() - interval '30 days') AS calls,
        (SELECT count(*) FROM insights_crm_activities WHERE account_id = ${accountId} AND kind = 'stage' AND lower(subject) = 'moved to won' AND at > now() - interval '30 days') AS won,
        (SELECT count(*) FROM insights_crm_contacts WHERE account_id = ${accountId} AND NOT archived AND draft ? 'subject') AS drafts`,
  ]);
  if (!counts.length) return [];
  const r = recent[0] ?? {};
  const stages = await readStages(accountId);
  const by = new Map(counts.map((c) => [String(c.stage), Number(c.n)]));
  return [
    `CRM pipeline (the owner's sales outreach): ${stages.map((s) => `${s} ${by.get(s) ?? 0}`).join(", ")}.`,
    `CRM last 7 days: ${Number(r.emails ?? 0)} emails sent; last 30 days: ${Number(r.replies ?? 0)} replies, ${Number(r.calls ?? 0)} calls or meetings, ${Number(r.won ?? 0)} deals won; ${Number(r.drafts ?? 0)} emails written and waiting for the owner's Send.`,
  ];
}

// ---------- follow ups the CRM adds by itself, and the daily to do email ----------

export interface CrmSettings {
  /** Days after an email with no reply logged before a follow up task is added; 0 turns it off. */
  followUpDays: number;
  /** A morning email with what is due today and late. */
  dailyEmail: boolean;
  /** When follow ups started for this site: only emails sent after it get one, so nothing old floods in. */
  since: string;
  /** Emails are written for new contacts and for follow ups, waiting for the owner's Send click. */
  autoDraft: boolean;
  /** The owner's own words about what they offer, added to every first email word for word. */
  offer: string;
  /** A page to point to, like a wholesale page. */
  link: string;
  /** How the owner signs off, like "Jimmy, Peremis". */
  signoff: string;
  /** The Prospect finder: finds businesses the owner sells to on Google Maps and adds them as new contacts. */
  finder: FinderSettings;
  /** A template the owner wrote for first emails, used word for word (names filled in); "" lets the AI write them. */
  firstTemplate: string;
  /** The groups the owner works contacts in, like Chiropractors or Naturopaths. */
  segments: string[];
  /** The owner's products and the kinds of business each fits, for the product to pitch to each contact. */
  products: PitchProduct[];
}

/** What a contact is, for matching products to it. */
export const pitchText = (c: Pick<Contact, "kind" | "segment" | "company">) => `${c.kind} ${c.segment} ${c.company}`;

/** Segment names from whatever was saved or sent: one per line, short, no repeats, at most 12. */
export function cleanSegments(input: unknown): string[] {
  const list = Array.isArray(input) ? input : String(input ?? "").split("\n");
  const out: string[] = [];
  for (const x of list) {
    const v = cut(String(x ?? "").replace(/[\r\n]+/g, " "), 40);
    if (v && !out.some((o) => o.toLowerCase() === v.toLowerCase())) out.push(v);
  }
  return out.slice(0, 12);
}

/**
 * The segment a business belongs in from what it is (its listing category, type or name): the segment whose words
 * all appear in it, by their first six letters, so "Chiropractors" matches "Chiropractic clinic" and "Functional
 * medicine" needs both words. Short and generic words ("only", "the", "and") are ignored. "" when none fits. Pure.
 */
export function guessSegment(text: string, segments: string[]): string {
  const t = text.toLowerCase();
  if (!t.trim()) return "";
  for (const seg of segments) {
    const words = seg.toLowerCase().split(/[^a-z]+/).filter((w) => w.length >= 4 && !["only", "with", "from", "that", "this", "your"].includes(w));
    if (words.length && words.every((w) => t.includes(w.slice(0, 6)))) return seg;
  }
  return "";
}

export interface FinderSettings {
  on: boolean;
  /** What kinds of businesses, in the owner's words, like "chiropractor". */
  kinds: string[];
  /** Where, like "Dallas, TX". */
  places: string[];
  /** New contacts a week at most. */
  perWeek: number;
}

/** The finder's settings from whatever was saved or sent; off and empty when nothing usable is there. */
export function cleanFinder(input: unknown): FinderSettings {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const list = (v: unknown) =>
    [...new Set((Array.isArray(v) ? v : String(v ?? "").split(/[;\n]/)).map((x) => cut(x, 60)).filter((x) => x.length >= 3))].slice(0, 8);
  const n = Number(b.perWeek);
  return { on: b.on === true, kinds: list(b.kinds), places: list(b.places), perWeek: Number.isInteger(n) && n >= 5 && n <= 100 ? n : 25 };
}
const settingsKey = (accountId: string) => `crm_settings:${accountId}`;

export async function readCrmSettings(accountId: string): Promise<CrmSettings> {
  await schema();
  const [row] = await sql`SELECT value FROM insights_settings WHERE key = ${settingsKey(accountId)}`;
  const v = (() => { try { return row?.value ? JSON.parse(row.value) : {}; } catch { return {}; } })() as Partial<CrmSettings>;
  const days = Number(v.followUpDays);
  const out: CrmSettings = {
    followUpDays: Number.isInteger(days) && days >= 0 && days <= 60 ? days : 5,
    dailyEmail: v.dailyEmail !== false,
    since: typeof v.since === "string" && !Number.isNaN(Date.parse(v.since)) ? v.since : new Date().toISOString(),
    autoDraft: v.autoDraft !== false,
    offer: typeof v.offer === "string" ? v.offer.slice(0, 1500) : "",
    link: typeof v.link === "string" && /^https:\/\/\S+$/.test(v.link) ? v.link.slice(0, 300) : "",
    signoff: typeof v.signoff === "string" ? v.signoff.slice(0, 120) : "",
    finder: cleanFinder(v.finder),
    firstTemplate: typeof v.firstTemplate === "string" && ID.test(v.firstTemplate) ? v.firstTemplate : "",
    segments: cleanSegments(v.segments),
    products: cleanProducts(v.products),
  };
  if (!v.since) {
    await sql`INSERT INTO insights_settings (key, value) VALUES (${settingsKey(accountId)}, ${JSON.stringify(out)})
      ON CONFLICT (key) DO NOTHING`;
    const [again] = await sql`SELECT value FROM insights_settings WHERE key = ${settingsKey(accountId)}`;
    try {
      const saved = JSON.parse(again?.value ?? "{}") as Partial<CrmSettings>;
      if (typeof saved.since === "string") out.since = saved.since;
    } catch {
      /* keep the fresh date */
    }
  }
  return out;
}

export async function saveCrmSettings(accountId: string, input: unknown): Promise<CrmSettings> {
  const b = (input ?? {}) as Record<string, unknown>;
  const days = Number(b.followUpDays);
  if (!Number.isInteger(days) || days < 0 || days > 60) throw new Error("Pick between 0 and 60 days.");
  const cur = await readCrmSettings(accountId);
  const link = cut(b.link ?? cur.link, 300);
  if (link && !/^https:\/\/\S+$/.test(link)) throw new Error("The link must start with https://");
  const value: CrmSettings = {
    followUpDays: days,
    dailyEmail: b.dailyEmail !== false,
    since: cur.since,
    autoDraft: b.autoDraft === undefined ? cur.autoDraft : b.autoDraft !== false,
    offer: b.offer === undefined ? cur.offer : cut(b.offer, 1500),
    link,
    signoff: b.signoff === undefined ? cur.signoff : cut(b.signoff, 120),
    finder: b.finder === undefined ? cur.finder : cleanFinder(b.finder),
    firstTemplate: b.firstTemplate === undefined ? cur.firstTemplate : typeof b.firstTemplate === "string" && ID.test(b.firstTemplate) ? b.firstTemplate : "",
    segments: b.segments === undefined ? cur.segments : cleanSegments(b.segments),
    products: b.products === undefined ? cur.products : cleanProducts(b.products),
  };
  if (value.firstTemplate) {
    const [t] = await sql`SELECT subject, body FROM insights_crm_templates WHERE id = ${value.firstTemplate} AND account_id = ${accountId}`;
    if (!t) throw new Error("That template isn't here anymore. Pick another one for first emails.");
    const problem = await templateProblem(accountId, t.subject ?? "", t.body ?? "");
    if (problem) throw new Error(problem);
  }
  const redo = value.firstTemplate !== cur.firstTemplate;
  if (value.finder.on && (!value.finder.kinds.length || !value.finder.places.length)) throw new Error("Write what kinds of businesses to find and where, or turn the finder off.");
  const asked = Number((b.finder as Record<string, unknown> | undefined)?.perWeek);
  if (b.finder !== undefined && value.finder.on && !(Number.isInteger(asked) && asked >= 5 && asked <= 100)) throw new Error("Pick between 5 and 100 new businesses a week.");
  await sql`INSERT INTO insights_settings (key, value) VALUES (${settingsKey(accountId)}, ${JSON.stringify(value)})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
  // The finder turned off or given new kinds or places: what it asked of the owner no longer applies.
  const same = JSON.stringify([cur.finder.kinds, cur.finder.places]) === JSON.stringify([value.finder.kinds, value.finder.places]);
  if (!value.finder.on || !same) for (const ref of ["dry", "limit", "key"]) await closeNeed(accountId, "Prospect finder", ref);
  // A segment renamed in its place takes its contacts and template along; a removed one frees its template.
  if (cur.segments.length === value.segments.length) {
    for (let i = 0; i < cur.segments.length; i++) {
      const [from, to] = [cur.segments[i], value.segments[i]];
      if (from !== to && !value.segments.includes(from) && !cur.segments.includes(to)) {
        await sql`UPDATE insights_crm_contacts SET segment = ${to} WHERE account_id = ${accountId} AND segment = ${from}`;
        await sql`UPDATE insights_crm_templates SET segment = ${to} WHERE account_id = ${accountId} AND segment = ${from}`;
      }
    }
  }
  const gone = cur.segments.filter((x) => !value.segments.includes(x));
  if (gone.length) await sql`UPDATE insights_crm_templates SET segment = '' WHERE account_id = ${accountId} AND segment = ANY(string_to_array(${gone.join(String.fromCharCode(31))}, chr(31)))`;
  if (redo || gone.length) await redoIntroDrafts(accountId);
  return value;
}

/**
 * Adds the follow up tasks that are due: an email with no reply, call or meeting logged after it for `days` days, and
 * a consignment count whose date has come. Each is added once (its key), on open deals only. Returns how many.
 */
export async function addDueFollowUps(accountId: string): Promise<number> {
  await schema();
  const { followUpDays, since } = await readCrmSettings(accountId);
  let added = 0;
  if (followUpDays > 0) {
    const rows = await sql`INSERT INTO insights_crm_activities (account_id, contact_id, kind, subject, body, due, auto_key)
      SELECT e.account_id, e.contact_id, 'task', left('Follow up: no reply yet to ' || coalesce(nullif(e.subject, ''), 'your email'), 300),
        'Added by the CRM: nothing was logged from them since this email. Mark it done once you follow up, or log their reply.',
        current_date, 'noreply:' || e.id
      FROM insights_crm_activities e
      JOIN insights_crm_contacts c ON c.id = e.contact_id AND NOT c.archived AND lower(c.stage) NOT IN ('won', 'client', 'lost')
      WHERE e.account_id = ${accountId} AND e.kind = 'email' AND e.at < now() - make_interval(days => ${followUpDays}::int)
        AND e.at > now() - interval '60 days' AND e.at > ${since}::timestamptz
        AND NOT EXISTS (SELECT 1 FROM insights_crm_activities x WHERE x.contact_id = e.contact_id AND x.at > e.at
          AND x.kind IN ('reply', 'call', 'meeting', 'email', 'lead', 'stock'))
      ORDER BY e.at LIMIT 25
      ON CONFLICT (account_id, auto_key) WHERE auto_key IS NOT NULL DO NOTHING
      RETURNING id`;
    added += rows.length;
  }
  const counts = await sql`INSERT INTO insights_crm_activities (account_id, contact_id, kind, subject, body, due, auto_key)
    SELECT s.account_id, s.contact_id, 'task', left('Count the shelf: ' || s.product, 300),
      'Added by the CRM: the consignment count is due. Open the contact and click Count.', s.next_count, 'count:' || s.id || ':' || s.next_count
    FROM insights_crm_stock s JOIN insights_crm_contacts c ON c.id = s.contact_id AND NOT c.archived
    WHERE s.account_id = ${accountId} AND NOT s.closed AND s.next_count <= current_date + 1
    ON CONFLICT (account_id, auto_key) WHERE auto_key IS NOT NULL DO NOTHING
    RETURNING id`;
  return added + counts.length;
}

/** Accounts whose CRM upkeep is due (about hourly), the longest waiting first. */
export async function accountsDueForCrm(limit = 10): Promise<string[]> {
  await schema();
  // Each account with contacts, read by jumping through the account index (quick even with millions of contacts).
  const rows = await sql`WITH RECURSIVE a AS (
      SELECT min(account_id) AS id FROM insights_crm_contacts
      UNION ALL
      SELECT (SELECT min(account_id) FROM insights_crm_contacts WHERE account_id > a.id) FROM a WHERE a.id IS NOT NULL)
    SELECT a.id AS account_id FROM a
    LEFT JOIN insights_settings s ON s.key = 'crm_upkeep:' || a.id
    WHERE a.id IS NOT NULL AND (s.updated_at IS NULL OR s.updated_at < now() - interval '50 minutes')
    ORDER BY s.updated_at NULLS FIRST LIMIT ${limit}`;
  return rows.map((r) => String(r.account_id));
}

export async function markCrmUpkeep(accountId: string): Promise<void> {
  await sql`INSERT INTO insights_settings (key, value) VALUES (${`crm_upkeep:${accountId}`}, ${new Date().toISOString()})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

/** The daily to do email's text: tasks due today or late, oldest first; null when nothing is due. */
export function digestText(items: { subject: string; due: string | null; who: string }[], todayIso: string): string | null {
  const due = items.filter((i) => i.due && i.due <= todayIso);
  if (!due.length) return null;
  const nice = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const lines = due.map((i) => `${i.due! < todayIso ? `Late, since ${nice(i.due!)}` : "Today"}: ${i.subject} for ${i.who}`);
  return [`You have ${due.length} thing${due.length > 1 ? "s" : ""} to do in your CRM today.`, "", ...lines, "", "Open DashPatrol and click CRM, then To do."].join("\n");
}

/** What the daily email lists, and whether it already went out today. */
export async function digestFor(accountId: string): Promise<{ text: string | null; sentToday: boolean }> {
  await schema();
  const [sent] = await sql`SELECT value FROM insights_settings WHERE key = ${`crm_digest:${accountId}`}`;
  const todayIso = new Date().toISOString().slice(0, 10);
  if (sent?.value === todayIso) return { text: null, sentToday: true };
  const rows = await sql`SELECT a.subject, a.due, coalesce(nullif(c.name, ''), nullif(c.company, ''), c.email) AS who
    FROM insights_crm_activities a JOIN insights_crm_contacts c ON c.id = a.contact_id AND NOT c.archived
    WHERE a.account_id = ${accountId} AND a.kind = 'task' AND NOT a.done AND a.due <= current_date ORDER BY a.due LIMIT 50`;
  return { text: digestText(rows.map((r) => ({ subject: r.subject ?? "", due: r.due ? String(r.due).slice(0, 10) : null, who: r.who ?? "" })), todayIso), sentToday: false };
}

export async function markDigest(accountId: string): Promise<void> {
  const todayIso = new Date().toISOString().slice(0, 10);
  await sql`INSERT INTO insights_settings (key, value) VALUES (${`crm_digest:${accountId}`}, ${todayIso})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`;
}

// ---------- consignment: stock left with a contact, counted and settled ----------

export interface StockLine {
  id: string;
  contactId: string;
  product: string;
  onShelf: number;
  price: number;
  everyDays: number;
  placedAt: string;
  nextCount: string | null;
  closed: boolean;
  counts: { id: string; countedAt: string; expected: number; counted: number; sold: number; restocked: number; owed: number; paid: boolean; paidAt: string | null }[];
}

const whole = (v: unknown, max = 100_000) => {
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= max ? n : null;
};
const cents = (n: number) => Math.round(n * 100) / 100;

/** Leaves stock with a contact: how many, what each sold one is owed, and how often to count. */
export async function addStock(accountId: string, contactId: unknown, input: unknown): Promise<void> {
  await schema();
  const cid = await owned(accountId, contactId);
  if (!cid) throw new Error("That contact isn't here anymore.");
  const b = (input ?? {}) as Record<string, unknown>;
  const product = cut(b.product, 120);
  const qty = whole(b.qty);
  const price = Number(String(b.price ?? "").replace(/[$,\s]/g, ""));
  const every = whole(b.everyDays ?? 30, 365);
  if (!product) throw new Error("Name the product.");
  if (!qty) throw new Error("Put how many were left, at least 1.");
  if (!Number.isFinite(price) || price < 0 || price > 100_000) throw new Error("Put what each sold one is owed, like 17.49.");
  if (!every) throw new Error("Put how many days between counts, like 30.");
  await sql`INSERT INTO insights_crm_stock (account_id, contact_id, product, on_shelf, price, every_days, next_count)
    VALUES (${accountId}, ${cid}, ${product}, ${qty}, ${cents(price)}, ${every}, current_date + ${every}::int)`;
  await log(accountId, cid, "stock", `Left ${qty} of ${product}`, `${money(price)} owed for each one sold. Count every ${every} days.`);
  await sql`UPDATE insights_crm_contacts SET updated_at = now() WHERE id = ${cid}`;
}

const money = (n: number) => `$${n.toFixed(2)}`;

/** What one count works out to: sold since the last count, and what is owed for them. */
export function countMath(onShelf: number, counted: number, price: number): { sold: number; owed: number } | null {
  if (counted > onShelf) return null;
  const sold = onShelf - counted;
  return { sold, owed: cents(sold * price) };
}

/** Records a shelf count: what sold since last time and what is owed, then any restock, and sets the next count. */
export async function countStock(accountId: string, stockId: unknown, input: unknown): Promise<void> {
  await schema();
  if (typeof stockId !== "string" || !ID.test(stockId)) throw new Error("That stock isn't here anymore.");
  const [s] = await sql`SELECT * FROM insights_crm_stock WHERE id = ${stockId} AND account_id = ${accountId} AND NOT closed`;
  if (!s) throw new Error("That stock isn't here anymore.");
  const b = (input ?? {}) as Record<string, unknown>;
  const counted = whole(b.counted);
  const restock = b.restock === undefined || b.restock === "" ? 0 : whole(b.restock);
  if (counted === null) throw new Error("Put how many are still on the shelf.");
  if (restock === null) throw new Error("Put how many you added as a whole number, or leave it empty.");
  const onShelf = Number(s.on_shelf);
  const m = countMath(onShelf, counted, Number(s.price));
  if (!m) throw new Error(`There should be at most ${onShelf} on the shelf. Check the count.`);
  // The shelf only changes if nobody counted it in the meantime, so a double click never doubles what is owed.
  const [claimed] = await sql`UPDATE insights_crm_stock SET on_shelf = ${counted + restock}, next_count = current_date + every_days
    WHERE id = ${stockId} AND account_id = ${accountId} AND on_shelf = ${onShelf} AND NOT closed RETURNING id`;
  if (!claimed) throw new Error("This shelf was just counted. Open the contact again to see it.");
  await sql`INSERT INTO insights_crm_counts (account_id, stock_id, expected, counted, sold, restocked, owed)
    VALUES (${accountId}, ${stockId}, ${onShelf}, ${counted}, ${m.sold}, ${restock}, ${m.owed})`;
  await log(
    accountId,
    String(s.contact_id),
    "stock",
    `Count: ${m.sold} of ${s.product} sold, ${money(m.owed)} owed`,
    `${counted} still on the shelf${restock ? `, ${restock} added, ${counted + restock} there now` : ""}.`,
  );
  // The count task for this date is done.
  await sql`UPDATE insights_crm_activities SET done = true WHERE account_id = ${accountId} AND kind = 'task' AND auto_key LIKE ${`count:${stockId}:%`} AND NOT done`;
  await sql`UPDATE insights_crm_contacts SET last_contact_at = now(), updated_at = now() WHERE id = ${s.contact_id}`;
}

/** Marks what a count owed as paid (or not). */
export async function setCountPaid(accountId: string, countId: unknown, paid: boolean): Promise<void> {
  await schema();
  if (typeof countId !== "string" || !ID.test(countId)) throw new Error("That count isn't here anymore.");
  const [row] = await sql`UPDATE insights_crm_counts SET paid = ${paid}, paid_at = CASE WHEN ${paid} THEN current_date ELSE NULL END
    WHERE id = ${countId} AND account_id = ${accountId} RETURNING stock_id, owed`;
  if (!row) throw new Error("That count isn't here anymore.");
  const [s] = await sql`SELECT contact_id, product FROM insights_crm_stock WHERE id = ${row.stock_id} AND account_id = ${accountId}`;
  if (s && paid) await log(accountId, String(s.contact_id), "stock", `Paid ${money(Number(row.owed))} for ${s.product}`);
}

/** Ends a consignment (bottles picked up or the clinic stopped). Its history stays. */
export async function closeStock(accountId: string, stockId: unknown): Promise<void> {
  await schema();
  if (typeof stockId !== "string" || !ID.test(stockId)) throw new Error("That stock isn't here anymore.");
  const [s] = await sql`UPDATE insights_crm_stock SET closed = true WHERE id = ${stockId} AND account_id = ${accountId} RETURNING contact_id, product, on_shelf`;
  if (!s) throw new Error("That stock isn't here anymore.");
  await sql`UPDATE insights_crm_activities SET done = true WHERE account_id = ${accountId} AND kind = 'task' AND auto_key LIKE ${`count:${stockId}:%`} AND NOT done`;
  await log(accountId, String(s.contact_id), "stock", `Ended consignment of ${s.product}`, `${s.on_shelf} were on the shelf when it ended.`);
}

/** One contact's stock lines with their counts, newest first. */
export async function stockFor(accountId: string, contactId: string): Promise<StockLine[]> {
  await schema();
  const lines = await sql`SELECT * FROM insights_crm_stock WHERE account_id = ${accountId} AND contact_id = ${contactId} ORDER BY closed, placed_at DESC`;
  if (!lines.length) return [];
  const counts = await sql`SELECT * FROM insights_crm_counts WHERE account_id = ${accountId}
    AND stock_id = ANY(string_to_array(${lines.map((l) => String(l.id)).join(",")}, ',')::bigint[]) ORDER BY counted_at DESC, id DESC`;
  const yes = (v: unknown) => v === "t" || v === "true" || v === true;
  return lines.map((l) => ({
    id: String(l.id),
    contactId: String(l.contact_id),
    product: l.product ?? "",
    onShelf: Number(l.on_shelf),
    price: Number(l.price),
    everyDays: Number(l.every_days),
    placedAt: String(l.placed_at).slice(0, 10),
    nextCount: l.next_count ? String(l.next_count).slice(0, 10) : null,
    closed: yes(l.closed),
    counts: counts
      .filter((c) => String(c.stock_id) === String(l.id))
      .map((c) => ({
        id: String(c.id),
        countedAt: String(c.counted_at).slice(0, 10),
        expected: Number(c.expected),
        counted: Number(c.counted),
        sold: Number(c.sold),
        restocked: Number(c.restocked),
        owed: Number(c.owed),
        paid: yes(c.paid),
        paidAt: c.paid_at ? String(c.paid_at).slice(0, 10) : null,
      })),
  }));
}

/** Across the account: stock out with contacts, what is owed and not paid yet, and counts coming up. */
export async function stockSummary(accountId: string): Promise<{ onShelf: number; owed: number; dueSoon: number; places: number }> {
  await schema();
  const [s] = await sql`SELECT coalesce(sum(s.on_shelf), 0)::int AS on_shelf, count(DISTINCT s.contact_id)::int AS places,
      count(*) FILTER (WHERE s.next_count <= current_date + 7)::int AS due_soon
    FROM insights_crm_stock s JOIN insights_crm_contacts c ON c.id = s.contact_id AND NOT c.archived
    WHERE s.account_id = ${accountId} AND NOT s.closed`;
  const [o] = await sql`SELECT coalesce(sum(owed), 0) AS owed FROM insights_crm_counts WHERE account_id = ${accountId} AND NOT paid`;
  return { onShelf: Number(s?.on_shelf ?? 0), owed: Number(o?.owed ?? 0), dueSoon: Number(s?.due_soon ?? 0), places: Number(s?.places ?? 0) };
}

// ---------- what a contact bought in the store ----------

export interface ContactOrders {
  count: number;
  total: number;
  currency: string;
  last: string | null;
  recent: { name: string; at: string; total: number; status: string }[];
  /** True when there were more orders than were read. */
  more: boolean;
}

/** Sums a contact's paid store orders, at their current totals (what is left after refunds of items). */
const PAID = new Set(["PAID", "PARTIALLY_PAID", "PARTIALLY_REFUNDED"]);

export function sumOrders(nodes: { name: string; email?: string | null; createdAt: string; cancelledAt: string | null; displayFinancialStatus: string | null; net: string; currency: string }[], more: boolean): ContactOrders {
  // Only orders that were paid count; pending, voided, expired and cancelled ones are not money in.
  const kept = nodes.filter((n) => !n.cancelledAt && PAID.has(String(n.displayFinancialStatus ?? "").toUpperCase()));
  return {
    count: kept.length,
    total: cents(kept.reduce((s, n) => s + (Number(n.net) || 0), 0)),
    currency: kept[0]?.currency ?? "USD",
    last: kept[0]?.createdAt ?? null,
    recent: kept.slice(0, 5).map((n) => ({ name: n.name, at: n.createdAt, total: Number(n.net) || 0, status: (n.displayFinancialStatus ?? "").replace(/_/g, " ").toLowerCase() })),
    more,
  };
}

/** The contact's orders in a connected Shopify store, matched by email; null without a store or an email. */
export async function contactOrders(store: StoreAccess | null, email: string): Promise<ContactOrders | "access" | null> {
  if (!store || !EMAIL.test(email)) return null;
  try {
    const d = await shopifyGql<{ orders: { pageInfo: { hasNextPage: boolean }; nodes: { name: string; email: string | null; createdAt: string; cancelledAt: string | null; displayFinancialStatus: string | null; currentTotalPriceSet: { shopMoney: { amount: string; currencyCode: string } } }[] } }>(
      store,
      `query($q: String!) { orders(first: 50, query: $q, sortKey: CREATED_AT, reverse: true) { pageInfo { hasNextPage }
        nodes { name email createdAt cancelledAt displayFinancialStatus currentTotalPriceSet { shopMoney { amount currencyCode } } } } }`,
      { q: `email:"${email}"` },
    );
    // Shopify's search isn't an exact match: only orders with exactly this email count.
    return sumOrders(
      d.orders.nodes.filter((n) => n.email?.toLowerCase() === email.toLowerCase()).map((n) => ({ ...n, net: n.currentTotalPriceSet.shopMoney.amount, currency: n.currentTotalPriceSet.shopMoney.currencyCode })),
      d.orders.pageInfo.hasNextPage,
    );
  } catch (e) {
    if (/access denied|read_orders|scope|not approved|protected customer data/i.test(String((e as Error)?.message ?? e))) return "access";
    throw e;
  }
}

// ---------- emails written for the owner, waiting for their Send click ----------

export interface EmailDraft {
  subject: string;
  body: string;
  kind: "intro" | "followup";
  /** "ai": a second AI checked it; "owner": no second AI was free, so the owner is the check; "template": the owner's own template. */
  checked: "ai" | "owner" | "template";
  at: string;
}

/** "Hi Dr. Hamer," for "Dr. Brown M. Hamer III, DC"; "Hi Ana," for "Ana Lopez"; "Hello," with no name. */
export function greetingFor(name: string): string {
  const n = addressName(name);
  return n ? `Hi ${n},` : "Hello,";
}

/** The city from an address written "street, city" or "street, city, state zip". */
export function cityOf(address: string): string {
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return "";
  const last = parts.at(-1)!;
  // "TX 75201" or "TX" is a state; the city is the part before it.
  return /^[A-Z]{2}(\s+\d{5})?$/.test(last) && parts.length > 2 ? parts.at(-2)! : /^(ste|suite|#|unit)/i.test(last) ? "" : last;
}

/** The whole email: greeting, the AI's checked opening, the owner's own offer word for word, the link and sign off. */
export function composeDraft(p: { name: string; opening: string; offer: string; link: string; signoff: string; brand: string | null }): string {
  return [
    greetingFor(p.name),
    "",
    p.opening.trim(),
    ...(p.offer.trim() ? ["", p.offer.trim()] : []),
    ...(p.link ? ["", `More here: ${p.link}`] : []),
    "",
    "Thank you,",
    p.signoff.trim() || p.brand || "",
  ].join("\n").trim();
}

/**
 * Writes one email for a contact (a first email, or a follow up when no reply came), checks it with the claim guard
 * and a second AI from another provider, and keeps it on the contact for the owner to read and send. Nothing is sent.
 */
export async function draftEmail(accountId: string, contactId: string, kind: "intro" | "followup", lastSubject: string | null = null): Promise<string> {
  await schema();
  const [c] = await sql`SELECT * FROM insights_crm_contacts WHERE id = ${contactId} AND account_id = ${accountId} AND NOT archived`;
  if (!c) throw new Error("That contact isn't here anymore.");
  if (!c.email) throw new Error("This contact has no email.");
  const settings = await readCrmSettings(accountId);
  const profile = await readProfile(accountId);
  const health = healthRulesApply(profile);
  // The owner's own first email template, word for word with the names filled in: the owner's words, read before Send.
  // A segment's own first email comes before the main one.
  const [segT] = kind === "intro" && c.segment
    ? await sql`SELECT subject, body FROM insights_crm_templates WHERE account_id = ${accountId} AND segment = ${c.segment} ORDER BY id DESC LIMIT 1`
    : [];
  if (kind === "intro" && (segT || settings.firstTemplate)) {
    const [t] = segT ? [segT] : await sql`SELECT subject, body FROM insights_crm_templates WHERE id = ${settings.firstTemplate} AND account_id = ${accountId}`;
    if (t) {
      const who = { name: String(c.name ?? ""), company: String(c.company ?? "") };
      // {product} is the product that fits this practice best, from the owner's product list.
      const product = matchProducts(pitchText({ kind: String(c.kind ?? ""), segment: String(c.segment ?? ""), company: who.company }), settings.products, 1)[0]?.name ?? "";
      const filled = { subject: fillTemplate(t.subject ?? "", who, profile.brandName ?? "", product), body: fillTemplate(t.body ?? "", who, profile.brandName ?? "", product) };
      const problem = claimProblem(`${filled.subject}\n${filled.body}`, health);
      if (problem) throw new Error(`Your first email template needs a change first. ${problem}`);
      if (!filled.subject.trim() || !filled.body.trim()) throw new Error("Your first email template needs a subject and a message.");
      const draft: EmailDraft = { subject: filled.subject.slice(0, 300), body: filled.body, kind, checked: "template", at: new Date().toISOString() };
      await sql`UPDATE insights_crm_contacts SET draft = ${JSON.stringify(draft)}::jsonb, updated_at = now() WHERE id = ${contactId} AND account_id = ${accountId}`;
      return draft.subject;
    }
  }
  const offer = settings.offer || profile.about?.offer?.trim() || "";
  if (!offer) throw new Error("Write what your first email offers under CRM Settings first.");
  const offerProblem = claimProblem(offer, health);
  if (offerProblem) throw new Error(`Your offer text needs a change first. ${offerProblem}`);
  const base = aiProvider(await readPlatformSettings());
  if (!base) throw new Error("An AI key is needed to write emails.");
  const ai = { ...base, site: siteBrief(profile) };
  const raw = await writeContactIntro(ai, {
    company: c.company ?? "",
    kind: c.kind ?? "",
    city: cityOf(c.address ?? ""),
    offer,
    brand: profile.brandName,
    site: profile.siteDomain ?? "this site",
    health,
    followUp: kind === "followup" ? lastSubject || "my last email" : null,
  });
  const keep = [profile.brandName, profile.siteDomain, c.company, cityOf(c.address ?? "")].filter((x): x is string => Boolean(x && x.trim()));
  const opening = cleanPost(raw.opening, keep, 600, health);
  const subject = noDashes(raw.subject.replace(/["\n]/g, " ").trim()).slice(0, 90);
  if (opening.problem || !subject) throw new Error(`The email didn't pass the checks: ${opening.problem ?? "no subject."}`);
  const body = composeDraft({ name: c.name ?? "", opening: opening.text, offer, link: settings.link, signoff: settings.signoff, brand: profile.brandName });
  const verdict = await secondCheck(ai, {
    what: kind === "intro" ? "a first email from a business owner to a business they want to work with" : "a polite follow up email from a business owner",
    source: `About the recipient: ${[c.company, c.kind, cityOf(c.address ?? "")].filter(Boolean).join(", ")}\nWhat the owner offers (their own words): ${offer}`,
    text: `${subject}\n\n${body}`,
    health,
  });
  if (verdict && !verdict.ok) throw new Error(`The second AI turned it down: ${verdict.why || "no reason given."}`);
  const draft: EmailDraft = { subject, body, kind, checked: verdict ? "ai" : "owner", at: new Date().toISOString() };
  await sql`UPDATE insights_crm_contacts SET draft = ${JSON.stringify(draft)}::jsonb, updated_at = now() WHERE id = ${contactId} AND account_id = ${accountId}`;
  return subject;
}

/** Throws away a contact's waiting email. */
export async function discardDraft(accountId: string, contactId: unknown): Promise<void> {
  await schema();
  const cid = await owned(accountId, contactId);
  if (!cid) throw new Error("That contact isn't here anymore.");
  // Remembered as thrown away, so the hourly run doesn't write it again; "Write an email for me" still can.
  await sql`UPDATE insights_crm_contacts SET draft = ${JSON.stringify({ discarded: true, at: new Date().toISOString() })}::jsonb, updated_at = now() WHERE id = ${cid}`;
}

/**
 * Writes the emails that are due, up to `max`: a first email for contacts with an email in the first stage who were
 * never emailed, and a follow up for contacts with an open "no reply yet" task. Contacts without an email are skipped.
 */
export async function draftDueEmails(accountId: string, max = 5, deadline = Date.now() + 120_000): Promise<{ written: number; failed: string[]; waiting: string | null }> {
  await schema();
  const settings = await readCrmSettings(accountId);
  const out = { written: 0, failed: [] as string[], waiting: null as string | null };
  if (!settings.autoDraft) return out;
  // Nothing is written by itself until the owner's offer, an AI key and a second AI to check are all there; the
  // page says what is missing instead of the status board turning red for a site that never set this up.
  // With the owner's own first email template, first emails need no AI; follow ups still do.
  const profile = await readProfile(accountId);
  const base = aiProvider(await readPlatformSettings());
  const aiWaiting = !(settings.offer || profile.about?.offer?.trim())
    ? "Write what your first email offers under CRM Settings, and emails are written for you."
    : !base
      ? "An AI key is needed in Platform keys before emails can be written."
      : !hasSecondAi(base)
        ? "A second AI from another provider is needed to check each email before it is written for you."
        : null;
  // Segments with their own first email template are written without AI too.
  const segs = (await sql`SELECT segment FROM insights_crm_templates WHERE account_id = ${accountId} AND segment <> ''`).map((r) => String(r.segment));
  if (aiWaiting && !settings.firstTemplate && !segs.length) return { ...out, waiting: aiWaiting };
  const onlyTemplated = Boolean(aiWaiting && !settings.firstTemplate);
  const stages = await readStages(accountId);
  // Waiting to be written: no draft yet, or one that failed three days ago (a thrown away one is left alone).
  const intros = await sql`SELECT id FROM insights_crm_contacts c WHERE c.account_id = ${accountId} AND NOT c.archived AND c.email <> ''
      AND (c.draft IS NULL OR (c.draft ? 'failed' AND (c.draft->>'at')::timestamptz < now() - interval '3 days'))
      AND c.stage = ${stages[0]}
      AND (${onlyTemplated ? "1" : "0"} = '0' OR c.segment = ANY(string_to_array(${segs.join("\n")}, chr(10))))
      AND NOT EXISTS (SELECT 1 FROM insights_crm_activities a WHERE a.contact_id = c.id AND a.kind IN ('email', 'reply', 'call', 'meeting'))
    ORDER BY c.created_at LIMIT ${max}`;
  const follows = aiWaiting ? [] : await sql`SELECT DISTINCT ON (c.id) c.id, e.subject FROM insights_crm_activities t
      JOIN insights_crm_contacts c ON c.id = t.contact_id AND NOT c.archived AND c.email <> ''
        AND (c.draft IS NULL OR (c.draft ? 'failed' AND (c.draft->>'at')::timestamptz < now() - interval '3 days'))
      JOIN insights_crm_activities e ON e.id = CASE WHEN t.auto_key ~ '^noreply:[0-9]+$' THEN substring(t.auto_key from 9)::bigint END
    WHERE t.account_id = ${accountId} AND t.kind = 'task' AND NOT t.done AND t.auto_key LIKE 'noreply:%'
    ORDER BY c.id, t.at DESC LIMIT ${max}`;
  const jobs = [...follows.map((f) => ({ id: String(f.id), kind: "followup" as const, last: f.subject ?? null })), ...intros.map((r) => ({ id: String(r.id), kind: "intro" as const, last: null }))];
  for (const j of jobs.slice(0, max)) {
    if (Date.now() > deadline) break;
    try {
      await draftEmail(accountId, j.id, j.kind, j.last);
      out.written++;
    } catch (e) {
      const why = String((e as Error)?.message ?? e).slice(0, 200);
      out.failed.push(why);
      // Not written again for three days, so one that keeps failing doesn't use AI every hour.
      await sql`UPDATE insights_crm_contacts SET draft = ${JSON.stringify({ failed: why, at: new Date().toISOString() })}::jsonb
        WHERE id = ${j.id} AND account_id = ${accountId} AND (draft IS NULL OR draft ? 'failed')`.catch(() => undefined);
      // A setting or key problem would fail the same way for every contact: stop here.
      if (/Settings|AI key|offer text|template/i.test(String((e as Error)?.message))) break;
    }
  }
  return out;
}

/**
 * After an email goes out: the waiting draft is used up, open "no reply yet" reminders are done (this was the follow
 * up), and a contact still in the first stage moves to the second (Contacted), with the move on the timeline.
 */
async function afterEmail(accountId: string, cid: string): Promise<void> {
  const stages = await readStages(accountId);
  await sql`UPDATE insights_crm_activities SET done = true WHERE contact_id = ${cid} AND account_id = ${accountId} AND kind = 'task' AND auto_key LIKE 'noreply:%' AND NOT done`;
  const [moved] = stages.length > 1
    ? await sql`UPDATE insights_crm_contacts SET draft = NULL, last_contact_at = now(), updated_at = now(),
          stage = ${stages[1]}, stage_changed_at = now()
        WHERE id = ${cid} AND stage = ${stages[0]} RETURNING id`
    : [];
  if (moved) await log(accountId, cid, "stage", `Moved to ${stages[1]}`);
  else await sql`UPDATE insights_crm_contacts SET draft = NULL, last_contact_at = now(), updated_at = now() WHERE id = ${cid}`;
}

// ---------- files kept with a contact: contracts, tax forms, invoices, and links to them ----------

export const FILE_KINDS = ["Contract", "Tax form", "Invoice", "Folder", "Other"] as const;
export interface ContactFile {
  id: string;
  name: string;
  kind: string;
  /** A link (to Google Drive or anywhere) or null for a file kept in the app. */
  url: string | null;
  mime: string | null;
  size: number;
  at: string;
}

/** What may be uploaded: documents and images only, nothing a browser would run. */
const UPLOAD_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
};
export const MAX_UPLOAD_BYTES = 3_000_000;

/** The file's type from its name, or null when it isn't one that may be kept. */
export function uploadType(name: string): string | null {
  const ext = name.toLowerCase().split(".").at(-1) ?? "";
  return UPLOAD_TYPES[ext] ?? null;
}

async function filesTable(): Promise<void> {
  await schema();
  await sql`CREATE TABLE IF NOT EXISTS insights_crm_files (
    id bigserial PRIMARY KEY,
    account_id bigint NOT NULL,
    contact_id bigint NOT NULL REFERENCES insights_crm_contacts (id) ON DELETE CASCADE,
    name text NOT NULL,
    kind text NOT NULL DEFAULT 'Other',
    url text,
    mime text,
    size integer NOT NULL DEFAULT 0,
    data bytea,
    created_at timestamptz NOT NULL DEFAULT now()
  )`;
  await sql`CREATE INDEX IF NOT EXISTS insights_crm_files_contact ON insights_crm_files (contact_id, created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS insights_crm_files_account ON insights_crm_files (account_id)`;
}

const kindOf = (v: unknown) => FILE_KINDS.find((k) => k === v) ?? "Other";

/** A contact's files and links, newest first (the file contents are fetched one at a time when opened). */
export async function filesFor(accountId: string, contactId: string): Promise<ContactFile[]> {
  await filesTable();
  const rows = await sql`SELECT id, name, kind, url, mime, size, created_at FROM insights_crm_files
    WHERE account_id = ${accountId} AND contact_id = ${contactId} ORDER BY created_at DESC LIMIT 200`;
  return rows.map((r) => ({
    id: String(r.id),
    name: r.name ?? "",
    kind: r.kind ?? "Other",
    url: r.url ?? null,
    mime: r.mime ?? null,
    size: Number(r.size ?? 0),
    at: new Date(String(r.created_at)).toISOString(),
  }));
}

/** Keeps a link with a contact, like its Google Drive folder or a signed contract. */
export async function addFileLink(accountId: string, contactId: unknown, input: unknown): Promise<void> {
  await filesTable();
  const cid = await owned(accountId, contactId);
  if (!cid) throw new Error("That contact isn't here anymore.");
  const b = (input ?? {}) as Record<string, unknown>;
  const url = cut(b.url, 1000);
  if (!/^https:\/\/[^\s"<>]+$/.test(url)) throw new Error("Paste a link that starts with https://");
  const kind = kindOf(b.kind);
  const name = cut(b.name, 160) || (kind === "Folder" ? "Google Drive folder" : "Link");
  await sql`INSERT INTO insights_crm_files (account_id, contact_id, name, kind, url) VALUES (${accountId}, ${cid}, ${name}, ${kind}, ${url})`;
  await log(accountId, cid, "file", `${kind}: ${name}`);
  await sql`UPDATE insights_crm_contacts SET updated_at = now() WHERE id = ${cid}`;
}

/** Keeps an uploaded document with a contact (up to 3 MB, documents and images only). */
export async function uploadFile(accountId: string, contactId: unknown, input: unknown): Promise<void> {
  await filesTable();
  const cid = await owned(accountId, contactId);
  if (!cid) throw new Error("That contact isn't here anymore.");
  const b = (input ?? {}) as Record<string, unknown>;
  const name = cut(b.name, 160).replace(/[\\/"]/g, " ");
  const mime = uploadType(name);
  if (!name || !mime) throw new Error("Upload a PDF, Word, Excel, CSV, text or image file.");
  const data = typeof b.data === "string" ? b.data.replace(/^data:[^,]*,/, "") : "";
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(data) || data.length % 4 !== 0) throw new Error("That file couldn't be read. Try again.");
  const size = Math.floor((data.length * 3) / 4) - (data.endsWith("==") ? 2 : data.endsWith("=") ? 1 : 0);
  if (size > MAX_UPLOAD_BYTES) throw new Error("Files up to 3 MB can be kept here. For bigger files, put them in Google Drive and add the link.");
  const kind = kindOf(b.kind);
  // One statement checks the 300 MB room and keeps the file, so two uploads at once can't both squeeze past it.
  const [kept] = await sql`INSERT INTO insights_crm_files (account_id, contact_id, name, kind, mime, size, data)
    SELECT ${accountId}, ${cid}, ${name}, ${kind}, ${mime}, ${size}, decode(${data}, 'base64')
    WHERE (SELECT coalesce(sum(size), 0) FROM insights_crm_files WHERE account_id = ${accountId}) + ${size}::bigint <= 300000000
    RETURNING id`;
  if (!kept) throw new Error("Your files here are full (300 MB). Keep new ones in Google Drive and add the link.");
  await log(accountId, cid, "file", `${kind}: ${name}`);
  await sql`UPDATE insights_crm_contacts SET updated_at = now() WHERE id = ${cid}`;
}

/** One kept file's contents, for download. */
export async function readFile(accountId: string, fileId: string): Promise<{ name: string; mime: string; bytes: Buffer } | null> {
  await filesTable();
  if (!ID.test(fileId)) return null;
  const [r] = await sql`SELECT name, mime, encode(data, 'base64') AS b64 FROM insights_crm_files
    WHERE id = ${fileId} AND account_id = ${accountId} AND data IS NOT NULL`;
  if (!r?.b64) return null;
  return { name: r.name ?? "file", mime: r.mime ?? "application/octet-stream", bytes: Buffer.from(r.b64.replace(/\s/g, ""), "base64") };
}

export async function deleteFile(accountId: string, fileId: unknown): Promise<void> {
  await filesTable();
  if (typeof fileId !== "string" || !ID.test(fileId)) throw new Error("That file isn't here anymore.");
  const [r] = await sql`DELETE FROM insights_crm_files WHERE id = ${fileId} AND account_id = ${accountId} RETURNING contact_id, name, kind`;
  if (!r) throw new Error("That file isn't here anymore.");
  await log(accountId, String(r.contact_id), "file", `Removed ${r.kind}: ${r.name}`);
}
