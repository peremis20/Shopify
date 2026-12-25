import { googleRequest, type GoogleAuth } from "./google-auth";
import { coversStart, listDates, pctChange } from "./dates";
import type { Delta, GaData, GaSplit, PeriodRanges } from "./types";

interface Ga4Row {
  dimensionValues?: { value: string }[];
  metricValues?: { value: string }[];
}
interface Ga4Report {
  rows?: Ga4Row[];
}

export function envGa4PropertyId(): string | undefined {
  return process.env.GA4_PROPERTY_ID?.replace(/^properties\//, "").trim() || undefined;
}

export const ga4OpenUrl = (id: string) =>
  `https://analytics.google.com/analytics/web/#/p${id}/reports/intelligenthome`;

interface AccountSummaries {
  accountSummaries?: {
    displayName: string;
    propertySummaries?: { property: string; displayName: string }[];
  }[];
}

/** Every GA4 property the signed in Google account can read. */
export async function listGa4Properties(auth: GoogleAuth) {
  const body = await googleRequest<AccountSummaries>(
    auth,
    "https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200"
  );
  return (body.accountSummaries ?? []).flatMap((a) =>
    (a.propertySummaries ?? []).map((p) => ({
      id: p.property.replace(/^properties\//, ""),
      name: p.displayName,
      account: a.displayName,
    }))
  );
}

type Filter = Record<string, unknown>;

/**
 * Traffic from other websites that share this GA4 tag (each account lists
 * them in its profile, e.g. "sakshijewelers.com"). A hostname matches itself
 * and its subdomains.
 */
export function excludedHostsFilter(hosts: string[] | undefined): Filter | undefined {
  if (!hosts?.length) return undefined;
  return {
    notExpression: {
      orGroup: {
        expressions: hosts.map((h) => ({
          filter: { fieldName: "hostName", stringFilter: { matchType: "ENDS_WITH", value: h } },
        })),
      },
    },
  };
}

export function allOf(...filters: (Filter | undefined)[]): Filter | undefined {
  const list = filters.filter((f): f is Filter => Boolean(f));
  if (list.length <= 1) return list[0];
  return { andGroup: { expressions: list } };
}

const num = (row: Ga4Row | undefined, i: number) => Number(row?.metricValues?.[i]?.value ?? 0);

const delta = (value: number, previous: number): Delta => ({
  value,
  previous,
  change: pctChange(value, previous),
});

export async function fetchGa4(auth: GoogleAuth, id: string, ranges: PeriodRanges, excludeHosts: string[] = []): Promise<GaData> {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`;
  const current = { startDate: ranges.current.start, endDate: ranges.current.end };
  const hosts = excludedHostsFilter(excludeHosts);

  const [summary, daily, channels, pages] = await Promise.all([
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [
        { ...current, name: "current" },
        { startDate: ranges.previous.start, endDate: ranges.previous.end, name: "previous" },
      ],
      metrics: [
        { name: "totalUsers" },
        { name: "screenPageViews" },
        { name: "sessions" },
        { name: "userEngagementDuration" },
        { name: "activeUsers" },
      ],
      dimensionFilter: hosts,
    }),
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [current],
      dimensions: [{ name: "date" }],
      metrics: [{ name: "totalUsers" }, { name: "screenPageViews" }],
      dimensionFilter: hosts,
      orderBys: [{ dimension: { dimensionName: "date" } }],
    }),
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [current],
      dimensions: [{ name: "sessionDefaultChannelGroup" }],
      metrics: [{ name: "sessions" }],
      dimensionFilter: hosts,
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
    }),
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [current],
      dimensions: [{ name: "pagePath" }],
      metrics: [
        { name: "screenPageViews" },
        { name: "userEngagementDuration" },
        { name: "activeUsers" },
      ],
      // Shopify's tracking pixel reports its sandbox frame as a page view
      // (paths like /web-pixels@abc123/...). Leave those out of the page list.
      dimensionFilter: allOf(hosts, {
        notExpression: {
          filter: {
            fieldName: "pagePath",
            stringFilter: { matchType: "BEGINS_WITH", value: "/web-pixels@" },
          },
        },
      }),
      orderBys: [{ metric: { metricName: "screenPageViews" }, desc: true }],
      limit: 10,
    }),
  ]);

  // Sales from Google search: orders and revenue from organic sessions, both periods.
  // A site without ecommerce tracking just reports zeros, so a failure here never breaks the rest.
  const sales = await googleRequest<Ga4Report & { metadata?: { currencyCode?: string } }>(auth, url, {
    dateRanges: [
      { ...current, name: "current" },
      { startDate: ranges.previous.start, endDate: ranges.previous.end, name: "previous" },
    ],
    metrics: [{ name: "ecommercePurchases" }, { name: "purchaseRevenue" }],
    dimensionFilter: allOf(hosts, {
      filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } },
    }),
  }).catch(() => null);
  const split = (dimension: string, limit: number, what: string) =>
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [current],
      dimensions: [{ name: dimension }],
      metrics: [{ name: "sessions" }, { name: "engagementRate" }, { name: "ecommercePurchases" }],
      dimensionFilter: hosts,
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit,
    }).then(splitRows, (e) => logged(what, e));

  const [landing, realtime, devices, countries, visitorTypes, funnel, before] = await Promise.all([
    // Where Google search visitors land, and the leads and sales each page brings.
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [current],
      dimensions: [{ name: "landingPage" }],
      metrics: [{ name: "sessions" }, { name: "keyEvents" }, { name: "ecommercePurchases" }, { name: "purchaseRevenue" }],
      dimensionFilter: allOf(hosts, {
        filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { matchType: "EXACT", value: "Organic Search" } },
      }),
      orderBys: [{ metric: { metricName: "sessions" }, desc: true }],
      limit: 10,
    }).catch((e) => logged("landing pages", e)),
    fetchRealtime(auth, id, excludeHosts.length > 0),
    split("deviceCategory", 5, "devices"),
    split("country", 10, "countries"),
    split("newVsReturning", 5, "new vs returning"),
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [current],
      dimensions: [{ name: "eventName" }],
      metrics: [{ name: "totalUsers" }],
      dimensionFilter: allOf(hosts, {
        filter: { fieldName: "eventName", inListFilter: { values: FUNNEL_STEPS.map((s) => s.event) } },
      }),
    }).then(funnelSteps, (e) => logged("shopping funnel", e)),
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [{ startDate: ranges.previous.start, endDate: ranges.previous.end }],
      dimensions: [{ name: "date" }],
      metrics: [{ name: "totalUsers" }],
      dimensionFilter: hosts,
      orderBys: [{ dimension: { dimensionName: "date" } }],
      limit: 1,
    }).then(
      (r) => coversStart(r.rows?.[0]?.dimensionValues?.[0]?.value.replace(/^(\d{4})(\d\d)(\d\d)$/, "$1-$2-$3"), ranges.previous.start),
      () => undefined
    ),
  ]);

  const salesRow = (name: string) => sales?.rows?.find((r) => r.dimensionValues?.[0]?.value === name);

  // With two date ranges GA4 adds a "dateRange" dimension to each row.
  const byRange = (name: string) =>
    summary.rows?.find((r) => r.dimensionValues?.[0]?.value === name);
  const cur = byRange("current");
  const prev = byRange("previous");
  const avgEngagement = (row?: Ga4Row) => (num(row, 4) ? num(row, 3) / num(row, 4) : 0);

  // GA4 omits days with no traffic, so fill the gaps with zeros.
  const dailyMap = new Map(
    (daily.rows ?? []).map((r) => {
      const d = r.dimensionValues![0].value;
      return [`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, r];
    })
  );

  const channelRows = (channels.rows ?? []).map((r) => ({
    name: r.dimensionValues![0].value,
    sessions: num(r, 0),
  }));
  const top = channelRows.slice(0, 5);
  const rest = channelRows.slice(5).reduce((sum, c) => sum + c.sessions, 0);
  if (rest > 0) top.push({ name: "Other", sessions: rest });
  const totalSessions = top.reduce((sum, c) => sum + c.sessions, 0);

  return {
    comparable: before,
    organicSales: sales
      ? {
          orders: delta(num(salesRow("current"), 0), num(salesRow("previous"), 0)),
          revenue: delta(num(salesRow("current"), 1), num(salesRow("previous"), 1)),
          currency: sales.metadata?.currencyCode ?? null,
        }
      : null,
    totals: {
      users: delta(num(cur, 0), num(prev, 0)),
      pageViews: delta(num(cur, 1), num(prev, 1)),
      sessions: delta(num(cur, 2), num(prev, 2)),
      avgEngagementSec: delta(avgEngagement(cur), avgEngagement(prev)),
    },
    daily: listDates(ranges.current).map((date) => {
      const r = dailyMap.get(date);
      return { date, users: num(r, 0), pageViews: num(r, 1) };
    }),
    channels: top.map((c) => ({
      ...c,
      share: totalSessions ? (c.sessions / totalSessions) * 100 : 0,
    })),
    searchLandingPages: landing ? landingRows(landing) : null,
    realtime,
    devices,
    countries,
    visitorTypes,
    funnel,
    topPages: (pages.rows ?? []).map((r) => ({
      path: r.dimensionValues![0].value,
      views: num(r, 0),
      avgTimeSec: num(r, 2) ? num(r, 1) / num(r, 2) : 0,
    })),
  };
}

/** Logs a failed extra report so the repair agent sees it, and leaves the rest of the report whole. */
function logged(what: string, e: unknown): null {
  console.error(`ga4 ${what} failed`, e instanceof Error ? e.message : e);
  return null;
}

/** Search landing pages as plain rows; GA4's "(not set)" page is left out. */
export function landingRows(report: Ga4Report) {
  return (report.rows ?? [])
    .map((r) => ({
      path: r.dimensionValues?.[0]?.value ?? "",
      sessions: num(r, 0),
      keyEvents: num(r, 1),
      orders: num(r, 2),
      revenue: num(r, 3),
    }))
    .filter((r) => r.path && r.path !== "(not set)");
}

/**
 * People on the site in the last 30 minutes. The realtime report can't tell the
 * sites sharing one tag apart, so it is skipped for a shared tag rather than
 * showing other sites' visitors.
 */
async function fetchRealtime(auth: GoogleAuth, id: string, sharedTag: boolean) {
  if (sharedTag) return null;
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${id}:runRealtimeReport`;
  const [total, screens] = await Promise.all([
    googleRequest<Ga4Report>(auth, url, { metrics: [{ name: "activeUsers" }] }),
    googleRequest<Ga4Report>(auth, url, {
      dimensions: [{ name: "unifiedScreenName" }],
      metrics: [{ name: "activeUsers" }],
      orderBys: [{ metric: { metricName: "activeUsers" }, desc: true }],
      limit: 5,
    }).catch((e) => logged("realtime pages", e)),
  ]).catch((e) => [logged("realtime", e), null] as const);
  if (!total) return null;
  return {
    activeUsers: num(total.rows?.[0], 0),
    topScreens: (screens?.rows ?? [])
      .map((r) => ({ name: r.dimensionValues?.[0]?.value ?? "", users: num(r, 0) }))
      .filter((r) => r.name && r.name !== "(not set)"),
    at: new Date().toISOString(),
  };
}

const SPLIT_NAMES: Record<string, string> = {
  mobile: "Mobile",
  desktop: "Desktop",
  tablet: "Tablet",
  smart_tv: "TV",
  new: "New visitors",
  returning: "Returning visitors",
};

/** A GA4 split as plain rows; "(not set)" and empty names are left out, rates become percents. */
export function splitRows(report: Ga4Report): GaSplit[] {
  return (report.rows ?? [])
    .map((r) => {
      const raw = r.dimensionValues?.[0]?.value ?? "";
      return { name: SPLIT_NAMES[raw.toLowerCase()] ?? raw, sessions: num(r, 0), engagementRate: num(r, 1) * 100, orders: num(r, 2) };
    })
    .filter((r) => r.name && r.name !== "(not set)")
    .sort((a, b) => b.sessions - a.sessions);
}

const FUNNEL_STEPS = [
  { event: "view_item", step: "Viewed a product" },
  { event: "add_to_cart", step: "Added to cart" },
  { event: "begin_checkout", step: "Started checkout" },
  { event: "purchase", step: "Bought" },
];

/** People per shopping step in order, or null when the site sends no product views. */
export function funnelSteps(report: Ga4Report) {
  const users = new Map((report.rows ?? []).map((r) => [r.dimensionValues?.[0]?.value, num(r, 0)]));
  if (!users.get("view_item")) return null;
  return FUNNEL_STEPS.map((s) => ({ step: s.step, users: users.get(s.event) ?? 0 }));
}

/**
 * Visits, signups (the sign_up event) and sales per campaign for one tagged source and medium, e.g. instagram / creator,
 * from the site's own Analytics property. Campaigns are returned as GA4 reports them.
 */
export async function campaignStats(
  auth: GoogleAuth,
  id: string,
  range: { start: string; end: string },
  source: string,
  medium: string,
  excludeHosts: string[] = [],
): Promise<Map<string, { visits: number; signups: number; sales: number; revenue: number }>> {
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`;
  const exact = (fieldName: string, value: string): Filter => ({ filter: { fieldName, stringFilter: { matchType: "EXACT", value } } });
  const tagged = allOf(exact("sessionSource", source), exact("sessionMedium", medium), excludedHostsFilter(excludeHosts));
  const [sessions, signups] = await Promise.all([
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [{ startDate: range.start, endDate: range.end }],
      dimensions: [{ name: "sessionCampaignName" }],
      metrics: [{ name: "sessions" }, { name: "ecommercePurchases" }, { name: "purchaseRevenue" }],
      dimensionFilter: tagged,
      limit: 200,
    }),
    googleRequest<Ga4Report>(auth, url, {
      dateRanges: [{ startDate: range.start, endDate: range.end }],
      dimensions: [{ name: "sessionCampaignName" }],
      metrics: [{ name: "eventCount" }],
      dimensionFilter: allOf(tagged, exact("eventName", "sign_up")),
      limit: 200,
    }),
  ]);
  const out = new Map<string, { visits: number; signups: number; sales: number; revenue: number }>();
  for (const r of sessions.rows ?? []) {
    const name = r.dimensionValues?.[0]?.value ?? "";
    out.set(name, { visits: num(r, 0), signups: 0, sales: num(r, 1), revenue: num(r, 2) });
  }
  for (const r of signups.rows ?? []) {
    const name = r.dimensionValues?.[0]?.value ?? "";
    const cur = out.get(name) ?? { visits: 0, signups: 0, sales: 0, revenue: 0 };
    out.set(name, { ...cur, signups: num(r, 0) });
  }
  return out;
}
