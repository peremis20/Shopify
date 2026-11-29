/** The read only Claude connector: protocol replies, tool list, and input checks. No network. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dateRange, handleRpc, hashKey, newKey, TOOLS, type Site } from "../src/lib/analytics/mcp";

const noSite = async (): Promise<Site> => ({ auth: null, excludeHosts: [] });
const rpc = (method: string, params?: object, id: number | undefined = 1) => ({ jsonrpc: "2.0", id, method, params });

test("mcp: initialize answers with a supported protocol and tools", async () => {
  const r: any = await handleRpc(rpc("initialize", { protocolVersion: "2025-03-26" }) as any, noSite);
  assert.equal(r.result.protocolVersion, "2025-03-26");
  assert.ok(r.result.capabilities.tools);
  const r2: any = await handleRpc(rpc("initialize", { protocolVersion: "1999-01-01" }) as any, noSite);
  assert.equal(r2.result.protocolVersion, "2025-06-18");
});

test("mcp: notifications get no reply, unknown methods an error", async () => {
  assert.equal(await handleRpc({ jsonrpc: "2.0", method: "notifications/initialized" } as any, noSite), null);
  const r: any = await handleRpc(rpc("nope") as any, noSite);
  assert.equal(r.error.code, -32601);
  const bad: any = await handleRpc({ id: 1 } as any, noSite);
  assert.equal(bad.error.code, -32600);
});

test("mcp: only read only tools are listed", async () => {
  const r: any = await handleRpc(rpc("tools/list") as any, noSite);
  assert.deepEqual(r.result.tools.map((t: any) => t.name), ["site_info", "search_console", "analytics_report"]);
  assert.equal(TOOLS.length, 3);
});

test("mcp: tools without Google connected say so instead of inventing numbers", async () => {
  const r: any = await handleRpc(rpc("tools/call", { name: "search_console", arguments: {} }) as any, noSite);
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /not connected/);
  const info: any = await handleRpc(rpc("tools/call", { name: "site_info", arguments: {} }) as any, noSite);
  assert.equal(info.result.structuredContent.googleConnected, false);
  const unknown: any = await handleRpc(rpc("tools/call", { name: "delete_site" }) as any, noSite);
  assert.equal(unknown.error.code, -32602);
});

test("mcp: bad dimensions are refused before any Google call", async () => {
  const site = async (): Promise<Site> => ({ auth: { kind: "oauth", refreshToken: "x" }, gscSiteUrl: "sc-domain:a.com", excludeHosts: [] });
  const r: any = await handleRpc(rpc("tools/call", { name: "search_console", arguments: { dimensions: ["password"] } }) as any, site);
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /Unknown dimension/);
});

test("mcp: date ranges", () => {
  assert.deepEqual(dateRange({ start_date: "2026-01-01", end_date: "2026-01-31" }, 3), { start: "2026-01-01", end: "2026-01-31" });
  assert.throws(() => dateRange({ start_date: "2026-02-01", end_date: "2026-01-01" }, 3));
  assert.throws(() => dateRange({ start_date: "2026-02-01" }, 3));
  const r = dateRange({ days: 7 }, 3);
  assert.equal((Date.parse(r.end) - Date.parse(r.start)) / 86_400_000, 6);
});

test("mcp: keys are random and stored only as a hash", () => {
  const a = newKey(), b = newKey();
  assert.notEqual(a, b);
  assert.match(a, /^dp_[A-Za-z0-9_-]{32}$/);
  assert.equal(hashKey(a).length, 64);
  assert.notEqual(hashKey(a), a);
});
