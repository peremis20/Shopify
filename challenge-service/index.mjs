// The Peremis 10 Day Reset: sign up, email verification, daily check ins and invites.
// Runs as its own Neon Function with its own database ("challenge").
//
// Routes (JSON)
//   GET  /health
//   POST /register  answers + name + email, sends a confirmation link
//   POST /link      sends a fresh sign in link to someone who already joined
//   POST /confirm   trades an emailed token for a session
//   GET  /me        plan, progress and invites (Bearer session)
//   POST /checkin   marks today's habit done (Bearer session)
//
// Nothing here issues store credit. Reaching five finished friends only records
// a pending credit for a person to approve.

import { createHash, randomBytes } from "node:crypto";
import { buildPlan, cleanAnswers } from "./plan.mjs";

const env = process.env;
const DAYS = 10;
const FRIENDS_NEEDED = 5;
const LINK_HOURS = 24;
const SESSION_DAYS = 90;
const MAX_PER_IP_HOUR = 10;
const MAX_LINKS_PER_HOUR = 3;
const ORIGINS = (env.ORIGINS || "https://peremis.com,https://www.peremis.com,https://peremis.myshopify.com").split(",");
const SITE = (env.SITE_URL || "https://peremis.com").replace(/\/$/, "");

class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }

function dbUrl() {
  if (env.CHALLENGE_DB_URL) return env.CHALLENGE_DB_URL;
  if (!env.DATABASE_URL) throw new Error("no database url");
  const u = new URL(env.DATABASE_URL);
  u.pathname = "/challenge";
  return u.toString();
}
async function sql(query, params = []) {
  const url = dbUrl();
  const host = new URL(url.replace(/^postgres(ql)?:/, "https:")).hostname;
  const r = await fetch(env.SQL_ENDPOINT || `https://${host}/sql`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Neon-Connection-String": url },
    body: JSON.stringify({ query, params }),
  });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`db: ${body.message || r.status}`);
  return body.rows || [];
}

const hash = (s) => createHash("sha256").update(s).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";
const newCode = () => [...randomBytes(8)].map((b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function cleanEmail(v) {
  const e = String(v || "").trim().toLowerCase();
  if (e.length > 200 || !/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[a-z]{2,}$/.test(e)) throw new Oops(400, "Please check your email address.");
  return e;
}
function cleanName(v) {
  // Letters only, so the name can't carry a link or an ad into the email.
  const n = String(v || "").normalize("NFC").replace(/[^\p{L}\p{M}' \-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!n) throw new Oops(400, "Please add your first name.");
  return n;
}
function cleanZone(v) {
  try { new Intl.DateTimeFormat("en-US", { timeZone: String(v) }); return String(v).slice(0, 60); } catch { return "America/Chicago"; }
}
const localDate = (zone) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

async function limitIp(req) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  const h = hash("ip:" + ip);
  await sql("INSERT INTO attempts (ip_hash) VALUES ($1)", [h]);
  const [r] = await sql("SELECT count(*)::int AS n FROM attempts WHERE ip_hash = $1 AND at > now() - interval '1 hour'", [h]);
  if (Number(r.n) > MAX_PER_IP_HOUR) throw new Oops(429, "Too many tries. Please wait an hour and try again.");
}

// ---------- email ----------
function emailMessage(person, token) {
  const link = `${SITE}/pages/my-challenge#t=${token}`;
  const first = !person.verified_at;
  const subject = first ? "Confirm your email to start Day 1" : "Your link to the 10 Day Reset";
  const lines = first
    ? ["You are one tap away from your 10 Day Reset. Confirm your email and Day 1 is ready for you.", "One small habit a day. That is all there is to it."]
    : ["Here is your link back to your 10 Day Reset. Your progress is right where you left it."];
  const button = first ? "Confirm and start Day 1" : "Open my challenge";
  const foot = `This link works once and lasts ${LINK_HOURS} hours. If you did not ask for it, you can ignore this email.`;
  const address = env.MAILING_ADDRESS || "";
  const p = (t) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#211a33">${t}</p>`;
  const html = `<!doctype html><html><body style="margin:0;background:#f4efe5">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:16px" cellpadding="0" cellspacing="0"><tr><td style="padding:32px;font-family:Helvetica,Arial,sans-serif">
${p(`Hi ${esc(person.first_name)},`)}${lines.map(p).join("")}
<p style="margin:24px 0"><a href="${esc(link)}" style="display:inline-block;background:#ecb52b;color:#2a1b4a;text-decoration:none;font-weight:bold;padding:15px 28px;border-radius:999px;font-size:16px">${button}</a></p>
<p style="margin:0;font-size:13px;line-height:1.6;color:#6f6880">${foot}</p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#6f6880;font-family:Helvetica,Arial,sans-serif">${esc(address)}</p>
</td></tr></table></body></html>`;
  const text = [`Hi ${person.first_name},`, ...lines, `${button}: ${link}`, foot, address].join("\n\n");
  return { subject, html, text };
}
async function sendLink(person) {
  const [r] = await sql("SELECT count(*)::int AS n FROM email_links WHERE participant_id = $1 AND created_at > now() - interval '1 hour'", [person.id]);
  if (Number(r.n) >= MAX_LINKS_PER_HOUR) return; // stay quiet, they already have recent emails
  const token = newToken();
  await sql("INSERT INTO email_links (token_hash, participant_id, expires_at) VALUES ($1, $2, now() + $3::int * interval '1 hour')", [hash(token), person.id, LINK_HOURS]);
  const m = emailMessage(person, token);
  const res = await fetch(env.RESEND_ENDPOINT || "https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.FROM_EMAIL || "Peremis <hello@peremis.com>",
      to: [person.email],
      reply_to: env.REPLY_TO || "info@peremis.com",
      ...m,
      tags: [{ name: "flow", value: "challenge_link" }],
    }),
  });
  if (!res.ok) {
    await sql("DELETE FROM email_links WHERE token_hash = $1", [hash(token)]);
    console.error("resend", res.status);
    throw new Oops(502, "We could not send your email. Please try again in a minute.");
  }
}
function needEmail() {
  if (!env.RESEND_API_KEY) throw new Oops(503, "Sign ups are not open yet. Please check back soon.");
}

// ---------- routes ----------
async function register(req, b) {
  needEmail();
  if (b.website) return { ok: true }; // hidden field only bots fill in
  const email = cleanEmail(b.email);
  const name = cleanName(b.first_name);
  const answers = cleanAnswers(b.answers);
  if (!answers) throw new Oops(400, "Please answer all ten questions.");
  const zone = cleanZone(b.timezone);
  const optIn = b.marketing === true;
  await limitIp(req);

  const ref = /^[a-z0-9]{8}$/.test(b.ref || "") ? b.ref : null;
  // A person who already confirmed keeps their answers and progress.
  await sql(
    `INSERT INTO participants (email, first_name, answers, timezone, ref_code, referred_by, marketing_opt_in, marketing_opt_in_at)
     VALUES ($1, $2, $3::jsonb, $4, $5, (SELECT id FROM participants WHERE ref_code = $6 AND verified_at IS NOT NULL), $7::boolean, CASE WHEN $7::boolean THEN now() END)
     ON CONFLICT (email) DO UPDATE SET first_name = EXCLUDED.first_name, answers = EXCLUDED.answers, timezone = EXCLUDED.timezone,
       referred_by = COALESCE(participants.referred_by, EXCLUDED.referred_by),
       marketing_opt_in = EXCLUDED.marketing_opt_in, marketing_opt_in_at = EXCLUDED.marketing_opt_in_at
     WHERE participants.verified_at IS NULL`,
    [email, name, JSON.stringify(answers), zone, newCode(), ref, optIn],
  );
  const [person] = await sql("SELECT id, email, first_name, verified_at FROM participants WHERE email = $1", [email]);
  await sendLink(person);
  return { ok: true };
}

async function link(req, b) {
  needEmail();
  const email = cleanEmail(b.email);
  await limitIp(req);
  const [person] = await sql("SELECT id, email, first_name, verified_at FROM participants WHERE email = $1", [email]);
  if (person) await sendLink(person);
  return { ok: true }; // same answer either way, so nobody can test who joined
}

async function confirm(req, b) {
  const token = String(b.token || "");
  if (!/^[\w-]{43}$/.test(token)) throw new Oops(400, "This link is not valid.");
  const [l] = await sql("UPDATE email_links SET used_at = now() WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING participant_id", [hash(token)]);
  if (!l) throw new Oops(410, "This link has expired or was already used.");
  await sql("UPDATE participants SET verified_at = COALESCE(verified_at, now()) WHERE id = $1", [l.participant_id]);
  const session = newToken();
  await sql("INSERT INTO sessions (token_hash, participant_id, expires_at) VALUES ($1, $2, now() + $3::int * interval '1 day')", [hash(session), l.participant_id, SESSION_DAYS]);
  return { session };
}

async function who(req) {
  const t = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if (!t) throw new Oops(401, "Please sign in.");
  const [p] = await sql("SELECT p.* FROM sessions s JOIN participants p ON p.id = s.participant_id WHERE s.token_hash = $1 AND s.expires_at > now()", [hash(t)]);
  if (!p) throw new Oops(401, "Please sign in.");
  return p;
}

async function me(req) {
  const p = await who(req);
  const done = await sql("SELECT day, local_date::text AS local_date FROM checkins WHERE participant_id = $1 ORDER BY day", [p.id]);
  const [inv] = await sql("SELECT count(verified_at)::int AS joined, count(completed_at)::int AS finished FROM participants WHERE referred_by = $1", [p.id]);
  const answers = typeof p.answers === "string" ? JSON.parse(p.answers) : p.answers;
  const today = localDate(p.timezone);
  const count = done.length;
  return {
    first_name: p.first_name,
    plan: buildPlan(answers),
    see_doctor: answers.doctor !== "no",
    days_done: count,
    done_today: done.some((d) => d.local_date === today),
    finished: count >= DAYS,
    invite_url: `${SITE}/pages/challenges?ref=${p.ref_code}`,
    friends_joined: Number(inv.joined),
    friends_finished: Number(inv.finished),
    friends_needed: FRIENDS_NEEDED,
  };
}

async function checkin(req, b) {
  const p = await who(req);
  const day = Number(b.day);
  const [c] = await sql("SELECT count(*)::int AS n FROM checkins WHERE participant_id = $1", [p.id]);
  if (day !== Number(c.n) + 1 || day > DAYS) throw new Oops(409, "That day is already done.");
  let feeling = null, note = null;
  if (day === DAYS) {
    feeling = Number(b.feeling);
    if (![1, 2, 3, 4, 5].includes(feeling)) throw new Oops(400, "Tell us how you feel to finish.");
    note = String(b.note || "").trim().slice(0, 1000) || null;
  }
  const rows = await sql(
    "INSERT INTO checkins (participant_id, day, local_date, feeling, note) VALUES ($1, $2, $3::date, $4, $5) ON CONFLICT DO NOTHING RETURNING day",
    [p.id, day, localDate(p.timezone), feeling, note],
  );
  if (!rows.length) throw new Oops(409, "You already checked in today. Your next day opens tomorrow.");
  if (day === DAYS) {
    await sql("UPDATE participants SET completed_at = now() WHERE id = $1 AND completed_at IS NULL", [p.id]);
    if (p.referred_by) {
      await sql(
        `INSERT INTO credits (participant_id)
         SELECT $1::bigint WHERE (SELECT count(completed_at) FROM participants WHERE referred_by = $1::bigint) >= $2::int
         ON CONFLICT DO NOTHING`,
        [p.referred_by, FRIENDS_NEEDED],
      );
    }
  }
  return me(req);
}

const POST = { "/register": register, "/link": link, "/confirm": confirm, "/checkin": checkin };

export default {
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const origin = req.headers.get("origin");
    const headers = { "Cache-Control": "no-store", Vary: "Origin" };
    if (origin && ORIGINS.includes(origin)) {
      headers["Access-Control-Allow-Origin"] = origin;
      headers["Access-Control-Allow-Headers"] = "Content-Type, Authorization";
      headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
      headers["Access-Control-Max-Age"] = "86400";
    }
    const send = (body, status = 200) => Response.json(body, { status, headers });
    try {
      if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
      if (path === "/health") {
        await sql("SELECT 1 FROM participants LIMIT 1");
        return send({ ok: true, email: Boolean(env.RESEND_API_KEY) });
      }
      if (req.method === "GET" && path === "/me") return send(await me(req));
      if (req.method === "POST" && POST[path]) {
        if (origin && !ORIGINS.includes(origin)) throw new Oops(403, "Not allowed.");
        const raw = await req.text();
        if (raw.length > 8000) throw new Oops(413, "Too long.");
        let body;
        try { body = JSON.parse(raw); } catch { throw new Oops(400, "Bad request."); }
        return send(await POST[path](req, body && typeof body === "object" ? body : {}));
      }
      return send({ error: "Not found" }, 404);
    } catch (e) {
      if (e instanceof Oops) return send({ error: e.message }, e.status);
      console.error(e);
      return send({ error: "Something went wrong. Please try again." }, 500);
    }
  },
};
