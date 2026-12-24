import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startShim, outbox } from "./shim.mjs";
import { ANSWERS, buildPlan } from "../plan.mjs";

let db, server, app;
before(async () => { ({ db, server } = await startShim()); app = (await import("../index.mjs")).default; });
after(() => server.close());

const answers = Object.fromEntries(Object.entries(ANSWERS).map(([k, v]) => [k, v[0]]));
let ipn = 0;
const call = async (path, { body, session, ip = `10.0.0.${++ipn}`, origin = "https://peremis.com" } = {}) => {
  const r = await app.fetch(new Request("http://x" + path, { method: body ? "POST" : "GET", headers: { origin, "x-forwarded-for": ip, ...(session ? { authorization: "Bearer " + session } : {}) }, body: body ? JSON.stringify(body) : undefined }));
  return { status: r.status, body: await r.json(), headers: r.headers };
};
const lastToken = () => outbox.at(-1).text.match(/#t=([\w-]{43})/)[1];
const join = async (email, ref) => {
  assert.equal((await call("/register", { body: { email, first_name: "Sam", answers, ref } })).status, 200);
  return (await call("/confirm", { body: { token: lastToken() } })).body.session;
};
const nextDay = () => db.query("UPDATE checkins SET local_date = local_date - 1");
const finish = async (session) => {
  let r;
  for (let day = 1; day <= 10; day++) { r = await call("/checkin", { session, body: { day, feeling: 4 } }); assert.equal(r.status, 200, JSON.stringify(r.body)); await db.query("UPDATE checkins SET local_date = local_date - 1 WHERE participant_id = (SELECT max(participant_id) FROM checkins WHERE day = $1 AND local_date = (SELECT max(local_date) FROM checkins))", [day]); }
  return r;
};

test("closed without an email key", async () => {
  assert.equal((await call("/register", { body: {} })).status, 503);
  process.env.RESEND_API_KEY = "test";
});
test("rejects bad input", async () => {
  const ok = { email: "a@b.co", first_name: "Al", answers };
  for (const bad of [{ email: "nope" }, { first_name: "  " }, { answers: { ...answers, goal: "x" } }, { answers: null }])
    assert.equal((await call("/register", { body: { ...ok, ...bad } })).status, 400);
  assert.equal((await call("/register", { body: ok, origin: "https://evil.com" })).status, 403);
  assert.equal(outbox.length, 0);
});
test("bots get a quiet ok and no email", async () => {
  assert.equal((await call("/register", { body: { website: "x" } })).status, 200);
  assert.equal(outbox.length, 0);
});
test("names can't carry links or html", async () => {
  await call("/register", { body: { email: "n@b.co", first_name: "<a href=//evil.com>Win</a>", answers } });
  assert.ok(!/evil\.com|<a href=\/\//.test(outbox.at(-1).html + outbox.at(-1).text));
});
test("link works once, session opens the plan, one day at a time", async () => {
  await call("/register", { body: { email: "One@B.co", first_name: "One", answers } });
  const token = lastToken();
  const c = await call("/confirm", { body: { token } });
  assert.equal(c.status, 200);
  assert.equal((await call("/confirm", { body: { token } })).status, 410);
  const session = c.body.session;
  const me = await call("/me", { session });
  assert.equal(me.body.plan.length, 10);
  assert.equal(me.body.days_done, 0);
  assert.equal((await call("/checkin", { session, body: { day: 2 } })).status, 409);
  assert.equal((await call("/checkin", { session, body: { day: 1 } })).body.done_today, true);
  assert.equal((await call("/checkin", { session, body: { day: 2 } })).status, 409);
  await nextDay();
  assert.equal((await call("/checkin", { session, body: { day: 2 } })).body.days_done, 2);
  assert.equal((await call("/me")).status, 401);
});
test("joining again keeps progress and answers", async () => {
  await call("/register", { body: { email: "one@b.co", first_name: "Hacker", answers: { ...answers, goal: "sleep" } } });
  const { rows } = await db.query("SELECT first_name, answers->>'goal' AS goal FROM participants WHERE email = 'one@b.co'");
  assert.deepEqual(rows, [{ first_name: "One", goal: "energy" }]);
});
test("link route never reveals who joined, and emails are capped", async () => {
  const n = outbox.length;
  const a = await call("/link", { body: { email: "stranger@b.co" } });
  assert.deepEqual([a.status, a.body, outbox.length], [200, { ok: true }, n]);
  for (let i = 0; i < 5; i++) await call("/link", { body: { email: "one@b.co" } });
  assert.equal(outbox.length, n + 1); // two were already sent this hour
});
test("expired links fail", async () => {
  await call("/register", { body: { email: "late@b.co", first_name: "Late", answers } });
  await db.query("UPDATE email_links SET expires_at = now() - interval '1 minute' WHERE used_at IS NULL");
  assert.equal((await call("/confirm", { body: { token: lastToken() } })).status, 410);
});
test("ip limit", async () => {
  let last; for (let i = 0; i < 11; i++) last = await call("/link", { body: { email: "x@b.co" }, ip: "9.9.9.9" });
  assert.equal(last.status, 429);
});
test("five finished friends record one pending credit, four do not", async () => {
  const host = await join("host@b.co");
  const ref = (await call("/me", { session: host })).body.invite_url.split("ref=")[1];
  for (let i = 1; i <= 6; i++) {
    const s = await join(`f${i}@b.co`, ref);
    const r = await finish(s);
    assert.equal(r.body.finished, true);
    const { rows } = await db.query("SELECT status, amount_usd FROM credits");
    assert.equal(rows.length, i >= 5 ? 1 : 0);
    if (i === 5) assert.deepEqual(rows[0], { status: "pending", amount_usd: 50 });
  }
  const me = (await call("/me", { session: host })).body;
  assert.deepEqual([me.friends_joined, me.friends_finished], [6, 6]);
});
test("last day needs a feeling", async () => {
  const s = await join("ten@b.co");
  for (let d = 1; d < 10; d++) { await call("/checkin", { session: s, body: { day: d } }); await db.query("UPDATE checkins SET local_date = local_date - 1 WHERE participant_id = (SELECT id FROM participants WHERE email='ten@b.co')"); }
  assert.equal((await call("/checkin", { session: s, body: { day: 10 } })).status, 400);
  assert.equal((await call("/checkin", { session: s, body: { day: 10, feeling: 5, note: "Good" } })).body.finished, true);
});
test("every answer mix gives full text", () => {
  for (const [k, vals] of Object.entries(ANSWERS)) for (const v of vals)
    for (const d of buildPlan({ ...answers, [k]: v })) assert.ok(d.title && d.how);
});
