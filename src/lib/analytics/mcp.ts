import crypto from "crypto";
import { ensureSchema, sql } from "./db";
import { getConnection } from "./connection";
import { googleRequest, type GoogleAuth } from "./google-auth";
import { excludedHostsFilter } from "./ga4";
import { readProfile } from "./profile";

/**
 * A read only MCP server (Streamable HTTP, JSON responses) so an AI assistant like Claude can read one
 * account's own Search Console and Analytics data. The owner creates a private link in Settings; the
 * link carries a random key and only its sha256 is stored. Nothing here can change the site or Google.
 */

export const MCP_PROTOCOL = "2025-06-18";
const SUPPORTED = ["2025-06-18", "2025-03-26", "2024-11-05"];

export const hashKey = (key: string) => crypto.createHash("sha256").update(key).digest("hex");
export const newKey = () => `dp_${crypto.randomBytes(24).toString("base64url")}`;

export async function createMcpKey(accountId: string): Promise<string> {
  await ensureSchema();
  const key = newKey();
  await sql`
    INSERT INTO insights_mcp_keys (account_id, key_hash) VALUES (${accountId}, ${hashKey(key)})
    ON CONFLICT (account_id) DO UPDATE SET key_hash = EXCLUDED.key_hash, created_at = now(), last_used_at = NULL`;
  return key;
}

export async function revokeMcpKey(accountId: string): Promise<void> {
  await ensureSchema();
  await sql`DELETE FROM insights_mcp_keys WHERE account_id = ${accountId}`;
}

export async function mcpKeyStatus(accountId: string) {
  await ensureSchema();
  const [row] = await sql`SELECT created_at, last_used_at FROM insights_mcp_keys WHERE account_id = ${accountId}`;
  return row ? { active: true, createdAt: row.created_at, lastUsedAt: row.last_used_at } : { active: false };
}

async function accountForKey(key: string): Promise<string | null> {
  if (!/^dp_[A-Za-z0-9_-]{20,}$/.test(key)) return null;
  await ensureSchema();
  const [row] = await sql`
    UPDATE insights_mcp_keys SET last_used_at = now() WHERE key_hash = ${hashKey(key)} RETURNING account_id`;
  return row?.account_id ?? null;
}

// ---------- the tools ----------

export interface Site {
  auth: GoogleAuth | null;
  gscSiteUrl?: string;
  gaPropertyId?: string;
  email?: string;
  excludeHosts: string[];
}

type Args = Record<string, unknown>;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** start_date and end_date, or the last `days` days ending `lag` days ago (Search Console lags about 3 days). */
export function dateRange(args: Args, lag: number): { start: string; end: string } {
  const s = typeof args.start_date === "string" ? args.start_date : "";
  const e = typeof args.end_date === "string" ? args.end_date : "";
  if (s || e) {
    if (!ISO.test(s) || !ISO.test(e)) throw new ToolError("Use start_date and end_date as YYYY-MM-DD, both together.");
    if (s > e) throw new ToolError("start_date must be on or before end_date.");
    return { start: s, end: e };
  }
  const days = Math.min(Math.max(Math.round(Number(args.days ?? 28)) || 28, 1), 480);
  const end = new Date(Date.now() - lag * 86_400_000);
  const start = new Date(end.getTime() - (days - 1) * 86_400_000);
  return { start: iso(start), end: iso(end) };
}

const limitOf = (v: unknown, def: number, max: number) => Math.min(Math.max(Math.round(Number(v ?? def)) || def, 1), max);

export class ToolError extends Error {}

const GSC_DIMS = ["query", "page", "date", "country", "device", "searchAppearance"];

const listOf = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" && v ? v.split(",").map((x) => x.trim()) : [];

async function searchConsole(site: Site, args: Args) {
  if (!site.auth) throw new ToolError("Google is not connected. Connect it in DashPatrol Settings.");
  if (!site.gscSiteUrl) throw new ToolError("No Search Console property is chosen. Pick one in DashPatrol Settings.");
  const dimensions = listOf(args.dimensions ?? ["query"]);
  const bad = dimensions.filter((d) => !GSC_DIMS.includes(d));
  if (bad.length) throw new ToolError(`Unknown dimension: ${bad.join(", ")}. Use ${GSC_DIMS.join(", ")}.`);
  const range = dateRange(args, 3);
  const filters: unknown[] = [];
  for (const [arg, dimension] of [["query_contains", "query"], ["page_contains", "page"]] as const) {
    if (typeof args[arg] === "string" && args[arg]) filters.push({ dimension, operator: "contains", expression: args[arg] });
  }
  if (typeof args.country === "string" && args.country) filters.push({ dimension: "country", operator: "equals", expression: args.country.toLowerCase() });
  if (typeof args.device === "string" && args.device) filters.push({ dimension: "device", operator: "equals", expression: args.device.toUpperCase() });
  const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site.gscSiteUrl)}/searchAnalytics/query`;
  const body = await googleRequest<{ rows?: { keys?: string[]; clicks: number; impressions: number; ctr: number; position: number }[] }>(
    site.auth,
    url,
    {
      startDate: range.start,
      endDate: range.end,
      dimensions,
      rowLimit: limitOf(args.row_limit, 25, 1000),
      startRow: Math.max(Math.round(Number(args.start_row ?? 0)) || 0, 0),
      dimensionFilterGroups: filters.length ? [{ filters }] : undefined,
      type: typeof args.search_type === "string" ? args.search_type : undefined,
    }
  );
  return {
    property: site.gscSiteUrl,
    range,
    dimensions,
    rows: (body.rows ?? []).map((r) => ({
      ...Object.fromEntries(dimensions.map((d, i) => [d, r.keys?.[i]])),
      clicks: r.clicks,
      impressions: r.impressions,
      ctr: Math.round(r.ctr * 10000) / 100,
      position: Math.round(r.position * 10) / 10,
    })),
    note: "ctr is a percent. Search Console data is usually complete up to about 3 days ago.",
  };
}

async function analytics(site: Site, args: Args) {
  if (!site.auth) throw new ToolError("Google is not connected. Connect it in DashPatrol Settings.");
  if (!site.gaPropertyId) throw new ToolError("No Google Analytics property is chosen. Pick one in DashPatrol Settings.");
  const dimensions = listOf(args.dimensions ?? []);
  const metrics = listOf(args.metrics ?? ["totalUsers", "sessions", "screenPageViews", "engagementRate"]);
  if (!metrics.length) throw new ToolError("Give at least one metric.");
  if (dimensions.length > 9 || metrics.length > 10) throw new ToolError("Use at most 9 dimensions and 10 metrics.");
  const range = dateRange(args, 1);
  const order = typeof args.order_by === "string" && args.order_by ? args.order_by : metrics[0];
  const isMetric = metrics.includes(order);
  const body = await googleRequest<{
    dimensionHeaders?: { name: string }[];
    metricHeaders?: { name: string }[];
    rows?: { dimensionValues?: { value: string }[]; metricValues?: { value: string }[] }[];
    rowCount?: number;
  }>(site.auth, `https://analyticsdata.googleapis.com/v1beta/properties/${site.gaPropertyId}:runReport`, {
    dateRanges: [{ startDate: range.start, endDate: range.end }],
    dimensions: dimensions.map((name) => ({ name })),
    metrics: metrics.map((name) => ({ name })),
    dimensionFilter: excludedHostsFilter(site.excludeHosts),
    orderBys: isMetric || dimensions.includes(order)
      ? [isMetric ? { metric: { metricName: order }, desc: args.ascending !== true } : { dimension: { dimensionName: order }, desc: args.ascending === false }]
      : undefined,
    limit: limitOf(args.limit, 25, 1000),
  });
  const dh = (body.dimensionHeaders ?? []).map((h) => h.name);
  const mh = (body.metricHeaders ?? []).map((h) => h.name);
  return {
    property: site.gaPropertyId,
    range,
    rowCount: body.rowCount ?? 0,
    rows: (body.rows ?? []).map((r) => ({
      ...Object.fromEntries(dh.map((d, i) => [d, r.dimensionValues?.[i]?.value])),
      ...Object.fromEntries(mh.map((m, i) => [m, Number(r.metricValues?.[i]?.value ?? 0)])),
    })),
    excludedHosts: site.excludeHosts,
  };
}

const RANGE_ARGS = {
  days: { type: "number", description: "Number of days to cover, ending at the latest complete day. Default 28." },
  start_date: { type: "string", description: "YYYY-MM-DD. Use with end_date instead of days." },
  end_date: { type: "string", description: "YYYY-MM-DD. Use with start_date instead of days." },
};

export const TOOLS = [
  {
    name: "site_info",
    description: "Which website, Search Console property and Google Analytics property this connection reads.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "search_console",
    description:
      "Google Search Console performance for this site: clicks, impressions, CTR (percent) and average position, grouped by any of query, page, date, country, device. Read only.",
    inputSchema: {
      type: "object",
      properties: {
        ...RANGE_ARGS,
        dimensions: { type: "array", items: { type: "string", enum: GSC_DIMS }, description: "Group by these. Default [\"query\"]. Use [] for totals." },
        query_contains: { type: "string", description: "Only searches containing this text." },
        page_contains: { type: "string", description: "Only page URLs containing this text." },
        country: { type: "string", description: "Three letter country code, like usa or hti." },
        device: { type: "string", enum: ["DESKTOP", "MOBILE", "TABLET"] },
        search_type: { type: "string", enum: ["web", "image", "video", "news", "discover", "googleNews"], description: "Default web." },
        row_limit: { type: "number", description: "Rows to return, 1 to 1000. Default 25." },
        start_row: { type: "number", description: "Skip this many rows, for paging." },
      },
    },
  },
  {
    name: "analytics_report",
    description:
      "Google Analytics 4 report for this site with any GA4 Data API dimensions and metrics (for example dimensions pagePath, sessionDefaultChannelGroup, date, country, deviceCategory, landingPage; metrics totalUsers, sessions, screenPageViews, engagementRate, conversions, keyEvents, ecommercePurchases, purchaseRevenue). Read only.",
    inputSchema: {
      type: "object",
      properties: {
        ...RANGE_ARGS,
        dimensions: { type: "array", items: { type: "string" }, description: "GA4 dimension names. Default none (totals)." },
        metrics: { type: "array", items: { type: "string" }, description: "GA4 metric names. Default totalUsers, sessions, screenPageViews, engagementRate." },
        order_by: { type: "string", description: "A metric or dimension from this request. Default the first metric." },
        ascending: { type: "boolean", description: "Sort smallest first. Default false for metrics." },
        limit: { type: "number", description: "Rows to return, 1 to 1000. Default 25." },
      },
    },
  },
];

export async function callTool(site: Site, name: string, args: Args): Promise<unknown> {
  if (name === "site_info") {
    return {
      googleAccount: site.email ?? null,
      searchConsoleProperty: site.gscSiteUrl ?? null,
      analyticsProperty: site.gaPropertyId ?? null,
      googleConnected: Boolean(site.auth),
      excludedHosts: site.excludeHosts,
    };
  }
  if (name === "search_console") return searchConsole(site, args);
  if (name === "analytics_report") return analytics(site, args);
  throw new ToolError(`Unknown tool: ${name}`);
}

// ---------- JSON-RPC ----------

interface RpcMessage { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }

const reply = (id: RpcMessage["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: RpcMessage["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** Answers one JSON-RPC message, or null for a notification. `site` is loaded only when a tool runs. */
export async function handleRpc(msg: RpcMessage, site: () => Promise<Site>): Promise<object | null> {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return fail(msg?.id, -32600, "Invalid request");
  }
  const isNote = msg.id === undefined;
  if (isNote) return null;
  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return reply(msg.id, {
        protocolVersion: SUPPORTED.includes(asked) ? asked : MCP_PROTOCOL,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "dashpatrol", title: "DashPatrol", version: "1.0.0" },
        instructions:
          "Read only access to this site's own Google Search Console and Google Analytics data. Report numbers exactly as returned; never estimate missing ones.",
      });
    }
    case "ping":
      return reply(msg.id, {});
    case "tools/list":
      return reply(msg.id, { tools: TOOLS });
    case "tools/call": {
      const name = String(msg.params?.name ?? "");
      const args = (msg.params?.arguments ?? {}) as Args;
      if (!TOOLS.some((t) => t.name === name)) return fail(msg.id, -32602, `Unknown tool: ${name}`);
      try {
        const data = await callTool(await site(), name, args);
        return reply(msg.id, { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data, isError: false });
      } catch (err) {
        const text = err instanceof Error ? err.message : String(err);
        return reply(msg.id, { content: [{ type: "text", text }], isError: true });
      }
    }
    case "resources/list":
      return reply(msg.id, { resources: [] });
    case "prompts/list":
      return reply(msg.id, { prompts: [] });
    default:
      return fail(msg.id, -32601, `Method not found: ${msg.method}`);
  }
}

const jsonResponse = (data: unknown, status = 200) =>
  new Response(data === null ? null : JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

/** POST /mcp/<key>. The key in the path is the only credential. */
export async function mcpEndpoint(req: Request, key: string): Promise<Response> {
  if (req.method === "GET" || req.method === "DELETE") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const accountId = await accountForKey(key);
  if (!accountId) return jsonResponse(fail(null, -32001, "This DashPatrol link is not valid. Make a new one in Settings."), 404);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonResponse(fail(null, -32700, "Parse error"), 400);
  }

  let cached: Promise<Site> | null = null;
  const site = () =>
    (cached ??= (async () => {
      const conn = await getConnection(accountId);
      const profile = await readProfile(accountId).catch(() => ({ gaExcludeHosts: [] as string[] }));
      return {
        auth: conn ? { kind: "oauth" as const, refreshToken: conn.refreshToken } : null,
        gscSiteUrl: conn?.gscSiteUrl,
        gaPropertyId: conn?.gaPropertyId,
        email: conn?.email,
        excludeHosts: profile.gaExcludeHosts ?? [],
      };
    })());

  if (Array.isArray(body)) {
    const out = (await Promise.all(body.map((m) => handleRpc(m as RpcMessage, site)))).filter(Boolean);
    return out.length ? jsonResponse(out) : new Response(null, { status: 202 });
  }
  const out = await handleRpc(body as RpcMessage, site);
  return out ? jsonResponse(out) : new Response(null, { status: 202 });
}
