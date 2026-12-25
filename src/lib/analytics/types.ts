export type RangeKey = "7d" | "28d" | "90d" | "lastMonth";

/** Inclusive date range, both ends formatted as YYYY-MM-DD. */
export interface DateRange {
  start: string;
  end: string;
}

export interface PeriodRanges {
  current: DateRange;
  previous: DateRange;
}

/** A metric for the selected period alongside the period before it. */
export interface Delta {
  value: number;
  previous: number;
  /** Percent change vs. previous period, or null when there is nothing to compare. */
  change: number | null;
}

export interface GaData {
  /** False when the property has only part of the earlier period, so the two must not be compared. Missing: not known. */
  comparable?: boolean;
  totals: {
    users: Delta;
    pageViews: Delta;
    sessions: Delta;
    avgEngagementSec: Delta;
  };
  daily: { date: string; users: number; pageViews: number }[];
  channels: { name: string; sessions: number; share: number }[];
  topPages: { path: string; views: number; avgTimeSec: number }[];
  /** Orders and revenue from people who came from Google search (organic). Null when GA can't report it. */
  organicSales?: { orders: Delta; revenue: Delta; currency: string | null } | null;
  /** Pages where Google search visitors land, with the leads and sales they bring. Null when GA can't report it. */
  searchLandingPages?: { path: string; sessions: number; keyEvents: number; orders: number; revenue: number }[] | null;
  /** People on the site in the last 30 minutes. Null when GA can't report it or the tag is shared with other sites. */
  realtime?: { activeUsers: number; topScreens: { name: string; users: number }[]; at: string } | null;
  /** Visits by device, country and new vs returning, biggest first. Null when GA can't report them. */
  devices?: GaSplit[] | null;
  countries?: GaSplit[] | null;
  visitorTypes?: GaSplit[] | null;
  /** People who reached each shopping step. Null when the site sends no shopping events. */
  funnel?: { step: string; users: number }[] | null;
}

export interface GaSplit {
  name: string;
  sessions: number;
  /** Percent of sessions that were engaged. */
  engagementRate: number;
  orders: number;
}

export interface GscData {
  /** False when the property has only part of the earlier period, so the two must not be compared. Missing: not known. */
  comparable?: boolean;
  totals: {
    clicks: Delta;
    impressions: Delta;
    ctr: Delta;
    position: Delta;
  };
  daily: { date: string; clicks: number; impressions: number }[];
  topQueries: {
    query: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
  }[];
  topPages: { page: string; clicks: number; impressions: number }[];
  /** Early hourly numbers for the last 24 hours (Google may still revise them). Null when Google has none yet. */
  fresh?: GscFresh | null;
  /** Search traffic split by device, biggest first. */
  devices?: { device: string; clicks: number; impressions: number; ctr: number; position: number }[];
  /** How results showed in Google (rich results like product details or FAQs), biggest first. */
  appearances?: { type: string; clicks: number; impressions: number }[];
}

export interface GscFresh {
  clicks: number;
  impressions: number;
  /** How many hours of data the totals cover (up to 24). */
  hours: number;
  /** Start of the newest hour Google has reported, as an ISO time. */
  latestHour: string;
}

export type SourceStatus = "live" | "demo" | "error";

export interface SourceResult<T> {
  status: SourceStatus;
  range: DateRange;
  data: T | null;
  error?: string;
  /** Deep link to the source tool for this property. */
  openUrl?: string;
}

export type IntegrationStatus =
  | "connected"
  | "demo"
  | "error"
  | "coming_soon"
  | "setup";

export interface IntegrationInfo {
  id: string;
  name: string;
  description: string;
  status: IntegrationStatus;
  detail?: string;
}

export interface ConnectionInfo {
  /** How data is pulled: a signed in Google account, a server service account, or not at all. */
  mode: "oauth" | "service_account" | "none";
  /** Whether "Connect with Google" is set up on the server. */
  oauthAvailable: boolean;
  /** Whether the Google Client ID and secret can be entered in Settings. */
  canSaveClient: boolean;
  /** The address to register in Google Cloud as the OAuth redirect URI. */
  redirectUri: string;
  email?: string;
  gaPropertyId?: string;
  gscSiteUrl?: string;
}

export interface PropertyOptions {
  ga: { items: { id: string; name: string; account: string }[]; error?: string };
  gsc: { items: string[]; error?: string };
}

export interface OverviewResponse {
  /** email: the person signed in; ownerEmail: the business's main sign in; business: the business id. */
  account?: { email: string; ownerEmail?: string; role?: "owner" | "member"; business?: string; admin: boolean; company?: string | null };
  generatedAt: string;
  rangeKey: RangeKey;
  ga: SourceResult<GaData>;
  gsc: SourceResult<GscData>;
  connection: ConnectionInfo;
  integrations: IntegrationInfo[];
}
