// Local stand ins for Neon's SQL endpoint and Resend, so nothing real is touched.
import http from "node:http";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

export const outbox = [];
export async function startShim(port = 0) {
  const db = new PGlite();
  await db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const server = http.createServer(async (req, res) => {
    let raw = ""; for await (const c of req) raw += c;
    const b = JSON.parse(raw);
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/emails") { outbox.push(b); return res.end('{"id":"test"}'); }
    try { const r = await db.query(b.query, b.params); res.end(JSON.stringify({ rows: r.rows }, (k, v) => typeof v === "bigint" ? String(v) : v)); }
    catch (e) { res.statusCode = 400; res.end(JSON.stringify({ message: e.message })); }
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  Object.assign(process.env, { DATABASE_URL: "postgres://u:p@localhost/neondb", SQL_ENDPOINT: base + "/sql", RESEND_ENDPOINT: base + "/emails", NO_PROXY: "127.0.0.1,localhost" });
  return { db, server };
}
