import { accountsDueForAuthorityCoach, markAuthorityTried, readAuthorityPlan, runAuthorityCoach } from "./autopilot/authority-coach";
import { markSharePosted, readShareKits } from "./autopilot/share-kit";
import { accountsDueForCompetitors, competitorsWaiting, markCompetitorsTried, pagesWorkedOn, readCompetitors, runCompetitors } from "./autopilot/competitors";
import { accountsDueForAiVisibility, aiVisibilityWaiting, askAgainWithChatGpt, checkOpenAiKey, markAiVisibilityTried, readAiVisibility, runAiVisibility, topSources } from "./autopilot/ai-visibility";
import { accountsDueForIdeas, markIdeasTried, runIdeaFinder } from "./autopilot/idea-finder";
import { accountsDueForBrokenLinks, markBrokenLinksChecked, runBrokenLinks } from "./autopilot/broken-links";
import { siteFor } from "./autopilot/site-source";
import { accountsDueForPrune, markPruneTried, runPruner } from "./autopilot/pruner";
import { accountsDueForStrategy, liveStatus, markStrategyTried, readStrategy, runStrategist } from "./autopilot/strategist";
import { inspect } from "./autopilot/inspector";
import { accountsDueForDrafts, accountsDueForLinkCheck, checkWonLinks, drafterHealth, findProspects, isTurnedDown, markDraftTried, markDraftsMade, pickForDrafts, prospectsDue, readProspects, saveDrafts, setProspectStatus, type OutreachDraft, type Prospect, type ProspectStatus } from "./autopilot/backlinks";
import { backfillDifficulty, difficulties } from "./autopilot/difficulty";
import { authorityOf, authorityReady, checkOprKey, forgetOprKey, readAuthorityHistory, recordAuthority, rivals } from "./autopilot/authority";
import { readStatus, report } from "./autopilot/status";
import { findContactEmail } from "./autopilot/contact-finder";
import { checkKeKey } from "./autopilot/keywords-everywhere";
import { RANKING_ONLY } from "./focus";
import { accountsDueForWeeklyReport, lastEmailError, weeklyReportData, retestEmail, sendEmail, sendUrgentAlerts, sendWeeklyReport } from "./autopilot/alerts";
import { withVolumes } from "./autopilot/keyword-boost";
import { forSite } from "./autopilot/usage";
import { trafficCheck } from "./autopilot/guards";
import { updateRollingOut } from "./autopilot/google-updates";
import { isSabbath } from "./autopilot/sabbath";
import crypto from "crypto";
import { createMcpKey, mcpKeyStatus, revokeMcpKey } from "./mcp";
import { accountEmail, cleanEmail, currentAccount, extraAdmins, isAdminEmail, readCookie, saveExtraAdmins, sessionCookie, upsertAccount, type Account } from "./accounts";
import { acceptInvite, declineInvite, inviteMember, MEMBER_GOOGLE_REFUSAL, memberRefusal, OWNER_ONLY, ownBusinessId, removeMember, signInLanding, switchRole, teamView } from "./members";
import { accountsDueForAudit, auditPass } from "./autopilot/site-audit";
import { accountsDueForStoreAudit, applyPriceFix, runStoreAudit, storeAuditView, takeRunNow } from "./autopilot/store-audit";
import { accountsDueForConversion, applyConversionMove, conversionView, runConversion } from "./autopilot/conversion";
import { accountsDue as accountsDueForSpeed, applyImage, runImages, runSpeed, speedView } from "./autopilot/speed";
import { bulkJournalists, countExisting, deleteTemplate, importJournalists, journalistsByIds, listJournalists, parseListQuery, saveTemplate } from "./autopilot/press-list";
import { IMPORT_MAX_ROWS } from "./autopilot/press-import";
import {
  accountsDueForMediaRequests,
  accountsDueForPress,
  dismissPaid,
  dismissRequest,
  draftAnswer,
  draftPitch,
  outreachView,
  runMediaRequests,
  runPress,
  addManualJournalist,
  itemId,
  pressTables,
  journalistAction,
  takeFindNow,
} from "./autopilot/press";
import { accountsDueForBusiness, detectSiteTypes, learnBusiness } from "./autopilot/business-profile";
import { accountsDueForInspection, accountsDueForRescue, accountsDueForRun, markRescueTried, rescueUnindexed, autopilotHistory, logChange, markSuggestion, approveChange, revertChange, runAutopilot } from "./autopilot/engine";
import { manualSite } from "./autopilot/site-source";
import { accountsDueForKeywords, faithAllowed, readSiteKeywords, refreshSiteKeywords, workableSearch } from "./autopilot/site-keywords";
import { addTarget, matchTargetPages, readTargets, removeTarget } from "./autopilot/targets";
import { deleteWp, saveWp, wpHello } from "./autopilot/wordpress";
import { deleteConnectionFor, saveConnectionFor } from "./autopilot/connections";
import { connectWebflow } from "./autopilot/webflow";
import { connectWix } from "./autopilot/wix";
import { accountForSiteKey, checkSnippet, removeSnippet, SNIPPET_JS, snippetData, snippetInstalled, snippetKey, snippetTag } from "./autopilot/snippet";
import { draftSegment, searchContacts, addActivity, archiveContact, archivedContacts, contactFromLead, contactTimeline, crmView, deleteActivity, deleteTemplate as deleteCrmTemplate, forgetLeadCopies, addFileLink, deleteFile as deleteCrmFile, filesFor, readFile as readCrmFile, uploadFile, discardDraft, draftDueEmails, draftEmail, accountsDueForCrm, addDueFollowUps, addStock, closeStock, contactOrders, countStock, digestFor, markCrmUpkeep, markDigest, readCrmSettings, saveCrmSettings, setCountPaid, stockFor, stockSummary, emailContact, importContacts, logEmail, moveContact, saveContact, saveStages, saveTemplate as saveCrmTemplate, setTaskDone } from "./crm";
import { sendNow, addCrmPeople, addTyped, crmCandidates, saveAudience, tagSubscribers, accountsDueForWeekly, newsletterMetrics, recordEvent, runWeekly, accountsDueForNewsletter, approveCampaign, deleteCampaign, draftFromLatestArticle, escapeHtml as escapeNewsletter, importFromShopify, importList, newsletterView, ownerUnsubscribe, retryCampaign, runNewsletter, saveCampaign, saveNewsletterSettings, sendTest, stopCampaign, subscriberByToken, unsubscribeByToken, verifySvix, webhookSecretFor } from "./newsletter";
import { accountsWithWaitingLeads, leadAccounts, leadEmails, cleanLead, forgetLeadEmail, forgetShopLeads, fromSite, keepLead, leadsForEmail, leadsView, syncLeads } from "./autopilot/leads";
import { crawlSite } from "./site-crawl";
import { claimReport, claimScanDue, scanSiteClaims, scanStoreClaims } from "./autopilot/claim-scan";
import { overlapReport, overlapScanDue, scanOverlap } from "./autopilot/overlap-scan";
import { applyLinkFix, describeFix, findLinkFixes, linkFixDue, markLinkFixChecked } from "./autopilot/link-fixer";
import {
  aiProvider,
  autopilotView,
  readAccountAutopilot,
  readPlatformSettings,
  saveAccountAutopilot,
  savePlatformSettings,
} from "./autopilot/settings";
import {
  authorizeUrl,
  completeInstall,
  normalizeShopDomain,
  shopName,
  SHOPIFY_STATE_COOKIE,
  verifyCallbackHmac,
  verifyWebhookHmac,
} from "./autopilot/shopify";
import { appStatuses } from "./autopilot/apps";
import { accountsDueForHealth, checkHealth, healthReport } from "./autopilot/health";
import { cleanReport, saveClientError } from "./autopilot/client-errors";
import { heartbeatEnd, heartbeatStart, judgeHeartbeat, readHeartbeat } from "./autopilot/heartbeat";
import { checkSerpKey, fetchSerp } from "./autopilot/serp";
import { accountsDueForTracking, rankWatch, trackRanks } from "./autopilot/tracking";
import { expireReviews, markReviewed, readReviewer, reviewList, saveReviewer } from "./autopilot/expert-review";
import { readScorecard } from "./autopilot/scorecard";
import { postNote, pruneBoard, readBoard, syncNeeds } from "./autopilot/team";
import { accountsDueForFinder, isoWeek, runFinder } from "./autopilot/prospect-finder";
import { accountsDueForSiteWatch, runSiteWatch } from "./autopilot/site-watch";
import { checkAiKey, cleanPlan, endRest, ownerApproves, writeOutreach } from "./autopilot/writer";
import { deleteConnection, getConnection, saveConnection, signInAvailable, STATE_COOKIE, type Connection } from "./connection";
import { ensureSchema, sql } from "./db";
import { isRangeKey } from "./dates";
import { ADS_OAUTH_SCOPES, exchangeAuthCode, OAUTH_SCOPES, revokeToken, SETUP_SCOPES } from "./google-auth";
import { chartFromUrl } from "./autopilot/report-email";
import { authorizeUrl as threadsAuthorizeUrl, confirmPending, dropPending, exchangeThreadsCode, freshLink, getThreads, holdThreads, readPending, postsThisWeek, postToThreads, removeThreads, refreshDueThreads, removeThreadsUser, setThreadsAuto, setThreadsAutoReply, threadsPosts, WEEKLY_POST_CAP } from "./threads";
import { landingNotes } from "./landing";
import { accountsDueForCreators, addCreator, recordCreatorGrant, creatorsView, dismissCreator, draftCreatorMessage, runCreatorFinder } from "./creators";
import { accountsDueForCommunities, communityLine, readCommunities, refreshCommunities } from "./communities";
import { accountsDueForSocial, approvePost, approveReply, REPLY_DAILY_CAP, runSocialAgent, skipPost, skipReply, socialDrafts } from "./social-agent";
import { DAILY_SEND_CAP, getGmail, GMAIL_OAUTH_SCOPES, GMAIL_SEND_SCOPE, removeGmail, sameOwner, saveGmail, sendOneEmail, sentToday } from "./gmail";
import { KEYWORD_LANGUAGES, KEYWORD_LOCATIONS } from "./keyword-options";
import {
  explainAdsError,
  keywordIdeas,
  keywordStatus,
  keywordVolumes,
  saveAdsSettings,
  savePlatformAdsToken,
  type KeywordQuery,
} from "./keywords";
import { getOAuthClient, saveOAuthClient } from "./oauth-client";
import { adminAppUrl, embeddedAccount, googleLinkTicket, LINK_FINISH_MS, readLinkTicket, ticketFor, useLinkTicket } from "./embedded";
import {
  applyCreatorGrant,
  confirmFacebookPending,
  dropFacebookPending,
  exchangeFacebookCode,
  facebookAuthorizeUrl,
  getFacebook,
  holdFacebook,
  metaPosts,
  metaPostsThisWeek,
  metaSkips,
  postToMeta,
  readFacebookPending,
  removeFacebook,
  removeFacebookUser,
  setFacebookAuto,
  SOCIAL_WEEKLY_CAP,
} from "./facebook";
import { setupGoogle } from "./google-setup";
import { autoMatch, onboardingStatus } from "./onboarding";
import { getOverview } from "./overview";
import { ABOUT_FIELDS, assertPublicUrl, bareDomain, DEFAULT_SELLS, healthRulesApply, readProfile, saveAbout, saveProfile, siteBrief } from "./profile";
import { listProperties } from "./properties";
import { addKeywords, bestPageForTopic, createList, deleteList, findOpportunities, getLists, gscSearchCount, removeKeyword, THIN_GSC, trackRankings } from "./seo-tools";
import type { Opportunity } from "./seo-types";

/**
 * Every API route as a plain web handler (Request in, Response out), shared
 * by the Next.js routes and the Neon Function. Customers are identified by
 * the signed session cookie set when they sign in with Google; all data is
 * scoped to their account.
 */

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });

const message = (err: unknown) => (err instanceof Error ? err.message : String(err));

/**
 * What the browser is told about an unexpected failure. Plain errors the app
 * throws on purpose carry a message written for the owner and are shown;
 * anything else (a database or network error, a bug) is logged in full and
 * the browser gets a plain sentence, so no internal detail leaks.
 */
export function publicError(err: unknown, where = "request"): string {
  const plain = err instanceof Error && err.name === "Error" && !("code" in err) && err.constructor === Error;
  if (plain) return err.message;
  console.error(`${where} failed: ${err instanceof Error ? `${err.name}: ${err.message}` : String(err)}`);
  return "Something went wrong on our side. Please try again in a minute.";
}

/** The public address of the app. Set APP_URL when it sits behind a proxy. */
export function appOrigin(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}

export const redirectUri = (req: Request) => `${appOrigin(req)}/api/auth/google/callback`;
const shopifyRedirectUri = (req: Request) => `${appOrigin(req)}/api/shopify/callback`;

function tempCookie(req: Request, name: string, value: string, maxAge: number): string {
  const secure = appOrigin(req).startsWith("https:") ? "; Secure" : "";
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function redirect(location: string, ...cookies: string[]): Response {
  const headers = new Headers({ Location: location });
  cookies.forEach((c) => headers.append("Set-Cookie", c));
  return new Response(null, { status: 302, headers });
}

const signedOut = () => json({ error: "Please sign in.", signedIn: false }, 401);

/** Runs a handler only for a signed-in account. */
/** The signed-in account: the session cookie, or inside Shopify admin the store's session token. */
async function accountOf(req: Request): Promise<Account | null> {
  return (await currentAccount(req)) ?? (await embeddedAccount(req));
}

async function withAccount(req: Request, run: (account: Account) => Promise<Response>): Promise<Response> {
  let account: Account | null;
  try {
    account = await accountOf(req);
  } catch (err) {
    console.error(`sign in check failed: ${message(err)}`);
    return json({ error: "Something went wrong on our side. Please try again in a minute." }, 500);
  }
  if (!account) return signedOut();
  try {
    // What this request spends (AI, Google results) is counted for this site.
    return await forSite(account.id, () => run(account));
  } catch (err) {
    return json({ error: publicError(err, new URL(req.url).pathname) }, 500);
  }
}

/**
 * True for anyone signed in to a business other than its own main sign in (a team member, or a platform owner acting
 * with owner rights there). The business's Google connection, Disconnect and Leave always follow the real person.
 */
const notMainSignIn = (a: Pick<Account, "email" | "ownerEmail"> | null | undefined): boolean =>
  Boolean(a && a.email.toLowerCase() !== a.ownerEmail.toLowerCase());

const withAdmin = (req: Request, run: (account: Account) => Promise<Response>) =>
  withAccount(req, (a) => (a.admin ? run(a) : Promise.resolve(json({ error: "Only the platform owner can do this." }, 403))));

/** Connections, autopilot settings, publishing, sending and spending: the business's main sign in only, never a team member. */
const ownerOnly = (req: Request, run: (account: Account) => Promise<Response>) =>
  withAccount(req, (a) => (a.role === "member" ? Promise.resolve(json({ error: OWNER_ONLY }, 403)) : run(a)));

/** A shared endpoint's action that only the main sign in may take: the refusal, or null. */
const refuseMember = (a: Account, area: string, action: unknown) => {
  const why = memberRefusal(a.role, area, action);
  return why ? json({ error: why }, 403) : null;
};

// ---------- session and Google sign-in ----------

export async function session(req: Request): Promise<Response> {
  const account = await accountOf(req).catch(() => null);
  return json({
    signedIn: Boolean(account),
    // The person signed in, and the business's main sign in (the same for its owner).
    email: account?.email,
    ownerEmail: account?.ownerEmail,
    role: account?.role,
    admin: account?.admin ?? false,
    signInAvailable: await signInAvailable().catch(() => false),
  });
}

/** Sends the visitor to Google. purpose=ads is the owner's one-time Google Ads connection. */
export async function authStart(req: Request): Promise<Response> {
  const client = await getOAuthClient();
  if (!client || !(await signInAvailable())) {
    return redirect(`${appOrigin(req)}/analytics?auth_error=Sign+in+is+not+set+up+yet`);
  }
  const asked = new URL(req.url).searchParams.get("purpose");
  // "setup" adds the permissions "Set it up for me" needs, on top of what was already granted.
  // "recrawl" adds only permission to manage Search Console, so the app can ask Google to look at changed pages sooner.
  // "gmail" is the optional "Allow sending from Gmail" step: its own token with only permission to send, kept apart.
  const purpose = asked === "ads" ? "ads" : asked === "setup" ? "setup" : asked === "recrawl" ? "recrawl" : asked === "gmail" ? "gmail" : "signin";
  if (purpose === "ads" && !(await currentAccount(req))?.admin) {
    return redirect(`${appOrigin(req)}/analytics?auth_error=Only+the+platform+owner+can+connect+Google+Ads`);
  }
  // A team member may sign in again (to switch Google accounts); every purpose that adds Google access is refused.
  const linkAsked = Boolean(new URL(req.url).searchParams.get("link"));
  if (purpose !== "ads" && (purpose !== "signin" || linkAsked) && notMainSignIn(await currentAccount(req).catch(() => null))) {
    return redirect(`${appOrigin(req)}/analytics?auth_error=${encodeURIComponent(MEMBER_GOOGLE_REFUSAL)}`);
  }
  // From inside Shopify admin: a signed ticket says which account the Google connection is for.
  const ticket = new URL(req.url).searchParams.get("link");
  const linked = purpose !== "ads" && readLinkTicket(ticket)?.purpose === "google" ? `link~${ticket}` : purpose;
  // Sending from Gmail is always for an account already signed in, through a link ticket.
  if (purpose === "gmail" && !linked.startsWith("link~")) {
    return redirect(`${appOrigin(req)}/analytics?auth_error=Please+start+again+from+Backlinks`);
  }
  const state = `${purpose === "gmail" ? "gmail~" : ""}${linked}.${crypto.randomBytes(16).toString("hex")}`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: (purpose === "ads"
      ? ADS_OAUTH_SCOPES
      : purpose === "setup"
        ? [...OAUTH_SCOPES, ...SETUP_SCOPES]
        : purpose === "recrawl"
          ? [...OAUTH_SCOPES, "https://www.googleapis.com/auth/webmasters"]
          : purpose === "gmail"
            ? GMAIL_OAUTH_SCOPES
            : OAUTH_SCOPES
    ).join(" "),
    // The Gmail token carries only permission to send, never the Search Console and Analytics access.
    ...(purpose === "gmail" ? {} : { include_granted_scopes: "true" }),
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  return redirect(url.toString(), tempCookie(req, STATE_COOKIE, state, 600));
}

/** Google redirects here. Signs the customer in (creating the account) and saves their connection. */
export async function authCallback(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const clearState = tempCookie(req, STATE_COOKIE, "", 0);
  const back = (p: Record<string, string>, ...cookies: string[]) =>
    redirect(`${appOrigin(req)}/analytics?${new URLSearchParams(p)}`, clearState, ...cookies);

  const error = params.get("error");
  if (error) return back({ auth_error: error === "access_denied" ? "Google access was not granted" : error });

  const state = params.get("state");
  const code = params.get("code");
  // Back from accepting Google Analytics' terms (Set it up for me): no sign in to finish, just continue setup.
  if (!code && !state) return redirect(`${appOrigin(req)}/analytics?ga_ready=1`, clearState);
  if (!code || !state || state !== readCookie(req, STATE_COOKIE)) {
    return back({ auth_error: "The sign in link expired. Please try again." });
  }

  try {
    const { refreshToken, email, scope, verified } = await exchangeAuthCode(code, redirectUri(req));
    if (!refreshToken || !email) throw new Error("Google didn't return the needed access. Please try again.");

    const gmail = state.startsWith("gmail~");
    if (gmail && !scope.split(" ").includes(GMAIL_SEND_SCOPE)) {
      // The owner unticked sending on Google's screen: nothing is saved. Not revoked, since on the same
      // Google account that could also end the Search Console and Analytics access.
      return back({ auth_error: "Sending from Gmail was not allowed. Nothing changed." });
    }

    if (state.startsWith("ads.")) {
      if (!(await currentAccount(req))?.admin) throw new Error("Only the platform owner can connect Google Ads.");
      await savePlatformAdsToken(refreshToken);
      return back({ connected: "ads" });
    }

    const linkState = gmail ? state.slice(6) : state;
    const ticketed = linkState.startsWith("link~") ? readLinkTicket(linkState.slice(5, linkState.lastIndexOf(".")), LINK_FINISH_MS) : null;
    const link = ticketed?.purpose === "google" ? ticketed : null;
    if (linkState.startsWith("link~") && !link) throw new Error("The link from Shopify expired. Please try again from the app.");
    if (gmail && !link) throw new Error("Please start again from Backlinks.");
    if (link) {
      // A ticket only attaches Google to the account it was made for, in a browser that isn't signed in to another account,
      // and once: a link someone else sends can't capture this browser's Google connection for their account.
      const here = await currentAccount(req).catch(() => null);
      // A team member never changes the business's Google connection, whatever ticket reaches this browser.
      if (notMainSignIn(here) && here!.id === link.accountId) throw new Error(MEMBER_GOOGLE_REFUSAL);
      // Only a ticket made from a signed in browser is tied to that session; one made inside Shopify admin has no cookie to match.
      if (link.session && here && here.id !== link.accountId) throw new Error("This browser is signed in to a different account. Connect Google from inside that account instead.");
      if (link.session && !here) throw new Error("Please sign in again, then connect Google from the app.");
      if (!(await useLinkTicket(link))) throw new Error("That link was already used. Please start again from the app.");
    }
    if (gmail && link) {
      // Only the owner's own Google account: the one this account signs in or connected Google with.
      // So a link someone else sends can't put a stranger's Gmail on their account.
      // Another address counts only at the domain Google verified the owner controls (their Search Console property).
      const [owner, main] = await Promise.all([accountEmail(link.accountId), getConnection(link.accountId).catch(() => null)]);
      if (!sameOwner(email, [owner, main?.email], main?.gscSiteUrl ? domainOf(main.gscSiteUrl) : null, verified)) {
        throw new Error("Send from the Google account you use for the app, or another address at your own website domain.");
      }
      // Saved on its own: the Search Console and Analytics connection is left as it was.
      await saveGmail(link.accountId, { refreshToken, email });
      return redirect(link.returnTo || `${appOrigin(req)}/analytics`, clearState);
    }
    // Accounts are found by email, so only an address Google has verified may sign in to one.
    if (!link && !verified) throw new Error("Google hasn't verified this email address yet. Verify it with Google, then sign in again.");
    // Keep the properties already chosen when a customer signs in again; find the rest by the store's domain.
    const keepToken = async (accountId: string) => {
      const previous = await getConnection(accountId).catch(() => null);
      const conn = { refreshToken, email, gaPropertyId: previous?.gaPropertyId, gscSiteUrl: previous?.gscSiteUrl };
      await saveConnection(accountId, conn);
      await autoMatch(accountId, conn).catch(() => undefined);
      return previous;
    };
    if (link) {
      await keepToken(link.accountId);
      // Back into Shopify admin when the sign in started there.
      return redirect(link.returnTo || `${appOrigin(req)}/analytics`, clearState);
    }
    // Where this person lands: their own business, or one they accepted an invite to (never on an invite alone).
    const person = email.toLowerCase();
    const landing = await signInLanding(person);
    let accountId: string;
    let previous: Awaited<ReturnType<typeof getConnection>> | null = null;
    if (landing.role === "owner") {
      accountId = (await upsertAccount(person)).id;
      previous = await keepToken(accountId);
    } else {
      accountId = landing.accountId!;
      // A member's Google token is never saved on the business they joined; only on a business of their own.
      if (landing.ownId) await keepToken(landing.ownId).catch((e) => console.error(`own business token save failed: ${message(e)}`));
    }
    const cookie = sessionCookie(req, accountId, person);
    // Signed in on the way to connecting WordPress: finish that now.
    if (readCookie(req, WP_PENDING_COOKIE)) return redirect(`${appOrigin(req)}/api/wordpress/connect`, clearState, cookie);
    return back(landing.role === "owner" && !previous ? { connected: "1" } : {}, cookie);
  } catch (err) {
    return back({ auth_error: message(err) });
  }
}

export async function logout(req: Request): Promise<Response> {
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, null) });
}

/** Removes the customer's Google connection and signs them out. A team member is only signed out. */
export async function disconnect(req: Request): Promise<Response> {
  return withAccount(req, async (account) => {
    if (notMainSignIn(account)) return json({ ok: true, signedOutOnly: true }, 200, { "Set-Cookie": sessionCookie(req, null) });
    const conn = await getConnection(account.id);
    if (conn) await revokeToken(conn.refreshToken);
    await deleteConnection(account.id);
    // Sending from Gmail ends with the Google connection.
    await removeGmail(account.id, conn?.email).catch((e) => console.error(`gmail removal failed: ${message(e)}`));
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(req, null) });
  });
}

async function anyAccounts(): Promise<boolean> {
  await ensureSchema();
  const [row] = await sql`SELECT 1 AS one FROM insights_accounts LIMIT 1`;
  return Boolean(row);
}

/** Saves the platform's Google OAuth client: by the admin, or once at first setup. */
export async function saveGoogleClient(req: Request): Promise<Response> {
  const account = await currentAccount(req).catch(() => null);
  if (!account?.admin) {
    // Without the owner signed in, only the very first setup: no client saved yet and no accounts at all.
    const setUp = Boolean(await getOAuthClient()) || (await anyAccounts());
    if (setUp) return json({ error: "Only the platform owner can do this." }, 403);
  }
  const body = await req.json().catch(() => ({}));
  const id = typeof body.clientId === "string"
    ? body.clientId.match(/[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com/)?.[0] ?? ""
    : "";
  const secret = typeof body.clientSecret === "string"
    ? body.clientSecret.replace(/^[\s\S]*?(GOCSPX-)/, "$1").replace(/\s+/g, "")
    : "";
  if (!id) return json({ error: "That doesn't look like a Client ID. It ends with .apps.googleusercontent.com" }, 400);
  if (secret.length < 10) return json({ error: "Paste the full Client secret from Google Cloud." }, 400);
  try {
    await saveOAuthClient({ id, secret });
    return json({ ok: true });
  } catch (err) {
    return json({ error: message(err) }, 400);
  }
}

// ---------- WordPress ----------

const WP_PENDING_COOKIE = "insights_wp_pending";

const escapeHtml = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A signed "yes, connect this site" for one signed in account, one site and key, for 15 minutes. */
const wpConfirmSig = (accountId: string, site: string, key: string, exp: number) =>
  crypto.createHmac("sha256", process.env.SESSION_SECRET ?? "").update(`wp-connect|${accountId}|${site}|${key}|${exp}`).digest("base64url");

export function wpConfirmToken(accountId: string, site: string, key: string, now = Date.now()): string {
  const exp = now + 15 * 60_000;
  return `${exp}.${wpConfirmSig(accountId, site, key, exp)}`;
}

export function wpConfirmValid(token: string | null, accountId: string, site: string, key: string, now = Date.now()): boolean {
  const [expText, sig] = (token ?? "").split(".");
  const exp = Number(expText);
  if (!sig || !Number.isFinite(exp) || exp < now) return false;
  const expected = wpConfirmSig(accountId, site, key, exp);
  return sig.length === expected.length && crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
}

/**
 * "Connect to Insights" in the WordPress plugin lands here with the site, its
 * private key and where to go back to. Signs in first if needed, then asks the
 * owner to confirm (a signed token tied to their session, so a link from
 * someone else can't connect a site on its own), checks the plugin answers
 * with that key, saves the connection and returns to WordPress.
 */
export async function wordpressConnect(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const pending = readCookie(req, WP_PENDING_COOKIE);
  const fromCookie = pending ? new URLSearchParams(pending) : null;
  const site = params.get("site") ?? fromCookie?.get("site") ?? "";
  const key = params.get("key") ?? fromCookie?.get("key") ?? "";
  const backTo = params.get("back") ?? fromCookie?.get("back") ?? "";
  const clear = tempCookie(req, WP_PENDING_COOKIE, "", 0);
  const toApp = (text: string) => redirect(`${appOrigin(req)}/analytics?auth_error=${encodeURIComponent(text)}`, clear);
  let origin: string;
  try {
    const u = new URL(site);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("not a web address");
    origin = u.origin;
  } catch {
    return toApp("That WordPress link was incomplete. Click Connect to Insights again.");
  }

  const account = await currentAccount(req).catch(() => null);
  if (account?.role === "member") return toApp(OWNER_ONLY);
  if (!account) {
    // Sign in first; the Google callback comes back here.
    const keep = new URLSearchParams({ site, key, back: backTo }).toString();
    return redirect(`${appOrigin(req)}/api/auth/google/start`, tempCookie(req, WP_PENDING_COOKIE, encodeURIComponent(keep), 900));
  }

  if (!wpConfirmValid(params.get("confirm"), account.id, site, key)) {
    // The owner says yes to this exact site first.
    const yes = `${appOrigin(req)}/api/wordpress/connect?${new URLSearchParams({ site, key, back: backTo, confirm: wpConfirmToken(account.id, site, key) })}`;
    const host = escapeHtml(new URL(site).host);
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Connect WordPress</title>
<style>body{margin:0;background:#F7F3EC;color:#2B2A27;font:16px/1.5 system-ui,sans-serif}main{max-width:480px;margin:12vh auto;padding:0 16px}a.b{display:inline-block;padding:10px 18px;border-radius:8px;background:#2B2A27;color:#fff;text-decoration:none;margin-right:12px}a{color:#2B2A27}</style></head>
<body><main><h1>Connect ${host}?</h1><p>This lets the SEO autopilot improve titles, descriptions and content on <strong>${host}</strong> for your account ${escapeHtml(account.email)}. Every change is listed in the app and can be undone.</p>
<p>Only continue if you just clicked Connect to Insights on your own WordPress site.</p>
<p><a class="b" href="${escapeHtml(yes)}">Connect this site</a><a href="${escapeHtml(`${appOrigin(req)}/analytics`)}">Cancel</a></p></main></body></html>`;
    const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "frame-ancestors 'none'", "Referrer-Policy": "no-referrer" });
    headers.append("Set-Cookie", clear);
    return new Response(html, { headers });
  }

  // Back to the site's own admin only (the exact same site), or the plugin's settings page there.
  const back = (p: Record<string, string>) => {
    let to: URL;
    try {
      to = new URL(backTo);
      if (to.origin !== origin) throw new Error("another site");
    } catch {
      to = new URL(`${origin}/wp-admin/options-general.php?page=insights-connector`);
    }
    for (const [k, v] of Object.entries(p)) to.searchParams.set(k, v);
    return redirect(to.toString(), clear);
  };
  try {
    await assertPublicUrl(site);
  } catch (err) {
    return toApp(message(err));
  }
  try {
    const hello = await wpHello(site, key);
    // The address the plugin reports must be the same site and public too.
    const home = hello.home && new URL(hello.home).origin === origin ? hello.home : site;
    await saveWp(account.id, { site: home, key, name: hello.name, seoPlugin: hello.seo_plugin });
    await saveProfile(account.id, { siteDomain: new URL(home).hostname, platform: "wordpress" });
    await autoMatch(account.id).catch(() => undefined);
    return back({ connected: "1" });
  } catch (err) {
    return back({ insights_error: publicError(err, "wordpress connect") });
  }
}

/** The WordPress plugin to download (served with the page assets). */
export async function wordpressPlugin(req: Request): Promise<Response> {
  const assets = (process.env.ASSET_BASE_URL ?? "").replace(/\/$/, "");
  return redirect(assets ? `${assets}/insights-connector.zip` : `${appOrigin(req)}/insights-connector.zip`);
}

export const wordpressDisconnect = (req: Request) =>
  ownerOnly(req, async (account) => {
    await deleteWp(account.id);
    return json({ settings: await autopilotView(account.id, account.admin) });
  });

// ---------- Webflow and Wix ----------

/** Webflow: a site token (Sites, Pages and CMS read and write) for the site at the account's domain. */
export const webflowConnect = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    const token = typeof b.token === "string" ? b.token.trim() : "";
    const profile = await readProfile(account.id);
    if (!profile.siteDomain) return json({ error: "Connect your website by its address first." }, 400);
    if (token.length < 20) return json({ error: "Paste the whole API token from Webflow." }, 400);
    try {
      await saveConnectionFor("webflow", account.id, await connectWebflow(token, profile.siteDomain));
      await saveProfile(account.id, { platform: "webflow" });
      return json({ settings: await autopilotView(account.id, account.admin) });
    } catch (err) {
      return json({ error: message(err) }, 400);
    }
  });

/** Wix: an API key with Wix Blog permissions, and the site's id. */
export const wixConnect = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    const apiKey = typeof b.apiKey === "string" ? b.apiKey.trim() : "";
    // The site id is the long id in the Wix dashboard address; accept the whole address too.
    const siteId = (typeof b.siteId === "string" ? b.siteId : "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i)?.[0] ?? "";
    if (apiKey.length < 20) return json({ error: "Paste the whole API key from Wix." }, 400);
    if (!siteId) return json({ error: "Paste the site id (or your Wix dashboard address, which contains it)." }, 400);
    if (!(await readProfile(account.id)).siteDomain) return json({ error: "Connect your website by its address first." }, 400);
    try {
      await connectWix({ apiKey, siteId });
      await saveConnectionFor("wix", account.id, { apiKey, siteId });
      await saveProfile(account.id, { platform: "wix" });
      return json({ settings: await autopilotView(account.id, account.admin) });
    } catch (err) {
      return json({ error: message(err) }, 400);
    }
  });

/** Disconnects WordPress, Webflow or Wix (changes go back to the fix list). */
export const siteDisconnect = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    if (b.kind === "webflow" || b.kind === "wix") await deleteConnectionFor(b.kind, account.id);
    else if (b.kind === "snippet") await removeSnippet(account.id);
    else await deleteWp(account.id);
    return json({ settings: await autopilotView(account.id, account.admin) });
  });

// ---------- the one-line snippet ----------

/** The snippet script sites load (public). */
export async function snippetScript(): Promise<Response> {
  return new Response(SNIPPET_JS, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}

/** What the snippet changes on one page (public, readable from any site). */
export async function snippetDataHandler(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const data = await snippetData(params.get("k") ?? "", params.get("u") ?? "/").catch(() => null);
  return new Response(JSON.stringify(data ?? {}), {
    status: data ? 200 : 404,
    headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" },
  });
}

/** The account's snippet tag and whether it's on the site. */
export const snippetStatus = (req: Request) =>
  withAccount(req, async (account) => {
    const siteKey = await snippetKey(account.id);
    return json({ tag: snippetTag(appOrigin(req), siteKey), installed: await snippetInstalled(account.id) });
  });

/** "Check installation": looks for the snippet on the live home page. */
export const snippetCheck = (req: Request) =>
  withAccount(req, async (account) => {
    const profile = await readProfile(account.id);
    if (!profile.siteDomain) return json({ error: "Connect your website by its address first." }, 400);
    const installed = await checkSnippet(account.id, profile.siteDomain);
    const siteKey = await snippetKey(account.id);
    return json({
      tag: snippetTag(appOrigin(req), siteKey),
      installed,
      error: installed ? undefined : `The snippet isn't on ${profile.siteDomain}'s home page yet. Publish your site after adding it, then check again.`,
      settings: await autopilotView(account.id, account.admin),
    });
  });

// ---------- inside Shopify admin ----------

export { APP_NAME } from "./onboarding";

/** The Shopify app's public key, for App Bridge on the embedded page. */
export async function embeddedAppKey(): Promise<string | null> {
  return (await readPlatformSettings()).shopifyClientId ?? null;
}

/**
 * A Google sign in link tied to this account: from inside Shopify admin it
 * opens at the top level and comes back into the app; purpose=setup also asks
 * for the "Set it up for me" permissions.
 */
export const googleLinkStart = (req: Request) =>
  withAccount(req, async (account) => {
    // Covers every Google link: connect, Set it up for me, recrawl, inside Shopify admin and Gmail.
    if (notMainSignIn(account)) return json({ error: MEMBER_GOOGLE_REFUSAL }, 403);
    const acct = await readAccountAutopilot(account.id);
    const embedded = Boolean(req.headers.get("authorization"));
    const back = embedded && acct.shopDomain ? await adminAppUrl(acct.shopDomain) : `${appOrigin(req)}/analytics`;
    const asked = new URL(req.url).searchParams.get("purpose");
    const purpose = asked === "setup" || asked === "recrawl" || asked === "gmail" ? `&purpose=${asked}` : "";
    // Made from a signed in browser: only that browser's session can finish it.
    const session = (await currentAccount(req).catch(() => null))?.id === account.id;
    return json({ url: `${appOrigin(req)}/api/auth/google/start?link=${encodeURIComponent(googleLinkTicket(account.id, back, session))}${purpose}` });
  });

/** "Set it up for me": creates Search Console and Analytics for a store that has neither. */
export const setupGoogleTools = (req: Request) =>
  withAccount(req, async (account) => {
    if (notMainSignIn(account)) return json({ error: MEMBER_GOOGLE_REFUSAL }, 403);
    // A new Analytics account comes back through the Google callback (an address the OAuth client already allows).
    const state = await setupGoogle(account.id, redirectUri(req));
    return json({ state, onboarding: await onboardingStatus(account.id, account.ownerEmail) });
  });

// ---------- onboarding ----------

/** The setup checklist, with the owner access message when needed. */
export const onboarding = (req: Request) => withAccount(req, async (account) => json(await onboardingStatus(account.id, account.ownerEmail)));

/** Saves what the business is (and hides or shows the checklist). */
export const saveOnboardingProfile = (req: Request) =>
  withAccount(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    await saveProfile(account.id, {
      brandName: typeof b.brandName === "string" ? b.brandName : undefined,
      businessType: typeof b.businessType === "string" ? b.businessType : undefined,
      gaExcludeHosts: typeof b.gaExcludeHosts === "string" ? b.gaExcludeHosts.split(",") : undefined,
      onboardingDismissed: typeof b.dismissed === "boolean" ? b.dismissed : undefined,
    });
    return json(await onboardingStatus(account.id, account.ownerEmail));
  });

/**
 * "Another website": any site the app reads but can't edit (WordPress, Wix,
 * custom...). Saves its address, reads its first pages and detects the
 * platform, then finds its Google properties.
 */
export const connectWebsite = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    const domain = bareDomain(typeof b.domain === "string" ? b.domain : "");
    if (!domain) return json({ error: "Enter your website address, like example.com." }, 400);
    try {
      await assertPublicUrl(`https://${domain}/`);
    } catch (err) {
      return json({ error: message(err) }, 400);
    }
    await saveProfile(account.id, { siteDomain: domain });
    const { platform } = await crawlSite(account.id, domain, 15);
    await saveProfile(account.id, { platform: platform ?? "custom" });
    // What kind of site it is, read from its own pages, so setup offers the types that fit it first.
    await detectSiteTypes(account.id).catch((e) => console.error(`site type reading failed: ${message(e)}`));
    await autoMatch(account.id).catch(() => undefined);
    return json(await onboardingStatus(account.id, account.ownerEmail));
  });

/** Looks for the Search Console and Analytics properties again (after the owner granted access). */
export const rematchProperties = (req: Request) =>
  ownerOnly(req, async (account) => {
    await autoMatch(account.id);
    return json(await onboardingStatus(account.id, account.ownerEmail));
  });

// ---------- analytics ----------

export async function overview(req: Request): Promise<Response> {
  return withAccount(req, async (account) => {
    const params = new URL(req.url).searchParams;
    const range = params.get("range");
    const profile = await readProfile(account.id, account.ownerEmail);
    const data = await getOverview(
      account.id,
      isRangeKey(range) ? range : "28d",
      await getConnection(account.id),
      redirectUri(req),
      params.get("refresh") === "1",
      profile.gaExcludeHosts
    );
    // The business the owner set up (its brand, else its site), shown instead of the sign in email.
    const company = profile.brandName?.trim() || profile.siteDomain || null;
    // email is the person signed in; ownerEmail the business's main sign in; business tells kept numbers apart per business.
    return json({
      ...data,
      account: { email: account.email, ownerEmail: account.ownerEmail, role: account.role, business: account.id, admin: account.admin, company },
    });
  });
}

export async function properties(req: Request): Promise<Response> {
  return ownerOnly(req, async (account) => {
    const conn = await getConnection(account.id);
    if (!conn) return json({ error: "Sign in with Google again." }, 401);
    return json(await listProperties({ kind: "oauth", refreshToken: conn.refreshToken }));
  });
}

/** Saves which GA4 property and Search Console site the dashboard reads. */
export async function saveSettings(req: Request): Promise<Response> {
  return withAccount(req, async (account) => {
    if (notMainSignIn(account)) return json({ error: MEMBER_GOOGLE_REFUSAL }, 403);
    const conn = await getConnection(account.id);
    if (!conn) return json({ error: "Sign in with Google again." }, 401);
    const body = await req.json().catch(() => ({}));
    const gaPropertyId = typeof body.gaPropertyId === "string" ? body.gaPropertyId.trim() : "";
    const gscSiteUrl = typeof body.gscSiteUrl === "string" ? body.gscSiteUrl.trim() : "";
    if (gaPropertyId && !/^\d+$/.test(gaPropertyId)) {
      return json({ error: "That Google Analytics property ID doesn't look right." }, 400);
    }
    await saveConnection(account.id, { ...conn, gaPropertyId: gaPropertyId || undefined, gscSiteUrl: gscSiteUrl || undefined });
    return json({ ok: true });
  });
}

// ---------- keyword research (runs on the platform's Google Ads account) ----------

export const keywordSetup = (req: Request) =>
  withAccount(req, async (account) => json(await keywordStatus(account.admin)));

export const saveKeywordSettings = (req: Request) =>
  withAdmin(req, async () => {
    const body = await req.json().catch(() => ({}));
    const pick = (k: string) => (typeof body[k] === "string" ? body[k] : undefined);
    const developerToken = pick("developerToken")?.replace(/\s+/g, "");
    if (developerToken !== undefined && developerToken.length < 15) {
      return json({ error: "Paste the full developer token from Google Ads (Admin, then API Center)." }, 400);
    }
    await saveAdsSettings({ developerToken, customerId: pick("customerId"), loginCustomerId: pick("loginCustomerId") });
    return json({ ok: true });
  });

function readKeywordQuery(body: Record<string, unknown>): KeywordQuery {
  const list = Array.isArray(body.keywords)
    ? body.keywords
    : typeof body.keywords === "string"
      ? body.keywords.split(/[,\n]/)
      : [];
  const geo = typeof body.geo === "string" && KEYWORD_LOCATIONS.some((l) => l.id === body.geo) ? body.geo : "2840";
  const language = typeof body.language === "string" && KEYWORD_LANGUAGES.some((l) => l.id === body.language)
    ? body.language
    : "1000";
  return {
    keywords: list.map((k) => String(k).trim()).filter(Boolean),
    url: typeof body.url === "string" && body.url.trim() ? body.url.trim() : undefined,
    geo,
    language,
  };
}

/** Customers get a plain message; the platform owner gets the exact reason. */
const keywordError = (account: Account, err: unknown) =>
  json({ error: account.admin ? explainAdsError(err) : "Keyword data isn't available right now. Please try again later." }, 502);

export const keywordIdeasHandler = (req: Request) =>
  withAccount(req, async (account) => {
    const q = readKeywordQuery(await req.json().catch(() => ({})));
    if (!q.keywords.length && !q.url) return json({ error: "Enter a keyword or a website address." }, 400);
    try {
      // Keywords Everywhere credits are the platform owner's. Another customer's site is never looked into.
      const extra = account.admin && (!q.url || !(await (await import("./autopilot/clients")).otherClient((await readProfile(account.id)).siteDomain ?? ""))(q.url));
      return json({ ideas: await keywordIdeas(q, extra) });
    } catch (err) {
      return keywordError(account, err);
    }
  });

export const keywordVolumesHandler = (req: Request) =>
  withAccount(req, async (account) => {
    const q = readKeywordQuery(await req.json().catch(() => ({})));
    if (!q.keywords.length) return json({ error: "There are no keywords to look up yet." }, 400);
    try {
      return json({ ideas: await keywordVolumes(q) });
    } catch (err) {
      return keywordError(account, err);
    }
  });

// ---------- SEO tools ----------

export const opportunities = (req: Request) =>
  withAccount(req, async (account) => {
    const conn = await getConnection(account.id);
    if (!conn) return json({ error: "Sign in with Google again." }, 401);
    const range = new URL(req.url).searchParams.get("range");
    try {
      let failed = false;
      const found = conn.gscSiteUrl ? await findOpportunities(conn, isRangeKey(range) ? range : "28d").catch((e) => ((failed = true), console.error("opportunities:", message(e)), [])) : [];
      if (found.length) {
        // How many people search for each, so the ones worth moving up stand out.
        const sized = await withVolumes(found).catch((): (Opportunity & { monthlySearches?: number })[] => found);
        return json({ opportunities: sized.map(({ monthlySearches, ...o }) => ({ ...o, volume: monthlySearches ?? null })), source: "search-console" });
      }
      // Search Console has nothing yet: the searches each page should win, from Keyword Planner, with today's Google position.
      return json({ opportunities: await plannerOpportunities(account.id, conn), source: "keyword-planner", failed });
    } catch (err) {
      return json({ error: message(err) }, 502);
    }
  });

/** Not on Google page one for a search: shown as page two or three. */
const OFF_PAGE_ONE = 25;

async function plannerOpportunities(accountId: string, conn: Connection): Promise<Opportunity[]> {
  let kws = await readSiteKeywords(accountId);
  if (!kws.length) {
    const profile = await readProfile(accountId);
    const domain = conn.gscSiteUrl ? domainOf(conn.gscSiteUrl) : profile.siteDomain;
    const { serperKey } = await readPlatformSettings();
    if (domain) kws = await refreshSiteKeywords(accountId, profile.brandName ?? domain.split(".")[0], serperKey, domain);
  }
  const ranks = new Map((await rankWatch(accountId)).map((r) => [r.query, r]));
  return kws
    .map((k) => {
      const r = ranks.get(k.keyword);
      return {
        query: k.keyword,
        page: (r?.url ?? k.page).split("#")[0],
        position: r ? (r.position ?? OFF_PAGE_ONE) : 0,
        impressions: 0,
        clicks: 0,
        ctr: 0,
        potentialClicks: Math.round(k.monthlySearches * 0.1),
        monthlySearches: k.monthlySearches,
        checked: Boolean(r),
        why: k.why,
        winnable: k.winnable,
        role: k.role ?? "main",
      };
    })
    .filter((o) => o.position !== 1)
    // Long tail main targets first; broad supporting searches after.
    .sort((a, b) => Number(a.role === "support") - Number(b.role === "support"));
}

/** "Rank for this": matches the search to a page, checks Google page one, and hands it to the autopilot. */
export const rankForThis = (req: Request) =>
  withAccount(req, async (account) => {
    const body = (await req.json().catch(() => ({}))) as { keyword?: string; monthlySearches?: number; remove?: boolean };
    const keyword = (body.keyword ?? "").trim();
    if (!keyword || keyword.length > 120) return json({ error: "Pick a search first." }, 400);
    if (body.remove) {
      await removeTarget(account.id, keyword);
      return json({ ok: true });
    }
    const [conn, profile, platform] = await Promise.all([getConnection(account.id), readProfile(account.id), readPlatformSettings()]);
    const ourDomain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? "");
    try {
      const found = await addTarget(account.id, keyword, { serperKey: platform.serperKey ?? null, ourDomain, monthlySearches: body.monthlySearches });
      return json({ ...found, articlesPerWeek: (await readAccountAutopilot(account.id)).articlesPerWeek });
    } catch (err) {
      return json({ error: message(err) }, 502);
    }
  });

/** The site's own authority (Open PageRank, 0 to 10), for SEO Tools. Null when no key is set. */
export const siteAuthority = (req: Request) =>
  withAccount(req, async (account) => {
    if (!(await authorityReady())) return json({ ready: false, domain: null, authority: null });
    const [conn, profile] = await Promise.all([getConnection(account.id), readProfile(account.id)]);
    const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? null);
    if (!domain) return json({ ready: true, domain: null, authority: null });
    const scores = await authorityOf([domain]).catch(() => new Map<string, number>());
    const authority = scores.get(domain.replace(/^www\./, "")) ?? null;
    const history = authority !== null ? await recordAuthority(account.id, authority).catch(() => []) : await readAuthorityHistory(account.id).catch(() => []);
    // Who beats you on the searches you're going after (main targets first, then the site's keyword list).
    const platform = await readPlatformSettings();
    let rivalList: Awaited<ReturnType<typeof rivals>> = [];
    if (platform.serperKey) {
      const [targets, siteKw] = await Promise.all([readTargets(account.id).catch(() => []), readSiteKeywords(account.id).catch(() => [])]);
      const keywords = [
        ...targets.filter((t) => t.role !== "support").map((t) => t.keyword),
        ...siteKw.filter((k) => k.role !== "support").map((k) => k.keyword),
      ];
      const key = platform.serperKey;
      rivalList = await rivals(account.id, keywords, domain, (q) => fetchSerp(key, q)).catch(() => []);
    }
    return json({ ready: true, domain, authority, history, rivals: rivalList });
  });

const FILLER = new Set("the and for with your you our are from that this what how why when best top".split(" "));

/** Backlink prospects (found on Google weekly) and outreach emails the owner sends. */
export const backlinkProspects = (req: Request) =>
  withAccount(req, async (account) => {
    const [platform, conn, profile] = await Promise.all([readPlatformSettings(), getConnection(account.id), readProfile(account.id)]);
    const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? null);
    const body = req.method === "POST" ? ((await req.json().catch(() => ({}))) as { url?: string; status?: string; refresh?: boolean }) : {};
    if (body.url && body.status && ["new", "contacted", "won", "skip"].includes(body.status)) {
      return json({ list: await setProspectStatus(account.id, body.url, body.status as ProspectStatus) });
    }
    let list = await readProspects(account.id);
    if (!platform.serperKey || !domain) return json({ list, error: !domain ? "Add your website first." : "Add a search results key (serper.dev) in platform keys first." });
    if (body.refresh || prospectsDue(list)) {
      try {
        list = await findProspects(account.id, platform.serperKey, domain, profile.brandName ?? null);
      } catch (e) {
        console.error(`backlinks failed: ${message(e)}`);
        // Plain words for the owner; the provider's own error text stays in the log.
        const plain = /^Add an AI key/.test(message(e)) ? message(e) : "New backlink sites couldn't be checked this time, so your list wasn't changed. It will try again on your next visit.";
        return json({ list, error: plain });
      }
    }
    return json({ list });
  });

/** Writes the outreach email for one listed site (checked by the second AI in writeOutreach) and finds its public address. */
async function composeOutreach(accountId: string, p: Prospect): Promise<OutreachDraft> {
  const [platform, conn, profile] = await Promise.all([readPlatformSettings(), getConnection(accountId), readProfile(accountId)]);
  const base = aiProvider(platform);
  if (!base) throw new Error("Add an AI key in platform keys first.");
  // The business in its own words, so the email fits it.
  const ai = { ...base, site: siteBrief(profile) };
  const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? "");
  // The page worth offering: the one already doing best on Google for this topic (real clicks),
  // else the page aimed at it with Rank for this.
  // The topic's meaningful words (filler like "the" and "for" dropped), matched as whole words.
  const words = p.topic.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !FILLER.has(w));
  const best = conn ? await bestPageForTopic(conn, words).catch(() => null) : null;
  const target = (await readTargets(accountId).catch(() => [])).find((t) => {
    const kw = new Set(t.keyword.split(/[^a-z0-9]+/));
    return t.page && words.length > 0 && words.every((w) => kw.has(w));
  });
  // The Broken Link Agent already picked the replacement page for a dead link.
  const ourPage = p.ourPage ?? best?.page ?? target?.page ?? null;
  // The address the site shows publicly, looked up while the email is written.
  const contactP = findContactEmail(p.url, p.domain).catch(() => null);
  // The owner reads and sends every email, so with one AI service the owner is the second check.
  const email = await ownerApproves(ai, () => writeOutreach(ai, {
    kind: p.kind,
    siteName: p.domain,
    pageTitle: p.title,
    pageUrl: p.url,
    ourSite: domain,
    ourBrand: profile.brandName ?? null,
    topic: p.topic,
    ourPage,
    brokenLink: p.brokenLink ?? null,
    anchor: p.anchor ?? null,
    // Only what the owner set in the site profile, never a guess.
    sells: profile.businessType ? siteBrief(profile).sells : null,
  }));
  return { subject: email.subject, body: email.body, to: await contactP, at: new Date().toISOString() };
}

/** Whether sending from the owner's Gmail is allowed, from which address, and how many were sent in the last day. */
export const gmailStatus = (req: Request) =>
  withAccount(req, async (account) => {
    const link = await getGmail(account.id).catch(() => null);
    return json({ connected: Boolean(link), email: link?.email ?? null, sentToday: link ? await sentToday(account.id).catch(() => 0) : 0, cap: DAILY_SEND_CAP });
  });

/** Sends one outreach email from the owner's Gmail. Only ever called by the owner's own Send click. */
export const gmailSendEmail = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = (await req.json().catch(() => ({}))) as { url?: string; to?: unknown; subject?: unknown; body?: unknown };
    const list = await readProspects(account.id);
    const p = list?.prospects.find((x) => x.url === b.url);
    if (!p) return json({ error: "That site isn't on the list anymore." }, 404);
    if (p.status !== "new") return json({ error: "This site is no longer in To do, so it wasn't sent." }, 409);
    const out = await sendOneEmail(account.id, { prospectUrl: p.url, to: b.to, subject: b.subject, body: b.body });
    if (!out.ok) return json({ error: out.error }, out.status);
    // Sent, so the site moves to Emailed on its own; the sent text is kept as its email.
    await saveDrafts(account.id, new Map([[p.url, { subject: String(b.subject).trim(), body: String(b.body).trim(), to: out.to, at: new Date().toISOString() }]]))
      .catch((e) => console.error(`sent email couldn't be kept on the site: ${message(e)}`));
    // When the mark can't be saved, the browser moves the row itself (list null) and the failure is logged.
    const updated = await setProspectStatus(account.id, p.url, "contacted").catch((e) => (console.error(`sent site couldn't be marked emailed: ${message(e)}`), null));
    return json({ ok: true, to: out.to, from: out.from, sentToday: out.sentToday, cap: DAILY_SEND_CAP, list: updated });
  });

/** Stops sending from Gmail: the saved access is deleted (see removeGmail for when Google is told too). */
export const gmailDisconnect = (req: Request) =>
  withAccount(req, async (account) => {
    if (notMainSignIn(account)) return json({ error: MEMBER_GOOGLE_REFUSAL }, 403);
    const conn = await getConnection(account.id).catch(() => null);
    await removeGmail(account.id, conn?.email);
    return json({ ok: true });
  });

export const backlinkEmail = (req: Request) =>
  withAccount(req, async (account) => {
    const { url } = (await req.json().catch(() => ({}))) as { url?: string };
    const list = await readProspects(account.id);
    const p = list?.prospects.find((x) => x.url === url);
    if (!p) return json({ error: "That site isn't on the list anymore." }, 404);
    try {
      const draft = await composeOutreach(account.id, p);
      // Kept on the site, so the email is still there next time the owner looks.
      await saveDrafts(account.id, new Map([[p.url, draft]])).catch((e) => console.error(`outreach draft couldn't be saved: ${message(e)}`));
      return json(draft);
    } catch (err) {
      return json({ error: message(err) }, /AI key/.test(message(err)) ? 400 : 502);
    }
  });

/**
 * The Outreach Drafter: each week writes the emails for the best open sites (up to three waiting at a time), so the
 * owner only reviews and sends them from their own email. Nothing is ever sent by the app.
 */
async function runOutreachDrafter(accountId: string): Promise<string> {
  const [qrow] = await sql`SELECT value FROM insights_settings WHERE key = ${`draft_queue:${accountId}`}`.catch(() => [] as { value: string | null }[]);
  const queue = qrow?.value ? (JSON.parse(qrow.value) as string[]) : [];
  const picks = pickForDrafts(await readProspects(accountId), undefined, queue);

  if (picks.length === 0) {
    await report("outreach-drafter", true);
    return "nothing new to write";
  }
  const drafts = new Map<string, OutreachDraft>();
  // A real fault (an AI outage, a limit, a missing key) and the checks turning down one site's email are different:
  // the second is the guardrails working, and that site is set aside for a week while the others are written.
  let fault: unknown = null;
  let turnedDown: unknown = null;
  const failed: string[] = [];
  // About two minutes per hour, so a slow AI never holds up the other agents; the rest is written next hour.
  const started = Date.now();
  let tried = 0;
  for (const p of picks) {
    if (tried && Date.now() - started > 120_000) break;
    tried++;
    // Only a site whose email couldn't be written safely is set aside; an AI outage or limit sets nothing aside.
    const d = await composeOutreach(accountId, p).catch((e) => (isTurnedDown(e) ? ((turnedDown = e), failed.push(p.url)) : (fault = e), null));
    if (d) drafts.set(p.url, d);
  }
  const saved = await saveDrafts(accountId, drafts);
  await markDraftTried(accountId, failed).catch(() => undefined);
  const left = picks.length - tried;
  // Queued sites leave the queue once written (or gone from the list); one that failed stays for the next try.
  if (queue.length) {
    // Kept: queued sites not written this time (not picked yet, or failed); dropped: written, or gone from the open list.
    const open = new Set(((await readProspects(accountId).catch(() => null))?.prospects ?? []).filter((p) => p.status === "new" && !p.draft).map((p) => p.domain));
    const still = queue.filter((d) => open.has(d));
    await sql`UPDATE insights_settings SET value = ${JSON.stringify(still)} WHERE key = ${`draft_queue:${accountId}`}`.catch(() => undefined);
  }
  // Any real fault is one the Inspector must see; so is a run where the checks turned down every email it wrote.
  const health = drafterHealth({ saved, turnedDown: failed.length, fault: fault ? message(fault) : null, turnedDownText: turnedDown ? message(turnedDown) : null });
  await report("outreach-drafter", health.ok, health.detail);
  const failure = fault ?? turnedDown;
  if (saved === 0 && failure && !left) throw failure;
  return `${left ? "partial: " : ""}${saved} ${saved === 1 ? "email" : "emails"} ready to review${left ? `, ${left} more next hour` : ""}`;
}

/** The business in its own words: read by the agents from the site, and edited by the owner (who then always wins). */
export const businessProfile = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
      const about = Object.fromEntries(ABOUT_FIELDS.map((k) => [k, typeof b[k] === "string" ? String(b[k]) : ""]));
      await saveAbout(account.id, about, "owner");
    }
    const p = await readProfile(account.id);
    return json({ about: p.about, source: p.aboutSource });
  });

/** The Strategist's plan for the week. POST with {refresh: true} plans again now (at most once a day). */
export const strategyReport = (req: Request) =>
  withAccount(req, async (account) => {
    let report = await readStrategy(account.id);
    const body = req.method === "POST" ? ((await req.json().catch(() => ({}))) as { refresh?: boolean }) : {};
    const fresh = report && Date.now() - Date.parse(report.at) < 24 * 3600 * 1000;
    if (body.refresh && !fresh) {
      const conn = await getConnection(account.id);
      const profile = await readProfile(account.id);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? "");
      let made: Awaited<ReturnType<typeof runStrategist>>;
      try {
        made = await runStrategist(account.id, conn, domain);
      } catch (err) {
        return json({ report, error: message(err) }, 502);
      }
      if (!made) {
        // Say why, instead of nothing.
        const why = !aiProvider(await readPlatformSettings())
          ? "No plan yet: the platform needs an AI key first, in platform keys."
          : "Not enough data yet for a plan; the first plan comes once Search Console has a few days of numbers.";
        // Not a 200, so the page shows the reason next to Plan now.
        return json({ report, error: why }, 409);
      }
      report = cleanPlan(made);
    }
    // Shown with what the agents have done since it was written, not the note from the day it was planned.
    if (report) report = liveStatus(report, await readTargets(account.id).catch(() => []), (await readAccountAutopilot(account.id)).articlesPerWeek);
    return json({ report });
  });

/** The Authority Coach's weekly plan. */
/** Expert review: the reviewer, and the app's articles with whether each was reviewed. POST sets the reviewer or marks one reviewed. */
export const expertReview = (req: Request) =>
  withAccount(req, async (account) => {
    const b = req.method === "POST" ? ((await req.json().catch(() => ({}))) as { reviewer?: Record<string, unknown>; reviewed?: string }) : {};
    try {
      if (b.reviewer) await saveReviewer(account.id, b.reviewer);
      if (typeof b.reviewed === "string") await markReviewed(account.id, b.reviewed);
    } catch (err) {
      return json({ error: message(err), reviewer: await readReviewer(account.id), items: await reviewList(account.id) }, 400);
    }
    return json({ reviewer: await readReviewer(account.id), items: await reviewList(account.id) });
  });

/** Social posts and video scripts waiting to be shared; POST marks one posted (or back to do). */
export const shareKits = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "POST") {
      const raw = await req.json().catch(() => null);
      const body = raw && typeof raw === "object" ? (raw as { changeId?: unknown; posted?: unknown }) : {};
      if (typeof body.changeId !== "string" || !/^[\w-]{1,64}$/.test(body.changeId)) return json({ error: "Missing changeId." }, 400);
      return json({ items: await markSharePosted(account.id, body.changeId, body.posted !== false && body.posted !== "false") });
    }
    return json({ items: await readShareKits(account.id) });
  });

/** This week's report as the owner's email will read, made now from the site's own data. */
export const weeklyReportPreview = (req: Request) =>
  withAccount(req, async (account) => {
    const data = await weeklyReportData(account.id);
    const text = JSON.stringify(data);
    // Kept so the platform owner can check the latest preview the site saw.
    await sql`
      INSERT INTO insights_settings (key, value) VALUES (${`weekly_preview:${account.id}`}, ${text})
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`.catch((e) => console.error(`weekly preview couldn't be kept: ${message(e)}`));
    return json({ data });
  });

/** Reads at most `max` bytes of a request body, so a big or endless body is never held in memory. */
async function readCapped(req: Request, max: number): Promise<string> {
  const reader = req.body?.getReader();
  if (!reader) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    while (size < max) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      parts.push(value);
      size += value.length;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  return new TextDecoder().decode(Buffer.concat(parts).subarray(0, max));
}

/** A problem from an owner's browser (a script error, a failed request, a layout wider than the screen, a crash). */
export async function clientErrors(req: Request): Promise<Response> {
  try {
    // Small reports only, and only from a signed in owner: nobody else can write here.
    if (Number(req.headers.get("content-length") ?? 0) > 4000) return json({ ok: true });
    const account = await accountOf(req).catch(() => null);
    if (!account) return json({ ok: true });
    const text = await readCapped(req, 4000);
    const report = cleanReport((() => { try { return JSON.parse(text); } catch { return null; } })());
    if (!report) return json({ ok: true });
    await saveClientError(account.id, report);
  } catch (e) {
    console.error(`client error not kept: ${message(e)}`);
  }
  return json({ ok: true });
}

/** Each agent's record on this site (Advanced view). */
export const agentScorecard = (req: Request) => withAccount(req, async (account) => json({ scores: await readScorecard(account.id) }));

/** The team board: what every agent did, found and needs this week. */
export const teamBoard = (req: Request) => withAccount(req, async (account) => json({ notes: await readBoard(account.id, 7) }));

export const authorityPlanReport = (req: Request) => withAccount(req, async (account) => json({ plan: await readAuthorityPlan(account.id) }));

/** What the Inspector found: problems, what agents repaired, and what needs the owner. */
/** Whether AI assistants recommend this business, for the dashboard. */
export const aiVisibilityReport = (req: Request) =>
  withAccount(req, async (account) => {
    const [v, p, waiting, [pilot]] = await Promise.all([readAiVisibility(account.id), readPlatformSettings(), aiVisibilityWaiting(account.id), sql`SELECT enabled FROM insights_account_autopilot WHERE account_id = ${account.id}`]);
    return json({ visibility: v && { ...v, answers: v.answers.map(({ sources, ...a }) => ({ ...a, sources: sources.length })), sources: topSources(v.answers) }, canAsk: Boolean(p.anthropicKey || p.openaiKey), on: Boolean(pilot?.enabled), waiting, chatgpt: Boolean(p.openaiKey) });
  });

/** The three competitors above this site on its own searches, and what the agents did about it, for the dashboard. */
export const competitorsReport = (req: Request) =>
  withAccount(req, async (account) => {
    const [v, waiting, [pilot]] = await Promise.all([readCompetitors(account.id), competitorsWaiting(account.id), sql`SELECT enabled FROM insights_account_autopilot WHERE account_id = ${account.id}`]);
    const held = [...new Set((v?.competitors ?? []).flatMap((c) => c.searches.map((s) => s.keyword)))];
    return json({
      view: v && { ...v, competitors: v.competitors.map((c) => ({ ...c, searches: c.searches.slice(0, 3) })) },
      worked: await pagesWorkedOn(account.id, held),
      on: Boolean(pilot?.enabled),
      waiting,
    });
  });

export const inspectorReport = (req: Request) =>
  withAccount(req, async (account) => {
    const conn = await getConnection(account.id);
    const profile = await readProfile(account.id);
    const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? undefined);
    // The platform owner opening the app retests emails that still show as broken (at most once an hour), so a
    // fix made earlier shows without waiting for the hourly run.
    if (account.admin) await retestEmail().catch((e) => console.warn(`email retest failed: ${message(e)}`));
    const problems = await inspect(account.id, conn, { repair: false, ourDomain: domain });
    // Platform keys are the platform owner's job; customers only see their own site's problems.
    return json({ problems: problems.filter((p) => !p.platform || account.admin) });
  });

/** Real keyword difficulty (0 to 100) for up to 25 searches, from what ranks on Google page one. */
export const keywordDifficultyApi = (req: Request) =>
  withAccount(req, async (account) => {
    const body = (await req.json().catch(() => ({}))) as { keywords?: string[] };
    const keywords = Array.isArray(body.keywords) ? body.keywords.filter((k) => typeof k === "string").slice(0, 25) : [];
    const [platform, conn, profile] = await Promise.all([readPlatformSettings(), getConnection(account.id), readProfile(account.id)]);
    if (!platform.serperKey) return json({ error: "Add a search results key (serper.dev) in platform keys first." }, 400);
    const ourDomain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? "");
    return json({ difficulties: await difficulties(keywords, platform.serperKey, ourDomain) });
  });

export const rankTargets = (req: Request) => withAccount(req, async (account) => json({ targets: await readTargets(account.id) }));

export const keywordLists = (req: Request) =>
  withAccount(req, async (account) => json({ lists: await getLists(account.id) }));

/** One endpoint for list changes: create, delete, add keywords, remove a keyword. */
export const updateKeywordLists = (req: Request) =>
  withAccount(req, async (account) => {
    const body = await req.json().catch(() => ({}));
    const str = (k: string) => (typeof body[k] === "string" ? body[k].trim() : "");
    switch (body.action) {
      case "create": {
        const name = str("name").slice(0, 80);
        if (!name) return json({ error: "Give the list a name." }, 400);
        const list = await createList(account.id, name);
        if (Array.isArray(body.keywords)) await addKeywords(account.id, list.id, body.keywords.map(String));
        break;
      }
      case "delete":
        await deleteList(account.id, str("listId"));
        break;
      case "add":
        if (!Array.isArray(body.keywords)) return json({ error: "No keywords to add." }, 400);
        await addKeywords(account.id, str("listId"), body.keywords.map(String));
        break;
      case "remove":
        await removeKeyword(account.id, str("listId"), str("keyword"));
        break;
      default:
        return json({ error: "Unknown action." }, 400);
    }
    return json({ lists: await getLists(account.id) });
  });

export const rankings = (req: Request) =>
  withAccount(req, async (account) => {
    const conn = await getConnection(account.id);
    if (!conn) return json({ error: "Sign in with Google again." }, 401);
    const listId = new URL(req.url).searchParams.get("listId");
    const list = (await getLists(account.id)).find((l) => l.id === listId);
    if (!list) return json({ error: "That list doesn't exist anymore." }, 404);
    try {
      return json({ rankings: await trackRankings(conn, list.keywords) });
    } catch (err) {
      return json({ error: message(err) }, 502);
    }
  });

// ---------- autopilot ----------

/** What a customer sees for a run that failed because of the app's own services (AI busy, a platform key). */
const APP_RETRY = "This run couldn't finish. DashPatrol tries again by itself.";
/** A failure the customer can fix (their store or Google connection), or one that still did real work: shown as is. */
const customerCanFix = (summary: string | null | undefined) =>
  /\breconnect\b|Connect Google first|Connect your website first|\bdisconnected\b|^(Improved|Published|Drafted) |\bundone\b/i.test(String(summary ?? ""));

/** App errors stay with the platform owner; a customer sees only what concerns their own website. */
function forCustomer<T extends { runs: { status: string; summary: string | null }[] }>(history: T, admin: boolean): T {
  if (admin) return history;
  return { ...history, runs: history.runs.map((r) => (r.status === "failed" && !customerCanFix(r.summary) ? { ...r, summary: APP_RETRY } : r)) };
}

export const autopilotStatus = (req: Request) =>
  withAccount(req, async (account) => {
    const [conn, platform] = await Promise.all([getConnection(account.id), readPlatformSettings()]);
    const apps = conn
      ? await appStatuses({ accountId: account.id, conn, platform, ourDomain: "", shared: new Map() }).catch(() => [])
      : [];
    const history = forCustomer(await autopilotHistory(account.id), account.admin);
    return json({ settings: await autopilotView(account.id, account.admin), apps, ...history });
  });

/** The customer's own choices: on/off, pages per week, content sections. */
export const saveAutopilot = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    await saveAccountAutopilot(account.id, {
      enabled: typeof b.enabled === "boolean" ? b.enabled : undefined,
      maxPagesPerWeek: typeof b.maxPagesPerWeek === "number" ? b.maxPagesPerWeek : undefined,
      articlesPerWeek: typeof b.articlesPerWeek === "number" ? b.articlesPerWeek : undefined,
      allowContent: typeof b.allowContent === "boolean" ? b.allowContent : undefined,
      emailAlerts: typeof b.emailAlerts === "boolean" ? b.emailAlerts : undefined,
    });
    return json({ settings: await autopilotView(account.id, account.admin) });
  });

/** A platform problem the owner just fixed leaves every site's warnings now, not at the next hourly check. */
async function clearPlatformProblem(id: string): Promise<void> {
  await sql`
    UPDATE insights_settings SET value = jsonb_set(value::jsonb, '{problems}', coalesce(
      (SELECT jsonb_agg(x) FROM jsonb_array_elements(value::jsonb->'problems') x WHERE x->>'id' <> ${id}), '[]'::jsonb))::text
    WHERE key LIKE 'inspect:%' AND CASE WHEN key LIKE 'inspect:%' THEN jsonb_typeof(value::jsonb->'problems') = 'array' ELSE false END`.catch((e) =>
    console.warn(`clearing the ${id} warning failed: ${message(e)}`),
  );
}

/**
 * Once the writer and the checking AI both work again, every warning whose cause was an AI service (a failed run, the
 * Outreach Drafter, an article not written) is cleared at once, not at the next hourly check. A site's own monthly AI
 * limit is left alone: a working service doesn't fix that.
 */
async function clearAiCausedProblems(): Promise<void> {
  const cause = "(GitHub Models|Groq|Gemini|Mistral|Cerebras|Claude|second AI from another)";
  await sql`
    UPDATE insights_settings SET value = jsonb_set(value::jsonb, '{problems}', coalesce(
      (SELECT jsonb_agg(x) FROM jsonb_array_elements(value::jsonb->'problems') x
        WHERE NOT ((coalesce(x->>'text', '') || ' ' || coalesce(x->>'fix', '')) ~* ${cause}
          AND (coalesce(x->>'text', '') || ' ' || coalesce(x->>'fix', '')) !~* 'limit')), '[]'::jsonb))::text
    WHERE key LIKE 'inspect:%' AND CASE WHEN key LIKE 'inspect:%' THEN jsonb_typeof(value::jsonb->'problems') = 'array' ELSE false END`.catch((e) =>
    console.warn(`clearing AI caused warnings failed: ${message(e)}`),
  );
}

/**
 * The business's team. GET: who is signed in, the team (for the main sign in), invites waiting for this person and
 * the businesses they can switch between. POST one of: invite, remove (the main sign in removes anyone, a member
 * only themselves), accept or decline (an invite for this exact signed in email), switch (to a business this
 * person owns or joined). Accept, leave and switch sign this browser in to the business it lands in.
 */
export const teamMembers = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method !== "POST") return json(await teamView(account));
    if (account.embedded) return json({ error: "Open DashPatrol in your browser to manage your team." }, 400);
    const b = ((await req.json().catch(() => null)) ?? {}) as { invite?: unknown; remove?: unknown; accept?: unknown; decline?: unknown; switch?: unknown };
    let cookie: string | undefined;
    let note: string | undefined;
    try {
      if (b.invite !== undefined) {
        const out = await inviteMember(account, b.invite);
        note = out.ownsBusiness
          ? `Invite saved. ${out.email} already has a business here; they join only if they accept, and theirs stays as it is.`
          : `Invite saved. Ask ${out.email} to sign in to DashPatrol with Google and click Join.`;
      } else if (b.remove !== undefined) {
        const leaving = notMainSignIn(account) && cleanEmail(b.remove) === account.email.toLowerCase();
        await removeMember(account, b.remove);
        if (leaving) {
          // Back to a business of their own, or signed out.
          const own = await ownBusinessId(account.email);
          cookie = sessionCookie(req, own, account.email);
          return json({ ok: true, left: true, reload: true }, 200, { "Set-Cookie": cookie });
        }
      } else if (b.accept !== undefined) {
        const joined = await acceptInvite(account.email, b.accept);
        cookie = sessionCookie(req, joined, account.email);
        return json({ ok: true, reload: true }, 200, { "Set-Cookie": cookie });
      } else if (b.decline !== undefined) {
        await declineInvite(account.email, b.decline);
      } else if (b.switch !== undefined) {
        const to = String(b.switch);
        if (!(await switchRole(account.email, to))) return json({ error: "You don't have access to that business." }, 403);
        cookie = sessionCookie(req, to, account.email);
        return json({ ok: true, reload: true }, 200, { "Set-Cookie": cookie });
      } else return json({ error: "Nothing to change." }, 400);
    } catch (e) {
      return json({ error: publicError(e, "team") }, 400);
    }
    return json({ ...(await teamView(account)), note });
  });

/**
 * Platform owners. The server setting ADMIN_EMAILS is the root list and can't be changed here; an owner can add or
 * remove other owners in the app. Only owners can see or change this.
 */
export const platformOwners = (req: Request) =>
  withAdmin(req, async (account) => {
    const root = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
    let extra = await extraAdmins();
    if (req.method === "POST") {
      const b = ((await req.json().catch(() => null)) ?? {}) as { add?: unknown; remove?: unknown };
      const add = b.add === undefined ? null : cleanEmail(b.add);
      const remove = b.remove === undefined ? null : cleanEmail(b.remove);
      if ((b.add !== undefined && !add) || (b.remove !== undefined && !remove)) return json({ error: "That doesn't look like an email address." }, 400);
      if (remove && isAdminEmail(remove)) return json({ error: "This owner is set on the server and can't be removed here." }, 400);
      // account.email is the person signed in (platform owners are people, not businesses).
      if (remove && remove === account.email.toLowerCase()) return json({ error: "You can't remove yourself. Ask another owner." }, 400);
      if (add && !isAdminEmail(add)) extra = await saveExtraAdmins([...extra, add]);
      if (remove) extra = await saveExtraAdmins(extra.filter((e) => e !== remove));
    }
    return json({ root, extra });
  });

/** The platform owner's keys: Claude, and the public Shopify app. */
export const savePlatform = (req: Request) =>
  withAdmin(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    const str = (k: string) => (typeof b[k] === "string" ? b[k] : undefined);
    await savePlatformSettings({
      anthropicKey: str("anthropicKey"),
      openaiKey: str("openaiKey"),
      groqKey: str("groqKey"),
      serperKey: str("serperKey"),
      pagespeedKey: str("pagespeedKey"),
      oprKey: str("oprKey"),
      keKey: str("keKey"),
      hunterApiKey: str("hunterApiKey"),
      keMonthlyCredits: Number(b.keMonthlyCredits) > 0 ? Number(b.keMonthlyCredits) : undefined,
      resendKey: str("resendKey"),
      alertsFrom: str("alertsFrom"),
      aiMonthlyLimit: Number(b.aiMonthlyLimit) > 0 ? Number(b.aiMonthlyLimit) : undefined,
      searchMonthlyLimit: Number(b.searchMonthlyLimit) > 0 ? Number(b.searchMonthlyLimit) : undefined,
      shopifyClientId: str("shopifyClientId"),
      shopifyClientSecret: str("shopifyClientSecret"),
      threadsAppId: str("threadsAppId"),
      threadsAppSecret: str("threadsAppSecret"),
      facebookAppId: str("facebookAppId"),
      facebookAppSecret: str("facebookAppSecret"),
    });
    forgetOprKey();
    const p = await readPlatformSettings();
    let claude: string | undefined;
    const note = (e: unknown) => (claude = [claude, message(e)].filter(Boolean).join(" "));
    // Every key is tried the moment it's saved, and so is any saved key whose part shows as failing: a key that works
    // clears its warning now (the Inspector reads the status board live), not at the next hourly check.
    const board = await readStatus().catch(() => ({}) as Awaited<ReturnType<typeof readStatus>>);
    const failing = (part: keyof typeof board) => board[part]?.ok === false;
    const ai = aiProvider(p);
    const NAMES = { claude: "Claude", groq: "Groq", mistral: "Mistral", cerebras: "Cerebras", github: "GitHub Models", gemini: "Gemini" } as const;
    if (ai) {
      const problems: string[] = [];
      const working = new Set<string>();
      for (const one of [ai, ...(ai.backups ?? [])]) {
        await checkAiKey(one).then(
          () => void working.add(one.kind),
          (e) => problems.push(`${NAMES[one.kind]}: ${message(e)}`),
        );
      }
      if (problems.length) claude = problems.join(" ");
      // A key that works now isn't kept resting from an earlier limit.
      await endRest([...working]);
      if (working.size >= 1) {
        await report("ai", true);
        await clearPlatformProblem("service:ai");
      }
      // The checking AI must come from another provider than the writer.
      if (working.size >= 2) {
        await report("ai-review", true);
        await clearPlatformProblem("service:ai-review");
        await clearAiCausedProblems();
        // These name no service in their wording, but only an AI outage stops them.
        await clearPlatformProblem("service:outreach-drafter");
        await clearPlatformProblem("service:share-kit");
      }
    }
    if (p.serperKey && (str("serperKey")?.trim() || failing("serper"))) {
      const ok = await checkSerpKey(p.serperKey).then(() => true, (e) => (note(e), false));
      if (ok) {
        await report("serper", true);
        await clearPlatformProblem("service:serper");
      }
    }
    if (p.oprKey && (str("oprKey")?.trim() || failing("openpagerank"))) {
      const ok = await checkOprKey(p.oprKey).then(() => true, (e) => (note(e), false));
      if (ok && !process.env.OPR_API_KEY) await clearPlatformProblem("service:openpagerank");
    }
    if (p.openaiKey && (str("openaiKey")?.trim() || failing("ai-visibility"))) {
      const ok = await checkOpenAiKey(p.openaiKey).then(() => true, (e) => (note(e), false));
      if (ok) {
        await report("ai-visibility", true);
        await clearPlatformProblem("service:ai-visibility");
        if (str("openaiKey")?.trim()) await askAgainWithChatGpt().catch(note);
      }
    }
    if (p.keKey && (str("keKey")?.trim() || failing("keywords-everywhere"))) {
      const ok = await checkKeKey(p.keKey).then(() => true, (e) => (note(e), false));
      if (ok) await clearPlatformProblem("service:keywords-everywhere");
    }
    // New email settings: a test email goes to the owner at once, so a wrong key or an unverified domain shows now.
    // Also when either was saved earlier but emails still show as not working.
    if (str("resendKey")?.trim() || str("alertsFrom")?.trim() || ((p.resendKey || p.alertsFrom) && failing("email"))) {
      // To the platform owner who saved the settings (the person signed in, not their business).
      const sent = await sendEmail(
        account.email,
        "DashPatrol emails are working",
        "This is a test from DashPatrol. Weekly reports and urgent alerts will reach this inbox.",
      ).catch(() => false);
      if (sent) await clearPlatformProblem("service:email");
      else claude = [claude, lastEmailError ?? "The test email couldn't be sent."].filter(Boolean).join(" ");
    }
    return json({ settings: await autopilotView(account.id, true), claudeError: claude });
  });

const domainOf = (site: string) => new URL(site.replace(/^sc-domain:/, "https://")).hostname.replace(/^www\./, "");

/** Weekly: points blog and page links at renamed products' live addresses. Only with autopilot on, or on "Check now". */
async function fixLinks(accountId: string, force: boolean): Promise<number> {
  const acct = await readAccountAutopilot(accountId);
  if (!acct.shopDomain || !acct.shopTokenEnc || !(acct.enabled || force) || !(force || (await linkFixDue(accountId)))) return 0;
  const store = { accountId, shopDomain: acct.shopDomain };
  let fixed = 0;
  for (const f of await findLinkFixes(store)) {
    const applied = await applyLinkFix(store, f).catch((e) => (console.error(`link fix on ${f.url} failed: ${message(e)}`), false));
    if (!applied) continue;
    await logChange({
      accountId, runId: null, pageUrl: f.url, resourceType: f.type, resourceId: f.id, query: "", field: "link_fix",
      before: f.before, after: f.after, reason: describeFix(f), status: "kept",
    });
    fixed += f.links.reduce((a, l) => a + l.count, 0);
  }
  await markLinkFixChecked(accountId);
  return fixed;
}

/** Weekly claim guard scan of the whole store (read only), whenever a store is connected. */
async function runClaimScan(accountId: string, force: boolean): Promise<number> {
  // Health claim rules apply to health and wellness sites only.
  if (!healthRulesApply(await readProfile(accountId))) return 0;
  const acct = await readAccountAutopilot(accountId);
  if (!(force || (await claimScanDue(accountId)))) return 0;
  if (acct.shopDomain && acct.shopTokenEnc) return scanStoreClaims(accountId, { accountId, shopDomain: acct.shopDomain });
  return (await readProfile(accountId)).siteDomain ? scanSiteClaims(accountId) : 0;
}

/** Weekly overlap check: duplicate titles and descriptions, near duplicate posts, pages competing for a search. */
async function runOverlapScan(accountId: string, conn: Connection | null, force: boolean): Promise<number> {
  const acct = await readAccountAutopilot(accountId);
  if (!(force || (await overlapScanDue(accountId)))) return 0;
  const brand = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl).split(".")[0] : "";
  if (acct.shopDomain && acct.shopTokenEnc) return scanOverlap(accountId, { accountId, shopDomain: acct.shopDomain }, conn, brand);
  const profile = await readProfile(accountId);
  if (!profile.siteDomain) return 0;
  return scanOverlap(accountId, await manualSite(accountId, brand).index(), conn, brand);
}

/** Websites the app can't edit: read their pages from the sitemap (new and week-old pages, a batch a day). */
async function readSite(accountId: string, force: boolean): Promise<number> {
  const [acct, conn] = await Promise.all([readAccountAutopilot(accountId), getConnection(accountId)]);
  // Every site is read, Shopify stores too (they're edited through Shopify, but their public pages are what keyword
  // targets are matched to, so an existing page is improved instead of a second article being written).
  const profile = await readProfile(accountId);
  const domain = profile.siteDomain || (acct.shopDomain && conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : null);
  if (!domain) return 0;
  // Only a public website is read (never a local or internal address).
  await assertPublicUrl(`https://${domain}/`);
  const { read, platform } = await crawlSite(accountId, domain, force ? 25 : 60);
  // A connected Shopify store stays a Shopify store, whatever its public pages look like.
  if (platform && platform !== profile.platform && !acct.shopDomain) await saveProfile(accountId, { platform });
  if (read) await matchTargetPages(accountId).catch((e) => console.error(`target pages not matched: ${message(e)}`));
  return read;
}

/** Today's rank check, a few page health checks, and the weekly link fix, claim and overlap checks for one account. Each part runs at most once a day. */
async function maintain(accountId: string, force = false): Promise<string> {
  const [conn, platform] = await Promise.all([getConnection(accountId), readPlatformSettings()]);
  const links = await fixLinks(accountId, force).catch((e) => (console.error(`link fix failed: ${message(e)}`), 0));
  const read = await readSite(accountId, force).catch((e) => (console.error(`site read failed: ${message(e)}`), 0));
  const claims = await runClaimScan(accountId, force).catch((e) => (console.error(`claim scan failed: ${message(e)}`), 0));
  const overlaps = await runOverlapScan(accountId, conn, force).catch((e) => (console.error(`overlap scan failed: ${message(e)}`), 0));
  const profile = await readProfile(accountId);
  const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : profile.siteDomain;
  if (!conn || !domain) return `no website yet, pages read ${read}, links ${links}, claims ${claims}, overlaps ${overlaps}`;
  // Without Search Console, or while it has too little data (new property, small site), Keyword Planner picks the searches to track for each page.
  // Only searches the agents can work from count (on the first two pages, like the daily rank check): a site whose
  // searches are all its own name or "near me" is thin too, so Keyword Planner finds the topics of its pages.
  const faith = await faithAllowed(accountId).catch(() => false);
  const workable = (q: string, position: number) => position <= 20 && workableSearch(q, [profile.brandName, domain.split(".")[0]], faith);
  const thin = !conn.gscSiteUrl || (await gscSearchCount(conn, workable).catch(() => 0)) < THIN_GSC;
  const picked = thin
    ? (await refreshSiteKeywords(accountId, profile.brandName ?? domain.split(".")[0], platform.serperKey, domain).catch((e) => (console.error(`site keywords failed: ${message(e)}`), []))).length
    : 0;
  const ranks = platform.serperKey ? await trackRanks(accountId, conn, platform.serperKey, domain).catch(() => 0) : 0;
  // Scores for searches picked before the difficulty score existed, so Easy ones are worked first.
  const scored = platform.serperKey ? await backfillDifficulty(accountId, platform.serperKey, domain).catch(() => 0) : 0;
  // Index status needs Search Console's URL Inspection.
  const pages = conn.gscSiteUrl ? await checkHealth(accountId, conn, platform.pagespeedKey, force ? 8 : undefined).catch(() => 0) : 0;
  return `ranks ${ranks}, health ${pages}, keywords ${picked}, scored ${scored}, pages read ${read}, links ${links}, claims ${claims}, overlaps ${overlaps}`;
}

/** Rankings watch and site health for the Autopilot page. */
export const autopilotWatch = (req: Request) =>
  withAccount(req, async (account) => {
    const conn = await getConnection(account.id);
    const [ranks, health, claims, overlap] = await Promise.all([
      rankWatch(account.id),
      healthReport(account.id, conn),
      claimReport(account.id),
      overlapReport(account.id),
    ]);
    const healthSite = healthRulesApply(await readProfile(account.id));
    return json({ ranks, health, claims, overlap, healthSite, roles: await keywordRoles(account.id) });
  });

/** Which tracked searches are long tail main targets and which are broad support. */
async function keywordRoles(accountId: string): Promise<Record<string, "main" | "support">> {
  const [kws, targets] = await Promise.all([readSiteKeywords(accountId).catch(() => []), readTargets(accountId).catch(() => [])]);
  const roles: Record<string, "main" | "support"> = {};
  for (const k of kws) roles[k.keyword] = k.role ?? "main";
  for (const t of targets) roles[t.keyword] = t.role ?? "main";
  return roles;
}

/** "Check now": today's ranks (if not done yet) and the next pages' health. */
export const autopilotCheckNow = (req: Request) =>
  withAccount(req, async (account) => {
    await maintain(account.id, true);
    const conn = await getConnection(account.id);
    const [ranks, health, claims, overlap] = await Promise.all([
      rankWatch(account.id),
      healthReport(account.id, conn),
      claimReport(account.id),
      overlapReport(account.id),
    ]);
    const healthSite = healthRulesApply(await readProfile(account.id));
    return json({ ranks, health, claims, overlap, healthSite });
  });

/** Goes through a whole run on live data and returns what it would change, without changing anything. */
export const previewAutopilot = (req: Request) =>
  withAccount(req, async (account) => json(await runAutopilot(account.id, await getConnection(account.id), "preview")));

export const runAutopilotNow = (req: Request) =>
  ownerOnly(req, async (account) => {
    // Sabbath rest: no changes to live sites from Friday sundown to Saturday sundown.
    if (isSabbath()) return json({ error: "The autopilot rests for the Sabbath and changes nothing until Saturday sundown. Run now works again after that." }, 409);
    const out = await runAutopilot(account.id, await getConnection(account.id), "manual");
    if (account.admin || out.run?.status !== "failed" || customerCanFix(out.message)) return json(out);
    return json({ ...out, run: out.run && { ...out.run, summary: APP_RETRY }, message: APP_RETRY });
  });

/** Fix list: the owner pasted a change in, or skipped it. */
export const markFix = (req: Request) =>
  withAccount(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    const refused = refuseMember(account, "fix", b.approve === true ? "approve" : null);
    if (refused) return refused;
    try {
      if (b.approve === true) {
        // Sabbath rest: nothing goes live on a site from Friday sundown to Saturday sundown.
        if (isSabbath()) return json({ error: "The autopilot rests for the Sabbath. Approve it again after Saturday sundown." }, 409);
        await approveChange(account.id, String(b.id ?? ""));
      } else await markSuggestion(account.id, String(b.id ?? ""), b.done !== false);
      return json(forCustomer(await autopilotHistory(account.id), account.admin));
    } catch (err) {
      return json({ error: message(err) }, 400);
    }
  });

export const revertAutopilot = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = await req.json().catch(() => ({}));
    try {
      await revertChange(account.id, String(b.id ?? ""));
      return json(forCustomer(await autopilotHistory(account.id), account.admin));
    } catch (err) {
      return json({ error: message(err) }, 400);
    }
  });

/** Called by the scheduled trigger: runs a few customers whose daily run is due. */
/**
 * Marks the hourly run finished. Its start time is kept, so the next run may start 40 minutes after this one
 * started and no sooner: a call that only pretends to be the scheduler can't make the agents run over and over.
 */
const finishTick = () =>
  sql`UPDATE insights_settings SET value = 'done:' || value WHERE key = 'tick_lock' AND value NOT LIKE 'done:%'`.catch(
    (e) => console.error(`tick lock not marked finished: ${message(e)}`),
  );

export async function autopilotTick(): Promise<Response> {
  const results: string[] = [];
  // Sabbath rest: nothing runs from Friday sundown to Saturday sundown.
  // Only the heartbeat is noted, so the outside watcher knows the schedule itself still works.
  if (isSabbath()) {
    await heartbeatEnd(await heartbeatStart(true), null);
    console.log("autopilot tick: Sabbath rest, nothing runs until Saturday sundown");
    return json({ ok: true, count: 0 });
  }
  // One run at a time: an overlapping run (a slow one still going) would double work and send alerts twice.
  const [lock] = await sql`
    INSERT INTO insights_settings (key, value) VALUES ('tick_lock', ${new Date().toISOString()})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
    WHERE (insights_settings.value LIKE 'done:%' AND insights_settings.updated_at < now() - interval '40 minutes')
       OR insights_settings.updated_at < now() - interval '50 minutes'
    RETURNING key`.catch((e) => (console.error(`tick lock not taken: ${message(e)}`), [{ key: "tick_lock" }]));
  if (!lock) {
    console.log("autopilot tick: the previous run is still going, this one is skipped");
    return json({ ok: true, count: 0 });
  }
  const beat = await heartbeatStart(false);
  // A time budget: no new step starts once it is used, so a slow hour ends cleanly instead of being cut off.
  const started = Date.now();
  const budget = Number(process.env.TICK_BUDGET_MS) || 8 * 60_000;
  const late = () => Date.now() - started > budget;
  try {
    // Threads tokens are renewed every 30 days for every connected site, so none runs out unnoticed.
    await refreshDueThreads().catch((e) => console.warn(`threads token renewal failed: ${message(e)}`));
    // Emails fixed since the last try show as working again before the Inspector looks.
    await retestEmail().catch((e) => console.warn(`email retest failed: ${message(e)}`));
    // Rank checks and health first: a drop found this morning can be defended in today's run.
    const upkeep = [
      ...new Set([...(await accountsDueForTracking(3)), ...(await accountsDueForHealth(3)), ...(await accountsDueForKeywords(2))]),
    ].slice(0, 4);
    for (const accountId of upkeep) {
      if (late()) break;
      await sql`UPDATE insights_account_autopilot SET upkeep_tried_at = now() WHERE account_id = ${accountId}`;
      results.push(`account ${accountId} checks: ${await forSite(accountId, () => maintain(accountId)).catch((e) => message(e))}`);
    }
    for (const accountId of await accountsDueForRun(3)) {
      if (late()) break;
      const r = await forSite(accountId, async () => runAutopilot(accountId, await getConnection(accountId), "schedule")).catch((e) => ({ message: message(e) }));
      // Every attempt counts as this site's turn, so a site that can't run yet doesn't hold up the others; the reason is kept for the Inspector.
      await sql`UPDATE insights_account_autopilot SET run_tried_at = now(), run_note = ${String(r.message ?? "").slice(0, 300)} WHERE account_id = ${accountId}`;
      results.push(`account ${accountId}: ${r.message}`);
    }
    // Site watch: every site is checked each hour (does it answer) and each day (certificate, domain, robots, sitemap,
    // Analytics counting what Search Console sees, the agents' changes being live), whether or not anyone asked.
    // Every due site is checked, up to 16 side by side, each within its own time limit (a site over it is stopped, not
    // left running), before the Inspector so what they find is read this hour.
    const watched: string[] = [];
    if (!late()) {
      const due = await accountsDueForSiteWatch(500).catch(async (e) => {
        console.error(`site watch list failed: ${message(e)}`);
        await report("site-watch", false, `The list of sites due for Site watch couldn't be read (${message(e)})`);
        return null;
      });
      const queue = [...(due ?? [])];
      const failed: string[] = [];
      let skipped = 0;
      const watchOne = async ({ accountId, domain }: { accountId: string; domain: string }) => {
        const stop = new AbortController();
        // 100 seconds, or less when the tick's own time is nearly up.
        const limit = Math.max(5_000, Math.min(100_000, started + budget - Date.now()));
        const timer = setTimeout(() => stop.abort(new Error(`took over ${Math.round(limit / 1000)} seconds`)), limit);
        try {
          const r = await Promise.race([
            forSite(accountId, () => runSiteWatch(accountId, domain, () => getConnection(accountId), stop.signal)),
            new Promise<never>((_, reject) => stop.signal.addEventListener("abort", () => reject(stop.signal.reason), { once: true })),
          ]);
          results.push(`account ${accountId} site watch: ${r.note}`);
          if (r.urgent) watched.push(accountId);
        } catch (e) {
          console.error(`site watch failed for ${accountId}: ${message(e)}`);
          failed.push(`${domain}: ${message(e)}`);
        } finally {
          clearTimeout(timer);
        }
      };
      await Promise.all(Array.from({ length: Math.min(16, queue.length) }, async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          // Sites not reached this hour stay due and go first next hour.
          if (late()) {
            skipped += 1 + queue.length;
            queue.length = 0;
            break;
          }
          await watchOne(next);
        }
      }));
      if (skipped) results.push(`site watch: ${skipped} sites wait for the next hour`);
      if (due) await report("site-watch", !failed.length, failed.length ? `Site watch couldn't finish for ${failed.join("; ")}` : null);
    }
    // The Inspector checks on every agent's work for the accounts touched this hour, and repairs what it can.
    const toInspect = [...new Set([...watched, ...upkeep, ...(await accountsDueForInspection(3))])];
    for (const accountId of toInspect) {
      if (late()) break;
      await sql`UPDATE insights_account_autopilot SET inspected_at = now() WHERE account_id = ${accountId}`;
      const conn = await getConnection(accountId).catch(() => null);
      const profile = await readProfile(accountId).catch(() => null);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? undefined);
      let inspected = true;
      const found = await forSite(accountId, () => inspect(accountId, conn, { repair: true, ourDomain: domain })).catch(
        (e) => ((inspected = false), console.error(`inspector failed: ${message(e)}`), [] as Awaited<ReturnType<typeof inspect>>)
      );
      if (found.length) results.push(`account ${accountId} inspector: ${found.map((p) => `[${p.who}] ${p.text}`).join(" ")}`);
      // What only the site owner can fix goes on the team board too, so the other agents plan around it.
      if (inspected) await syncNeeds(accountId, "Inspector", found.filter((p) => p.who === "owner" && !p.platform).map((p) => ({ ref: p.id, text: `${p.text} ${p.fix}` })));
      // What only the owner can fix reaches them by email, not just on the dashboard.
      // Only from a complete check: a failed one says nothing about what cleared.
      const mailed = inspected ? await sendUrgentAlerts(accountId, found).catch((e) => (console.error(`alerts failed: ${message(e)}`), 0)) : 0;
      // A reviewed article an agent changed since loses its Reviewed by line until the expert reads it again.
      await expireReviews(accountId).catch((e) => console.error(`reviews not checked: ${message(e)}`));
      if (mailed) results.push(`account ${accountId} emailed ${mailed} urgent ${mailed === 1 ? "alert" : "alerts"}`);
    }
    // The pruning check: once a month per site, one site per hour.
    for (const accountId of late() ? [] : await accountsDueForPrune(1)) {
      const conn = await getConnection(accountId).catch(() => null);
      const site = conn ? await siteFor(accountId).catch(() => null) : null;
      const profile = await readProfile(accountId).catch(() => null);
      const host = profile?.siteDomain ?? (conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : null);
      // Everything it needs is read safely first, so a failure here can't escape and stall the hourly check.
      const settings = await readPlatformSettings().catch(() => null);
      const ai = settings ? aiProvider(settings) : null;
      const sells = profile ? siteBrief(profile).sells : DEFAULT_SELLS;
      // Nothing is taken down while rankings swing for every site (a Google update) or this site's clicks just fell.
      const update = await updateRollingOut().catch(() => null);
      const fell = !update && conn ? (await trafficCheck(conn).catch(() => null))?.sharp : false;
      const swing = update ?? (fell ? "this site's Google clicks fell sharply last week." : null);
      if (swing) {
        results.push(`account ${accountId} pruning waits: ${swing}`);
        await markPruneTried(accountId);
        continue;
      }
      const done =
        conn && site && host
          ? await forSite(accountId, () => runPruner(accountId, conn, site, `https://${host}`, ai, sells)).catch((e) => (console.error(`pruner failed: ${message(e)}`), null))
          : null;
      // Failed or couldn't run: wait a month instead of holding up the other sites.
      if (!done) await markPruneTried(accountId);
      if (done) results.push(`account ${accountId} pruning: ${done}`);
    }
    // The Broken Link Agent: once a week per site, one site per hour.
    for (const accountId of late() ? [] : await accountsDueForBrokenLinks(1)) {
      const conn = await getConnection(accountId).catch(() => null);
      const profile = await readProfile(accountId).catch(() => null);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? "");
      const done = await forSite(accountId, () => runBrokenLinks(accountId, conn, domain)).catch((e) => (console.error(`broken links failed: ${message(e)}`), null));
      if (done) results.push(`account ${accountId} broken links: ${done}`);
      // Failed: wait a week instead of holding up the other sites.
      else await markBrokenLinksChecked(accountId, "the last check failed");
    }
    // The top competitors: chosen once a week per site from saved Google results, ahead of the plans that use them.
    for (const accountId of late() ? [] : await accountsDueForCompetitors(1).catch((e) => (console.error(`competitors list failed: ${message(e)}`), []))) {
      let failure: unknown = null;
      const note = await forSite(accountId, () => runCompetitors(accountId)).catch((e) => ((failure = e), console.error(`competitors failed: ${message(e)}`), null));
      if (note) results.push(`account ${accountId} competitors: ${note}`);
      else await markCompetitorsTried(accountId, failure).catch(() => undefined);
    }
    // The Authority Coach: once a week per site, one site per hour.
    for (const accountId of late() ? [] : await accountsDueForAuthorityCoach(1)) {
      const conn = await getConnection(accountId).catch(() => null);
      const profile = await readProfile(accountId).catch(() => null);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? "");
      const plan = domain ? await forSite(accountId, () => runAuthorityCoach(accountId, conn, domain)).catch((e) => (console.error(`authority coach failed: ${message(e)}`), null)) : null;
      if (plan) results.push(`account ${accountId} authority plan: ${plan.moves.filter((m) => m.kept).length} of ${plan.moves.length} moves kept`);
      else await markAuthorityTried(accountId, "no plan this week");
    }
    // The business profile: read from the site's own pages (checked by a second AI) so every agent writes for this
    // business, not generically. Monthly per site, never over what the owner wrote.
    for (const accountId of late() ? [] : await accountsDueForBusiness(1)) {
      const note = await forSite(accountId, () => learnBusiness(accountId)).catch((e) => (console.error(`business profile failed: ${message(e)}`), null));
      if (note) results.push(`account ${accountId} business profile: ${note}`);
    }
    // The Link checker: links the owner marked won are confirmed on the other site's page, weekly.
    for (const accountId of late() ? [] : await accountsDueForLinkCheck(1)) {
      const conn = await getConnection(accountId).catch(() => null);
      const profile = await readProfile(accountId).catch(() => null);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? "");
      const note = await forSite(accountId, () => checkWonLinks(accountId, domain)).catch((e) => (console.error(`link check failed: ${message(e)}`), null));
      if (note) results.push(`account ${accountId} link check: ${note}`);
    }
    // The Site Auditor: every page in the sitemap read weekly, about 25 pages per site per hour, one site per hour.
    for (const { accountId, domain } of late() ? [] : await accountsDueForAudit(1)) {
      const note = await forSite(accountId, () => auditPass(accountId, domain)).catch(async (e) => {
        console.error(`site audit failed: ${message(e)}`);
        await report("site-audit", false, message(e));
        return null;
      });
      if (note) {
        await report("site-audit", true);
        results.push(`account ${accountId} site audit: ${note}`);
      }
    }
    // The Store audit: the store's key pages checked weekly for what stops a sale, one site per hour. Every exit saves
    // the site's run marker and reports to the status board (runStoreAudit), so a broken site never blocks the queue.
    for (const accountId of late() ? [] : await accountsDueForStoreAudit(1).catch(async (e) => {
      console.error(`store audit list failed: ${message(e)}`);
      await report("store-audit", false, `The list of sites due for a store audit couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      const note = await forSite(accountId, () => runStoreAudit(accountId, Math.min(Date.now() + 120_000, started + budget))).catch(
        (e) => (console.error(`store audit failed: ${message(e)}`), null),
      );
      if (note) results.push(`account ${accountId} store audit: ${note}`);
    }
    // The Conversion agent: why visitors don't buy and what to change, weekly per store, one store per hour.
    for (const accountId of late() ? [] : await accountsDueForConversion(1).catch(async (e) => {
      console.error(`conversion list failed: ${message(e)}`);
      await report("conversion", false, `The list of stores due for a conversion check couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      const note = await forSite(accountId, () => runConversion(accountId, Math.min(Date.now() + 90_000, started + budget))).catch(
        (e) => (console.error(`conversion failed: ${message(e)}`), null),
      );
      if (note) results.push(`account ${accountId} conversion: ${note}`);
    }
    // The Speed agent, then the Image agent: phone speed measured on key pages, and lighter copies of heavy images,
    // weekly per store, one store per hour each.
    for (const agent of ["speed", "images"] as const) {
      for (const accountId of late() ? [] : await accountsDueForSpeed(agent, 1).catch(async (e) => {
        console.error(`${agent} list failed: ${message(e)}`);
        await report(agent, false, `The list of stores due couldn't be read (${message(e)})`);
        return [] as string[];
      })) {
        if (late()) break;
        const run = agent === "speed" ? runSpeed : runImages;
        const note = await forSite(accountId, () => run(accountId, Math.min(Date.now() + 100_000, started + budget))).catch(
          (e) => (console.error(`${agent} failed: ${message(e)}`), null),
        );
        if (note) results.push(`account ${accountId} ${agent}: ${note}`);
      }
    }
    // The CRM: follow up tasks for emails with no reply and consignment counts that are due, and each morning (from
    // 13:00 UTC, early morning in the Americas) an email to the owner with what is due today and late.
    for (const accountId of late() ? [] : await accountsDueForCrm(10).catch(async (e) => {
      console.error(`crm list failed: ${message(e)}`);
      await report("crm", false, `The list of CRMs due couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      await forSite(accountId, async () => {
        const added = await addDueFollowUps(accountId).finally(() => markCrmUpkeep(accountId).catch(() => undefined));
        if (added) results.push(`account ${accountId} crm: ${added} follow up task(s) added`);
        // Emails written and waiting for the owner's Send click: first emails for new contacts, and follow ups.
        let draftFailed = false;
        if (!late()) {
          const drafts = await draftDueEmails(accountId, 5, Math.min(Date.now() + 90_000, started + budget));
          if (drafts.written) results.push(`account ${accountId} crm: ${drafts.written} email(s) written for the owner`);
          if (drafts.failed.length) {
            draftFailed = true;
            await report("crm", false, `Some CRM emails couldn't be written: ${drafts.failed[0]}`);
          }
        }
        const settings = await readCrmSettings(accountId);
        // Off when the owner turned emails off for the site, or turned the CRM's morning email off.
        // Not while the CRM page is out of the menus: the email sends the owner there.
        if (!RANKING_ONLY && settings.dailyEmail && (await readAccountAutopilot(accountId)).emailAlerts && new Date().getUTCHours() >= 13) {
          const d = await digestFor(accountId);
          if (!d.sentToday) {
            const [owner] = await sql`SELECT email FROM insights_accounts WHERE id = ${accountId}`;
            // Marked first, so a failed send waits for tomorrow instead of retrying every hour; the status board shows it.
            await markDigest(accountId);
            if (d.text && owner?.email) await sendEmail(owner.email, "Your CRM to do list today", d.text);
          }
        }
        if (!draftFailed) await report("crm", true);
        // What is waiting on the owner in the CRM goes on the team board, so every agent and the weekly report see it.
        const [w] = await sql`SELECT
            (SELECT count(*) FROM insights_crm_contacts WHERE account_id = ${accountId} AND NOT archived AND draft ? 'subject') AS drafts,
            (SELECT count(*) FROM insights_crm_activities a JOIN insights_crm_contacts c ON c.id = a.contact_id AND NOT c.archived
              WHERE a.account_id = ${accountId} AND a.kind = 'task' AND NOT a.done AND a.due <= current_date) AS due`;
        const drafts = Number(w?.drafts ?? 0);
        const due = Number(w?.due ?? 0);
        await syncNeeds(accountId, "CRM", [
          ...(drafts ? [{ ref: "drafts", text: `${drafts} ${drafts === 1 ? "email is" : "emails are"} written and waiting for your Send click (CRM, To do).` }] : []),
          ...(due ? [{ ref: "due", text: `${due} ${due === 1 ? "call or follow up is" : "calls and follow ups are"} due today or late (CRM, To do).` }] : []),
        ]);
      }).catch(async (e) => {
        console.error(`crm upkeep failed for ${accountId}: ${message(e)}`);
        await report("crm", false, `The CRM's follow ups or morning email failed (${message(e)})`);
      });
    }
    // The weekly newsletter (only where the owner turned it on): drafted from the newest unused article on the owner's
    // weekday and hour, with every check; sent on its own only with the owner's permission and a second AI's yes.
    for (const accountId of late() ? [] : await accountsDueForWeekly(3).catch(async (e) => {
      console.error(`weekly newsletter list failed: ${message(e)}`);
      await report("newsletter", false, `The list of weekly newsletters due couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      const note = await forSite(accountId, () => runWeekly(accountId)).catch(async (e) => {
        console.error(`weekly newsletter failed for ${accountId}: ${message(e)}`);
        await report("newsletter", false, `The weekly newsletter for account ${accountId} failed (${message(e)})`);
        return null;
      });
      if (note) results.push(`account ${accountId} weekly newsletter: ${note}`);
    }
    // The Newsletter: approved emails go out through each site owner's own Resend account, in batches within the
    // site's daily limit. Only emails the owner approved are ever sent; the tick itself rests in the Sabbath.
    for (const accountId of late() ? [] : await accountsDueForNewsletter(5).catch(async (e) => {
      console.error(`newsletter list failed: ${message(e)}`);
      await report("newsletter", false, `The list of newsletters waiting to send couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      const note = await forSite(accountId, () => runNewsletter(accountId, Math.min(Date.now() + 90_000, started + budget))).catch(async (e) => {
        console.error(`newsletter failed for ${accountId}: ${message(e)}`);
        await report("newsletter", false, `Newsletter for account ${accountId} couldn't send (${message(e)})`);
        return null;
      });
      if (note) results.push(`account ${accountId} newsletter: ${note}`);
    }
    // The Prospect finder: new businesses the owner sells to, found on Google Maps and added to the CRM (one site an hour).
    for (const accountId of late() ? [] : await accountsDueForFinder(1).catch(async (e) => {
      console.error(`finder list failed: ${message(e)}`);
      await report("prospect-finder", false, `The list of sites due for the Prospect finder couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      const note = await forSite(accountId, async () => {
        const profile = await readProfile(accountId);
        const conn = await getConnection(accountId).catch(() => null);
        const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile.siteDomain ?? null);
        return runFinder(accountId, (await readPlatformSettings()).serperKey ?? null, domain, Math.min(Date.now() + 120_000, started + budget));
      }).catch(async (e) => {
        console.error(`prospect finder failed for ${accountId}: ${message(e)}`);
        await report("prospect-finder", false, `The Prospect finder couldn't finish (${message(e)})`);
        return null;
      });
      if (note) results.push(`account ${accountId} ${note}`);
    }
    // The team board keeps four months of notes.
    if (new Date().getUTCHours() === 4 && !late()) await pruneBoard().catch((e) => console.error(`team board not pruned: ${message(e)}`));
    // The Leads keeper: form requests still waiting are saved in each store's Shopify Customers.
    for (const accountId of late() ? [] : await accountsWithWaitingLeads(5).catch((e) => (console.error(`leads list failed: ${message(e)}`), [] as string[]))) {
      if (late()) break;
      // siteFor failing skips the store this hour (it throws to the catch below) rather than marking its leads storeless.
      const note = await forSite(accountId, async () => syncLeads(accountId, (await siteFor(accountId))?.store ?? null)).catch(
        async (e) => {
          console.error(`leads failed: ${message(e)}`);
          await report("leads", false, `Leads couldn't be sent to Shopify (${message(e)})`);
          return null;
        },
      );
      if (note) results.push(`account ${accountId} leads: ${note}`);
    }
    // The Journalists agent (with paid placements) and Media requests: weekly per site, one site per hour each. Each run
    // saves a provisional marker first and the real one on every exit, and reports to the status board (weekly-run.ts).
    for (const accountId of late() ? [] : await accountsDueForPress(1).catch(async (e) => {
      console.error(`press list failed: ${message(e)}`);
      await report("press", false, `The list of sites due for the journalist search couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      const note = await forSite(accountId, () => runPress(accountId, Math.min(Date.now() + 150_000, started + budget))).catch((e) => (console.error(`press failed: ${message(e)}`), null));
      if (note) results.push(`account ${accountId} journalists: ${note}`);
    }
    for (const accountId of late() ? [] : await accountsDueForMediaRequests(1).catch(async (e) => {
      console.error(`media request list failed: ${message(e)}`);
      await report("media-requests", false, `The list of sites due for the media request search couldn't be read (${message(e)})`);
      return [] as string[];
    })) {
      if (late()) break;
      const note = await forSite(accountId, () => runMediaRequests(accountId, Math.min(Date.now() + 90_000, started + budget))).catch((e) => (console.error(`media requests failed: ${message(e)}`), null));
      if (note) results.push(`account ${accountId} media requests: ${note}`);
    }
    // The Index rescue: once a week per site, a page Google crawled but left out gets a substantial new section.
    // Sites with nothing waiting stay due (they're skipped quickly), so up to 5 are looked at and one is worked on.
    for (const accountId of late() ? [] : await accountsDueForRescue(5)) {
      const conn = await getConnection(accountId).catch(() => null);
      let note: string;
      try {
        note = await forSite(accountId, () => rescueUnindexed(accountId, conn));
        await report("index-rescue", true);
        results.push(`account ${accountId} index rescue: ${note}`);
      } catch (e) {
        note = `failed: ${message(e)}`;
        console.error(`index rescue failed: ${message(e)}`);
        await report("index-rescue", false, message(e));
      }
      // Nothing waiting is checked again next hour (a cheap query), so a page becomes eligible without a week's delay.
      if (/^no page waiting/.test(note)) continue;
      await markRescueTried(accountId, note).catch((e) => console.error(`index rescue couldn't save: ${message(e)}`));
      break;
    }
    // The social agent: once a day per site with Threads connected, two sites per hour (the tick itself rests in the Sabbath).
    for (const accountId of late() ? [] : await accountsDueForSocial(2).catch((e) => (console.error(`social agent list failed: ${message(e)}`), []))) {
      if (late()) break;
      const note = await forSite(accountId, () => runSocialAgent(accountId)).catch(async (e) => {
        console.error(`social agent failed: ${message(e)}`);
        await report("threads", false, `Social agent: ${message(e)}`);
        return null;
      });
      if (note) results.push(`account ${accountId} social: ${note}`);
    }
    // Communities to join: a weekly list of searches and drafted answers the owner posts themselves, one site per hour.
    for (const accountId of late() ? [] : await accountsDueForCommunities(1).catch((e) => (console.error(`communities list failed: ${message(e)}`), []))) {
      if (late()) break;
      const note = await forSite(accountId, () => refreshCommunities(accountId)).catch((e) => (console.error(`communities failed: ${message(e)}`), null));
      if (note) results.push(`account ${accountId} communities: ${note}`);
    }
    // The creator finder: weekly per site with the autopilot on and Instagram connected, one site per hour.
    for (const accountId of late() ? [] : await accountsDueForCreators(1).catch((e) => (console.error(`creator list failed: ${message(e)}`), []))) {
      if (late()) break;
      const note = await forSite(accountId, () => runCreatorFinder(accountId)).catch((e) => (console.error(`creator finder failed: ${message(e)}`), null));
      if (note) results.push(`account ${accountId} creators: ${note}`);
    }
    // The weekly report email, one site per hour.
    for (const accountId of late() ? [] : await accountsDueForWeeklyReport(1)) {
      const sent = await sendWeeklyReport(accountId).catch((e) => (console.error(`weekly report failed: ${message(e)}`), false));
      if (sent) results.push(`account ${accountId} weekly report emailed`);
    }
    // The Idea finder: new searches from Google's related searches, People also ask and competitor pages, once a week
    // per site, one site per hour, ahead of the Strategist so its plan can use them.
    for (const accountId of late() ? [] : await accountsDueForIdeas(1)) {
      const conn = await getConnection(accountId).catch(() => null);
      const profile = await readProfile(accountId).catch(() => null);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? "");
      let failure: unknown = null;
      const r = await forSite(accountId, () => runIdeaFinder(accountId, domain)).catch((e) => ((failure = e), console.error(`idea finder failed: ${message(e)}`), null));
      if (r) results.push(`account ${accountId} ideas: ${r.note}`);
      else await markIdeasTried(accountId, failure).catch(() => undefined);
    }
    // AI visibility: once a week per site, whether AI assistants recommend it, ahead of the Strategist so its plan knows.
    for (const accountId of late() ? [] : await accountsDueForAiVisibility(1).catch((e) => (console.error(`ai visibility list failed: ${message(e)}`), []))) {
      const conn = await getConnection(accountId).catch(() => null);
      const profile = await readProfile(accountId).catch(() => null);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? "");
      let failure: unknown = null;
      const r = await forSite(accountId, () => runAiVisibility(accountId, domain)).catch((e) => ((failure = e), console.error(`ai visibility failed: ${message(e)}`), null));
      if (r) results.push(`account ${accountId} AI visibility: ${r.note}`);
      else await markAiVisibilityTried(accountId, failure).catch(() => undefined);
    }
    // The Strategist plans each site's week (one site per hour, so AI use stays small).
    for (const accountId of late() ? [] : await accountsDueForStrategy(1)) {
      const conn = await getConnection(accountId).catch(() => null);
      const profile = await readProfile(accountId).catch(() => null);
      const domain = conn?.gscSiteUrl ? domainOf(conn.gscSiteUrl) : (profile?.siteDomain ?? "");
      let failure: string | null = null;
      const plan = await forSite(accountId, () => runStrategist(accountId, conn, domain)).catch((e) => ((failure = message(e)), console.error(`strategist failed: ${failure}`), null));
      if (!plan) await markStrategyTried(accountId, failure ?? "No AI key, so no plan was made.");
      if (plan) results.push(`account ${accountId} strategist: ${plan.moves.filter((m) => m.kept).length} of ${plan.moves.length} moves survived review`);
    }
    // The Outreach Drafter, last: it can take a few minutes, so every other agent gets its turn first.
    for (const accountId of late() ? [] : await accountsDueForDrafts(1)) {
      let note: string;
      try {
        note = await forSite(accountId, () => runOutreachDrafter(accountId));
        results.push(`account ${accountId} outreach drafts: ${note}`);
      } catch (e) {
        note = `failed: ${message(e)}`;
        console.error(`outreach drafter failed: ${message(e)}`);
        await report("outreach-drafter", false, message(e));
      }
      // Tried either way, so one site never holds up the others; it is tried again next week.
      await markDraftsMade(accountId, note).catch((e) => console.error(`outreach drafter couldn't save: ${message(e)}`));
    }
    if (late()) results.push("time budget used, the rest waits for the next hour");
    console.log(`autopilot tick: ${results.join(" | ") || "nothing due"}`);
    await heartbeatEnd(beat, null);
    await finishTick();
    // Only a count: the details stay in the logs, so the response tells a caller nothing about any site.
    return json({ ok: true, count: results.length });
  } catch (err) {
    console.error(`autopilot tick failed: ${message(err)}`);
    await heartbeatEnd(beat, message(err));
    await finishTick();
    return json({ ok: false }, 500);
  }
}

/**
 * Public and safe for any uptime monitor: only whether the hourly run is
 * healthy, never a site's data. 503 when it isn't, so a monitor can alert.
 */
export async function heartbeat(): Promise<Response> {
  const hb = await readHeartbeat().catch(() => null);
  const v = judgeHeartbeat(hb);
  return json({ ok: v.ok, text: v.text, lastRun: hb?.startedAt ?? null }, v.ok ? 200 : 503);
}

// ---------- Shopify connection ----------

/** "Connect Shopify": sends the customer to their store to approve the app. */
export async function shopifyInstall(req: Request): Promise<Response> {
  const account = await currentAccount(req);
  if (!account) return redirect(`${appOrigin(req)}/analytics`);
  if (account.role === "member") return redirect(`${appOrigin(req)}/analytics?${new URLSearchParams({ shopify_error: OWNER_ONLY })}#autopilot`);
  const shop = normalizeShopDomain(new URL(req.url).searchParams.get("shop") ?? "");
  if (!shop) return redirect(`${appOrigin(req)}/analytics?shopify_error=Enter+your+store+name,+like+mystore.myshopify.com#autopilot`);
  try {
    const state = crypto.randomBytes(16).toString("hex");
    return redirect(await authorizeUrl(shop, shopifyRedirectUri(req), state), tempCookie(req, SHOPIFY_STATE_COOKIE, state, 600));
  } catch (err) {
    return redirect(`${appOrigin(req)}/analytics?${new URLSearchParams({ shopify_error: message(err) })}#autopilot`);
  }
}

export async function shopifyCallback(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const back = (p: Record<string, string>) =>
    redirect(`${appOrigin(req)}/analytics?${new URLSearchParams(p)}#autopilot`, tempCookie(req, SHOPIFY_STATE_COOKIE, "", 0));
  const account = await currentAccount(req);
  if (!account) return back({ shopify_error: "Please sign in, then connect your store again." });
  if (account.role === "member") return back({ shopify_error: OWNER_ONLY });
  const shop = normalizeShopDomain(params.get("shop") ?? "");
  const code = params.get("code");
  // The state must be the one this browser was given at install: without it, someone could link their own store
  // to another person's account by sending them a callback link.
  const state = params.get("state");
  if (!shop || !code || !state || state !== readCookie(req, SHOPIFY_STATE_COOKIE) || !(await verifyCallbackHmac(params))) {
    return back({ shopify_error: "The connection link expired or was invalid. Please try again." });
  }
  try {
    await completeInstall(account.id, shop, code);
    // The store's domain is known now: find its Search Console and Analytics properties.
    await autoMatch(account.id).catch(() => undefined);
    const name = await shopName({ accountId: account.id, shopDomain: shop }).catch(() => shop);
    return back({ shopify: name });
  } catch (err) {
    return back({ shopify_error: message(err) });
  }
}

export const shopifyDisconnect = (req: Request) =>
  ownerOnly(req, async (account) => {
    await saveAccountAutopilot(account.id, { shopDomain: "", shopTokenEnc: null, enabled: false });
    // The store's sales are no longer this account's to show.
    await sql`DELETE FROM insights_report_cache WHERE cache_key = ${`shopsales:${account.id}`}`.catch(() => undefined);
    return json({ settings: await autopilotView(account.id, account.admin) });
  });

/** Shopify's app and privacy webhooks (app/uninstalled, shop/redact, customers/*). */
export async function shopifyWebhook(req: Request): Promise<Response> {
  const raw = await req.text();
  if (!(await verifyWebhookHmac(raw, req.headers.get("x-shopify-hmac-sha256")).catch(() => false))) {
    return new Response("Invalid signature", { status: 401 });
  }
  const topic = req.headers.get("x-shopify-topic") ?? "";
  const shop = req.headers.get("x-shopify-shop-domain") ?? "";
  if (topic === "app/uninstalled" || topic === "shop/redact") {
    await ensureSchema();
    // Forgetting the store connection, and the store's leads when the store is erased.
    await sql`UPDATE insights_account_autopilot SET shop_domain = NULL, shop_token_enc = NULL, enabled = false WHERE shop_domain = ${shop}`;
    // The store's leads go with it (each lead remembers its store, so this works after an uninstall too), and so do the
    // copies those requests made in the CRM.
    if (topic === "shop/redact") {
      // Only the requests from this store: each of its leads' emails, on each account that holds them.
      for (const a of await leadAccounts(shop)) {
        for (const em of await leadEmails(shop, a)) {
          await forgetLeadCopies(a, em).catch(async (e) => {
            console.error(`CRM copies not erased: ${message(e)}`);
            await report("leads", false, `A store asked for its data to be erased, but the CRM copies couldn't be (${message(e)})`);
          });
        }
      }
      await forgetShopLeads(shop);
    }
  }
  const email = (() => { try { return String(JSON.parse(raw)?.customer?.email ?? "").trim(); } catch { return ""; } })();
  if (topic === "customers/redact" && email) {
    for (const a of await leadAccounts(shop, email)) {
      await forgetLeadCopies(a, email).catch(async (e) => {
        console.error(`CRM copy not erased: ${message(e)}`);
        await report("leads", false, `A customer asked for their data to be erased, but the CRM copy couldn't be (${message(e)})`);
      });
    }
    await forgetLeadEmail(shop, email);
  }
  if (topic === "customers/data_request" && email) {
    // What the app keeps about this person is the leads they sent; it is kept for the store owner to hand over.
    const leads = await leadsForEmail(shop, email);
    if (leads.length) {
      await sql`INSERT INTO insights_settings (key, value) VALUES (${`data_request:${shop}:${Date.now()}`}, ${JSON.stringify({ leads: leads.length })})`;
      console.warn(`data request from ${shop}: ${leads.length} lead(s) on record for the owner to hand over`);
    }
  }
  return new Response(null, { status: 200 });
}

// ---------- Threads ----------

const THREADS_STATE_COOKIE = "insights_threads_state";
const threadsRedirectUri = (req: Request) => `${appOrigin(req)}/api/auth/threads/callback`;

async function threadsApp(): Promise<{ id: string; secret: string } | null> {
  const p = await readPlatformSettings();
  return p.threadsAppId && p.threadsAppSecret ? { id: p.threadsAppId, secret: p.threadsAppSecret } : null;
}

/** Whether Threads is connected for this site, its posts, and the automatic posting choice. */
export const threadsStatus = (req: Request) =>
  withAccount(req, async (account) => {
    const configured = Boolean(await threadsApp());
    const link = await freshLink(account.id).catch(() => null);
    const expired = link ? Date.parse(link.expiresAt) <= Date.now() : false;
    return json({
      configured,
      connected: Boolean(link) && !expired,
      expired,
      username: link?.username ?? null,
      auto: link?.auto ?? false,
      autoReply: link?.autoReply ?? false,
      lastError: link?.lastError ?? null,
      posts: link ? await threadsPosts(account.id) : [],
      postedThisWeek: link ? await postsThisWeek(account.id) : 0,
      cap: WEEKLY_POST_CAP,
    });
  });

/** A Threads connect link tied to this account (opened at the top level, also from inside Shopify admin). */
export const threadsLinkStart = (req: Request) =>
  ownerOnly(req, async (account) => {
    if (!(await threadsApp())) return json({ error: "Threads isn't set up on DashPatrol yet." }, 400);
    const acct = await readAccountAutopilot(account.id);
    const embedded = Boolean(req.headers.get("authorization"));
    const back = embedded && acct.shopDomain ? await adminAppUrl(acct.shopDomain) : `${appOrigin(req)}/analytics`;
    const session = (await currentAccount(req).catch(() => null))?.id === account.id;
    return json({ url: `${appOrigin(req)}/api/auth/threads/start?link=${encodeURIComponent(googleLinkTicket(account.id, back, session, "threads"))}` });
  });

/** Sends the owner to Threads to allow posting. */
export async function threadsAuthStart(req: Request): Promise<Response> {
  const app = await threadsApp();
  const ticket = new URL(req.url).searchParams.get("link");
  if (!app || readLinkTicket(ticket)?.purpose !== "threads") return redirect(`${appOrigin(req)}/analytics?auth_error=${encodeURIComponent("Please start again from Share this week.")}`);
  const state = `${ticket}.${crypto.randomBytes(16).toString("hex")}`;
  return redirect(threadsAuthorizeUrl(app.id, threadsRedirectUri(req), state), tempCookie(req, THREADS_STATE_COOKIE, state, 900));
}

/** Threads redirects here: the token is kept for this account only. */
export async function threadsAuthCallback(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const clear = tempCookie(req, THREADS_STATE_COOKIE, "", 0);
  const state = params.get("state") ?? "";
  const ticket = state.slice(0, state.lastIndexOf("."));
  const ticketed = state && state === readCookie(req, THREADS_STATE_COOKIE) ? readLinkTicket(ticket, LINK_FINISH_MS) : null;
  const link = ticketed?.purpose === "threads" ? ticketed : null;
  const home = link?.returnTo || `${appOrigin(req)}/analytics`;
  const back = (p: Record<string, string>) => redirect(`${home}${home.includes("?") ? "&" : "?"}${new URLSearchParams(p)}`, clear);
  if (params.get("error")) return back({ auth_error: "Threads access was not allowed. Nothing changed." });
  const code = params.get("code");
  const app = await threadsApp();
  if (!code || !link || !app) return back({ auth_error: "The Threads link expired. Please try again from Share this week." });
  try {
    const here = await currentAccount(req).catch(() => null);
    if (here?.role === "member") throw new Error(OWNER_ONLY);
    if (link.session && here && here.id !== link.accountId) throw new Error("This browser is signed in to a different account. Connect Threads from inside that account instead.");
    if (link.session && !here) throw new Error("Please sign in again, then connect Threads from the app.");
    if (!(await useLinkTicket(link))) throw new Error("That link was already used. Please start again from the app.");
    const out = await exchangeThreadsCode(app, code, threadsRedirectUri(req));
    // Kept aside until the person who just allowed it on Threads confirms the site, in this same browser:
    // a link someone else sends can't quietly put a stranger's Threads profile on their site.
    const id = await holdThreads(link.accountId, out, home);
    const confirm = crypto.randomBytes(16).toString("hex");
    const profile = await readProfile(link.accountId).catch(() => null);
    const site = profile?.siteDomain || (await readAccountAutopilot(link.accountId).catch(() => null))?.shopDomain || "your site";
    return threadsConfirmPage(req, { id, confirm, username: out.username, site }, clear, tempCookie(req, THREADS_CONFIRM_COOKIE, `${id}.${confirm}`, 900));
  } catch (err) {
    return back({ auth_error: message(err) });
  }
}

const THREADS_CONFIRM_COOKIE = "insights_threads_confirm";

function threadsConfirmPage(req: Request, p: { id: string; confirm: string; username: string; site: string }, ...cookies: string[]): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect Threads</title>
<style>body{margin:0;background:#F7F3EC;color:#1F1D1A;font:16px/1.5 Inter,system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
main{max-width:460px;background:#fff;border:1px solid #E6E0D6;border-radius:16px;padding:24px}h1{font-size:20px;margin:0 0 12px}
button{font:600 15px Inter,system-ui,sans-serif;border:0;border-radius:10px;padding:10px 16px;cursor:pointer}.yes{background:#0F5A32;color:#fff}.no{background:#EFEAE1;color:#1F1D1A;margin-left:8px}</style></head>
<body><main><h1>Post to Threads as @${escapeHtml(p.username)}?</h1>
<p>DashPatrol will post about new articles from <strong>${escapeHtml(p.site)}</strong> to this Threads profile, only when you click Post to Threads or turn on automatic posting.</p>
<p>If this isn't your site, click Cancel.</p>
<form method="post" action="${appOrigin(req)}/api/auth/threads/confirm"><input type="hidden" name="id" value="${escapeHtml(p.id)}"><input type="hidden" name="confirm" value="${escapeHtml(p.confirm)}">
<button class="yes" name="answer" value="yes">Connect</button><button class="no" name="answer" value="no">Cancel</button></form></main></body></html>`;
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY" });
  cookies.forEach((c) => headers.append("Set-Cookie", c));
  return new Response(html, { status: 200, headers });
}

/** The Connect or Cancel click on the confirm page, from the same browser that allowed it on Threads. */
export async function threadsAuthConfirm(req: Request): Promise<Response> {
  const form = await req.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const confirm = String(form?.get("confirm") ?? "");
  const clear = tempCookie(req, THREADS_CONFIRM_COOKIE, "", 0);
  const fallback = `${appOrigin(req)}/analytics`;
  const go = (to: string, p: Record<string, string>) => redirect(`${to}${to.includes("?") ? "&" : "?"}${new URLSearchParams(p)}`, clear);
  try {
    if ((await currentAccount(req).catch(() => null))?.role === "member") return go(fallback, { auth_error: OWNER_ONLY });
    const pending = id ? await readPending(id) : null;
    if (!pending || !id || !confirm || readCookie(req, THREADS_CONFIRM_COOKIE) !== `${id}.${confirm}`) {
      return go(fallback, { auth_error: "That Threads link expired. Please connect Threads again from Share this week." });
    }
    if (form?.get("answer") !== "yes") {
      await dropPending(id);
      return go(pending.returnTo || fallback, { auth_error: "Threads was not connected. Nothing changed." });
    }
    const to = await confirmPending(id);
    if (!to) return go(fallback, { auth_error: "That Threads link expired. Please connect Threads again from Share this week." });
    return go(to, { connected: "threads" });
  } catch (err) {
    return go(fallback, { auth_error: message(err) });
  }
}

/** Posts one article's share post to Threads. Only the owner's click (or their own automatic posting choice) calls this. */
export const threadsPost = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = (await req.json().catch(() => ({}))) as { changeId?: string };
    // Sabbath rest: nothing is posted from Friday sundown to Saturday sundown.
    if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Post it again after Saturday sundown." }, 409);
    const item = (await readShareKits(account.id)).find((i) => i.changeId === String(b.changeId ?? ""));
    if (!item) return json({ error: "That article isn't on the list anymore." }, 404);
    const out = await postToThreads(account.id, item, "owner");
    if (!out.ok) return json({ error: out.error }, out.status);
    return json({ ok: true, post: out.post, postedThisWeek: await postsThisWeek(account.id) });
  });

/** Turns automatic posting to Threads on or off for this site. */
export const threadsSettings = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = (await req.json().catch(() => ({}))) as { auto?: unknown; autoReply?: unknown };
    const link = await getThreads(account.id);
    if (!link) return json({ error: "Connect Threads first." }, 400);
    // Each switch only changes when it is sent, so turning one on never turns the other off.
    if (typeof b.auto === "boolean") await setThreadsAuto(account.id, b.auto);
    if (typeof b.autoReply === "boolean") await setThreadsAutoReply(account.id, b.autoReply);
    return json({ ok: true, auto: typeof b.auto === "boolean" ? b.auto : link.auto, autoReply: typeof b.autoReply === "boolean" ? b.autoReply : link.autoReply });
  });

/** The social agent's drafts for this site: educational posts and answers to replies, waiting for the owner. */
export const socialAgent = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { type?: string; id?: string; action?: string; text?: unknown };
      const id = String(b.id ?? "");
      const edited = typeof b.text === "string" ? b.text : null;
      if (!id || (b.type !== "post" && b.type !== "reply")) return json({ error: "Nothing to do." }, 400);
      const refused = refuseMember(account, "social", b.action);
      if (refused) return refused;
      if (b.action === "skip") {
        if (b.type === "post") await skipPost(account.id, id);
        else await skipReply(account.id, id);
      } else if (b.action === "approve") {
        // Sabbath rest: nothing is posted from Friday sundown to Saturday sundown.
        if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Approve it again after Saturday sundown." }, 409);
        const out = b.type === "post" ? await approvePost(account.id, id, edited, "owner") : await approveReply(account.id, id, edited, "owner");
        if (!out.ok) return json({ error: out.error }, out.status);
      } else return json({ error: "Nothing to do." }, 400);
    }
    const communities = (await readCommunities(account.id)).items.map((c) => ({ ...c, line: communityLine(c) }));
    return json({ ...(await socialDrafts(account.id)), postedThisWeek: await postsThisWeek(account.id), cap: WEEKLY_POST_CAP, replyCap: REPLY_DAILY_CAP, communities, landingNotes: await landingNotes(account.id) });
  });

/** The Creators card: Instagram creators found for this site, with Draft message and Dismiss. Nothing is sent from here. */
export const creatorsApi = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { action?: string; handle?: string };
      const handle = String(b.handle ?? "");
      try {
        if (b.action === "dismiss") await dismissCreator(account.id, handle);
        else if (b.action === "add") await addCreator(account.id, handle);
        else if (b.action === "draft") {
          if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Draft it again after Saturday sundown." }, 409);
          const out = await draftCreatorMessage(account.id, handle);
          if (!out.ok) return json({ error: out.error }, out.status);
        } else return json({ error: "Nothing to do." }, 400);
      } catch (err) {
        return json({ error: publicError(err, "creators") }, 400);
      }
    }
    return json(await creatorsView(account.id));
  });

/** The Store audit card: the latest audit, and Run now (once a day; never in the Sabbath or while the autopilot is paused). */
export const storeAuditApi = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string; checkAt?: string };
      const refused = refuseMember(account, "storeAudit", b.action);
      if (refused) return refused;
      if (b.action === "apply-price" || b.action === "undo-price") {
        if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
        if (typeof b.id !== "string" || !b.id) return json({ error: "Nothing to do." }, 400);
        const why = await applyPriceFix(account.id, b.id, typeof b.checkAt === "string" ? b.checkAt : null, b.action === "undo-price");
        if (why) return json({ error: why }, 409);
        return json(await storeAuditView(account.id));
      }
      if (b.action !== "run") return json({ error: "Nothing to do." }, 400);
      if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Run it again after Saturday sundown." }, 409);
      if (!(await readAccountAutopilot(account.id)).enabled) return json({ error: "The autopilot is paused. Turn it on to run the store audit." }, 409);
      if (!(await takeRunNow(account.id))) return json({ error: "The store audit can run once a day. Try again tomorrow." }, 429);
      await runStoreAudit(account.id, Date.now() + 100_000);
    }
    return json(await storeAuditView(account.id));
  });

/** The Speed card: the Speed agent's measurements and fixes, and the Image agent's lighter copies with Shrink and Undo. */
export const speedApi = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string; checkAt?: string };
      if (b.action !== "shrink" && b.action !== "undo") return json({ error: "Nothing to do." }, 400);
      const refused = refuseMember(account, "speed", b.action);
      if (refused) return refused;
      if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
      if (typeof b.id !== "string" || !b.id) return json({ error: "Nothing to do." }, 400);
      const why = await applyImage(account.id, b.id, typeof b.checkAt === "string" ? b.checkAt : null, b.action === "undo");
      if (why) return json({ error: why }, 409);
    }
    return json(await speedView(account.id));
  });

/**
 * A lead from a form on the site (public). The page sends a copy of what the visitor typed, keyed by the site's public
 * key; it is kept on the account, then saved in Shopify Customers. Only the site's own pages may send one.
 */
export async function leadApi(req: Request): Promise<Response> {
  const origin = req.headers.get("origin");
  const done = (status = 204) => new Response(null, { status, headers: origin ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {} });
  try {
    if (Number(req.headers.get("content-length") ?? 0) > 8000) return done(413);
    const accountId = await accountForSiteKey(new URL(req.url).searchParams.get("k") ?? "");
    if (!accountId) return done(404);
    // A site that couldn't be read just now (undefined) is kept and sent by the hourly run, not marked as storeless.
    const [profile, site] = await Promise.all([readProfile(accountId), siteFor(accountId).catch(() => undefined)]);
    const store = site?.store ?? null;
    if (!fromSite(origin, profile.siteDomain, store?.shopDomain)) return done(403);
    const text = await readCapped(req, 8000);
    const lead = cleanLead((() => { try { return JSON.parse(text); } catch { return null; } })());
    // A bot or an unusable email gets the same quiet answer as a real request.
    if (!lead) return done();
    // The address the platform's proxy added last; earlier entries are whatever the sender wrote.
    const ip = (req.headers.get("x-forwarded-for") ?? "").split(",").at(-1)?.trim() ?? "";
    const kept = await keepLead(accountId, lead, ip, store?.shopDomain ?? null);
    // The request also becomes a contact in the owner's CRM (a held one is not: a flood can't fill the CRM).
    if (!kept.held) {
      const added = await contactFromLead(accountId, lead).then(() => true, async (e) => {
        console.error(`lead not added to the CRM: ${message(e)}`);
        await report("leads", false, `A lead was kept but not added to the CRM (${message(e)})`);
        return false;
      });
      // The rest of the team hears about it (no names or addresses on the board, and none of the visitor's own words).
      // One note a week with the count, so a busy form doesn't push the other agents' notes off the board.
      if (added) {
        const [n] = await sql`SELECT count(*) AS n FROM insights_crm_activities WHERE account_id = ${accountId} AND kind = 'lead' AND at > date_trunc('week', now())`.catch(() => [{ n: 1 }]);
        const count = Math.max(1, Number(n?.n ?? 1));
        await postNote(accountId, "Leads keeper", "found", `${count} ${count === 1 ? "request" : "requests"} came in from the website form this week, and each is in the CRM.`, { ref: `leads:${isoWeek()}` });
      }
    }
    // Only this request is sent now; anything else waiting goes with the hourly run.
    if (!kept.held && site !== undefined && !isSabbath()) {
      await syncLeads(accountId, store, 1, [kept.id]).catch(async (e) => {
        console.error(`lead not saved in Shopify yet: ${message(e)}`);
        await report("leads", false, `A lead was kept but not sent to Shopify (${message(e)}); the hourly run tries again`);
      });
    }
  } catch (e) {
    console.error(`lead not kept: ${message(e)}`);
    return done(500);
  }
  return done();
}

/**
 * The CRM: GET returns the pipeline (or one contact's timeline with ?contact=ID, or archived contacts with
 * ?archived=1); POST does one action the owner clicked.
 */
export const crmApi = (req: Request) =>
  withAccount(req, async (account) => {
    const q = new URL(req.url).searchParams;
    if (req.method === "GET") {
      const id = q.get("contact");
      if (id) {
        const t = await contactTimeline(account.id, id);
        if (!t) return json({ error: "That contact isn't here anymore." }, 404);
        // What they bought in the store is read live; a slow or failed read never holds up the contact.
        const orders = await Promise.race([
          (async () => contactOrders((await siteFor(account.id).catch(() => null))?.store ?? null, t.contact.email))(),
          new Promise<null>((done) => setTimeout(() => done(null), 8000)),
        ]).catch((e) => (console.error(`contact orders not read: ${message(e)}`), "failed" as const));
        return json({ ...t, stock: await stockFor(account.id, t.contact.id), files: await filesFor(account.id, t.contact.id), orders });
      }
      if (q.get("archived")) return json({ contacts: await archivedContacts(account.id) });
      // A page of contacts for a search, or up to 5,000 for an export, worked out in the database.
      if (q.get("search")) {
        const page = Number(q.get("page") ?? 0);
        const reach = q.get("reach");
        return json(await searchContacts(account.id, {
          q: q.get("q") ?? "", stage: q.get("stage") ?? "", segment: q.get("segment") ?? "", tag: q.get("tag") ?? "",
          reach: reach === "email" || reach === "phone" ? reach : "", page: Number.isInteger(page) && page >= 0 ? page : 0,
        }, q.get("export") ? 5000 : [10, 30, 50, 100].includes(Number(q.get("size"))) ? Number(q.get("size")) : undefined));
      }
      const fileId = q.get("file");
      if (fileId) {
        const f = await readCrmFile(account.id, fileId);
        if (!f) return json({ error: "That file isn't here anymore." }, 404);
        // Always a download, never shown inside the app's page, so no file can run anything there.
        return new Response(new Uint8Array(f.bytes), {
          headers: {
            "Content-Type": f.mime,
            "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(f.name)}`,
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
            "Cache-Control": "private, no-store",
          },
        });
      }
      const gmail = await getGmail(account.id).catch(() => null);
      const [view, stock, settings] = await Promise.all([crmView(account.id, q.get("segment") ?? "", Number(q.get("cards") ?? 10)), stockSummary(account.id), readCrmSettings(account.id)]);
      return json({ ...view, stock, settings, gmail: { connected: Boolean(gmail), email: gmail?.email ?? null, sentToday: gmail ? await sentToday(account.id).catch(() => 0) : 0, cap: DAILY_SEND_CAP } });
    }
    // Nothing bigger than a 3 MB file (about 4 MB as text) is read at all.
    if (Number(req.headers.get("content-length") ?? 0) > 4_400_000) return json({ error: "That is too much to send at once. Files up to 3 MB can be kept here; for bigger files, put them in Google Drive and add the link." }, 413);
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const refused = refuseMember(account, "crm", b.action);
    if (refused) return refused;
    let id: string | undefined;
    try {
      switch (b.action) {
        case "save": id = await saveContact(account.id, b.contact, b.id); break;
        case "move": await moveContact(account.id, b.id, b.stage); break;
        case "archive": await archiveContact(account.id, b.id, true); break;
        case "restore": await archiveContact(account.id, b.id, false); break;
        case "activity": await addActivity(account.id, b.id, b.activity); break;
        case "task": await setTaskDone(account.id, b.taskId, b.done === true); break;
        case "deleteActivity": await deleteActivity(account.id, b.activityId); break;
        case "logEmail": await logEmail(account.id, b.id, b.email); break;
        case "template": await saveCrmTemplate(account.id, b.template); break;
        case "deleteTemplate": await deleteCrmTemplate(account.id, b.templateId); break;
        case "stages": await saveStages(account.id, b.stages); break;
        case "settings": await saveCrmSettings(account.id, b.settings); break;
        case "stock": await addStock(account.id, b.id, b.stock); break;
        case "count": await countStock(account.id, b.stockId, b.count); break;
        case "paid": await setCountPaid(account.id, b.countId, b.paid === true); break;
        case "closeStock": await closeStock(account.id, b.stockId); break;
        case "draft": {
          if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
          if (typeof b.id !== "string") return json({ error: "Nothing to do." }, 400);
          await draftEmail(account.id, b.id, b.kind === "followup" ? "followup" : "intro", typeof b.lastSubject === "string" ? b.lastSubject : null);
          break;
        }
        case "discardDraft": await discardDraft(account.id, b.id); break;
        case "fileLink": await addFileLink(account.id, b.id, b.file); break;
        case "upload": await uploadFile(account.id, b.id, b.file); break;
        case "deleteFile": await deleteCrmFile(account.id, b.fileId); break;
        case "draftAll": {
          if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
          const out = await draftDueEmails(account.id, 5, Date.now() + 50_000);
          return json({ written: out.written, failed: out.waiting ? [out.waiting] : out.failed });
        }
        case "import": return json({ result: await importContacts(account.id, b.rows) });
        case "draftSegment": {
          if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
          return json(await draftSegment(account.id, b.segment, Date.now() + 50_000));
        }
        case "email": {
          const out = await emailContact(account.id, b.id, b.email);
          if (!out.ok) return json({ error: out.error }, out.status);
          return json({ sent: { to: out.to, from: out.from, sentToday: out.sentToday } });
        }
        default: return json({ error: "Nothing to do." }, 400);
      }
    } catch (e) {
      return json({ error: publicError(e, "crm") }, 400);
    }
    return json({ ok: true, id });
  });

/**
 * The Newsletter: GET returns the settings (keys only as "saved"), subscriber counts, the latest subscribers (or a
 * search with ?q=) and the emails; POST does one action the owner clicked. Nothing is sent without the approve click.
 */
export const newsletterApi = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "GET") {
      const p = new URL(req.url).searchParams;
      if (p.get("metrics")) return json(await newsletterMetrics(account.id));
      if (p.get("crm")) return json({ contacts: await crmCandidates(account.id, p.get("q") ?? "") });
      const view = await newsletterView(account.id, p.get("q") ?? "");
      // Where a test from this person goes first: their own sign in email (a team member's) or the owner's.
      const testTo = notMainSignIn(account) ? account.email : view.ownerEmail;
      return json({ ...view, testTo, webhookUrl: `${appOrigin(req)}/api/newsletter/webhook?a=${account.id}` });
    }
    if (Number(req.headers.get("content-length") ?? 0) > 3_500_000) return json({ error: "That is too much at once. Import up to 20,000 people at a time." }, 413);
    const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    const rest = () => json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
    const refused = refuseMember(account, "newsletter", b.action);
    if (refused) return refused;
    try {
      switch (b.action) {
        case "settings": return json({ ok: true, note: await saveNewsletterSettings(account.id, b.settings, appOrigin(req)) });
        case "import": return json({ result: await importList(account.id, b.text, b.confirmed, b.consent, "import", b.welcome) });
        case "add": return json({ result: await importList(account.id, b.text, b.confirmed, b.consent, "manual", b.welcome) });
        case "shopify": return json({ result: await importFromShopify(account.id, Date.now() + 50_000, b.welcome) });
        case "unsubscribe": await ownerUnsubscribe(account.id, b.id); break;
        case "save": return json({ ok: true, id: await saveCampaign(account.id, b.campaign, b.id) });
        case "delete": await deleteCampaign(account.id, b.id); break;
        case "draft": {
          if (isSabbath()) return rest();
          return json({ ok: true, id: await draftFromLatestArticle(account.id) });
        }
        case "test": {
          if (isSabbath()) return rest();
          // A member's test goes to the member who pressed it; the owner's to the owner.
          return json({ ok: true, to: await sendTest(account.id, b.id, appOrigin(req), notMainSignIn(account) ? account.email : undefined, account.role === "owner") });
        }
        case "approve": return json({ ok: true, count: await approveCampaign(account.id, b.id, b.count, appOrigin(req), b.scheduledAt) });
        case "stop": await stopCampaign(account.id, b.id); break;
        case "audience": return json({ ok: true, count: await saveAudience(account.id, b.id, b.audience) });
        case "crm": return json({ result: await addCrmPeople(account.id, b.id, b.contactIds, b.agreed, b.consent) });
        case "typed": return json({ result: await addTyped(account.id, b.id, b.text, b.confirmed, b.consent) });
        case "sendNow": {
          if (isSabbath()) return rest();
          return json({ result: await sendNow(account.id, b, appOrigin(req)) });
        }
        case "tag": return json({ ok: true, changed: await tagSubscribers(account.id, b.ids, b.tag, b.remove === true) });
        case "retry": await retryCampaign(account.id, b.id); break;
        default: return json({ error: "Nothing to do." }, 400);
      }
    } catch (e) {
      return json({ error: publicError(e, "newsletter") }, 400);
    }
    return json({ ok: true });
  });

function newsletterPage(title: string, body: string, status = 200): Response {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escapeNewsletter(title)}</title>
<style>body{margin:0;background:#F7F3EC;color:#2B2A27;font:16px/1.5 system-ui,sans-serif}main{max-width:480px;margin:12vh auto;padding:0 16px}button{padding:10px 18px;border-radius:8px;border:0;background:#2B2A27;color:#fff;font:inherit;cursor:pointer}</style></head>
<body><main>${body}</main></body></html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", "Referrer-Policy": "no-referrer" },
  });
}

/**
 * Unsubscribe (public, no sign in), by the token in the email's link. GET shows a confirmation button; POST
 * unsubscribes right away, which is also what a mail app's one click unsubscribe sends (RFC 8058).
 */
export async function newsletterUnsubscribe(req: Request): Promise<Response> {
  const token = new URL(req.url).searchParams.get("t");
  try {
    if (token === "test") return newsletterPage("Test email", "<h1>This was a test email</h1><p>In the real email, this link unsubscribes the person who got it.</p>");
    const who = await subscriberByToken(token);
    if (!who) return newsletterPage("Link not found", "<h1>This link doesn't work</h1><p>It may be cut short. Try the unsubscribe link in the email again.</p>", 404);
    if (req.method === "POST") {
      await unsubscribeByToken(token, new URL(req.url).searchParams.get("c"));
      return newsletterPage("Unsubscribed", `<h1>You are unsubscribed</h1><p>${escapeNewsletter(who.email)} won't get more emails from ${escapeNewsletter(who.brand)}.</p>`);
    }
    if (who.status !== "subscribed") return newsletterPage("Unsubscribed", `<h1>You are unsubscribed</h1><p>${escapeNewsletter(who.email)} doesn't get emails from ${escapeNewsletter(who.brand)}.</p>`);
    const from = new URL(req.url).searchParams.get("c");
    const action = `/api/newsletter/unsubscribe?t=${encodeURIComponent(token ?? "")}${from && /^\d{1,18}$/.test(from) ? `&c=${from}` : ""}`;
    return newsletterPage(
      "Unsubscribe",
      `<h1>Unsubscribe?</h1><p>Stop emails from ${escapeNewsletter(who.brand)} to ${escapeNewsletter(who.email)}.</p><form method="post" action="${escapeNewsletter(action)}"><button type="submit">Unsubscribe</button></form>`,
    );
  } catch (e) {
    console.error(`unsubscribe failed: ${message(e)}`);
    await report("newsletter", false, `An unsubscribe click couldn't be saved (${message(e)})`);
    return newsletterPage("Please try again", "<h1>Something went wrong</h1><p>Please try the link again in a minute.</p>", 500);
  }
}

/** Resend's delivery events for one site (public, signed with the site's own webhook secret): bounces and spam complaints. */
export async function newsletterWebhook(req: Request): Promise<Response> {
  const accountId = new URL(req.url).searchParams.get("a") ?? "";
  const body = await readCapped(req, 200_000).catch(() => null);
  if (body === null) return json({ error: "too large" }, 413);
  const secret = await webhookSecretFor(accountId).catch(() => null);
  // The same answer whether or not a secret is saved, so nobody can tell which sites set one up.
  if (!secret) return json({ error: "bad signature" }, 401);
  const ok = verifySvix(secret, { id: req.headers.get("svix-id"), timestamp: req.headers.get("svix-timestamp"), signature: req.headers.get("svix-signature") }, body);
  if (!ok) return json({ error: "bad signature" }, 401);
  try {
    // Kept once per Svix message id (Resend retries deliveries), tied to its send; bounces and complaints also take the
    // person off the list (recordEvent).
    await recordEvent(accountId, req.headers.get("svix-id") ?? "", JSON.parse(body));
    return json({ ok: true });
  } catch (e) {
    console.error(`newsletter webhook failed: ${message(e)}`);
    await report("newsletter", false, `An event from Resend couldn't be saved (${message(e)})`);
    return json({ error: "failed" }, 500);
  }
}

/** The Leads card: the site's latest form requests and whether each is in Shopify yet. */
export const leadsApi = (req: Request) => withAccount(req, async (account) => json(await leadsView(account.id)));

/** The Conversion card: the latest check, and the owner's Add (their approval) and Undo of a product page section. */
export const conversionApi = (req: Request) =>
  withAccount(req, async (account) => {
    if (req.method === "POST") {
      const b = (await req.json().catch(() => ({}))) as { action?: string; id?: string; checkAt?: string };
      if (b.action !== "add" && b.action !== "undo") return json({ error: "Nothing to do." }, 400);
      const refused = refuseMember(account, "conversion", b.action);
      if (refused) return refused;
      if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
      if (typeof b.id !== "string" || !b.id) return json({ error: "Nothing to do." }, 400);
      const why = await applyConversionMove(account.id, b.id, typeof b.checkAt === "string" ? b.checkAt : null, b.action === "undo");
      if (why) return json({ error: why }, 409);
    }
    return json(await conversionView(account.id));
  });

/**
 * The Outreach tab: journalists with their pitches, media requests with source answers, and paid opportunities. The
 * owner sets each journalist's status and sends everything themselves; nothing is sent or bought from here.
 */
export const outreachApi = (req: Request) =>
  withAccount(req, async (account) => {
    const b0: unknown = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    if (req.method === "POST") {
      await pressTables();
      const b = b0 as Record<string, unknown> & { action?: string; id?: string; url?: string };
      const id = String(b.id ?? "");
      try {
        switch (b.action) {
          // The owner's own changes: never blocked by the Sabbath or the pause, nothing is sent or changed on a site.
          case "status":
            await journalistAction(account.id, id, { kind: "status", status: b.status });
            break;
          case "emailed":
            await journalistAction(account.id, id, { kind: "emailed" });
            break;
          case "notes":
            await journalistAction(account.id, id, { kind: "notes", notes: b.notes });
            break;
          case "followUp":
            await journalistAction(account.id, id, { kind: "followUp", date: b.date ?? null });
            break;
          case "edit":
            await journalistAction(account.id, id, { kind: "edit", subject: b.subject, body: b.body });
            break;
          case "add":
            await addManualJournalist(account.id, {
              name: b.name,
              jobTitle: b.jobTitle,
              outlet: b.outlet,
              email: b.email,
              phone: b.phone,
              articleUrl: b.articleUrl,
              articleTitle: b.articleTitle,
              location: b.location,
              field: b.field,
              profileUrl: b.profileUrl,
              notes: b.notes,
            });
            break;
          // The owner's own spreadsheet: checked and deduplicated again here, added 500 rows per statement.
          case "template-save":
            await saveTemplate(account.id, (b.template ?? {}) as Record<string, unknown>, () => itemId(`template:${crypto.randomUUID()}`));
            break;
          case "template-delete":
            await deleteTemplate(account.id, b.templateId);
            break;
          case "import-check":
            return json({ existing: await countExisting(account.id, b.keys) });
          case "import":
            return json(await importJournalists(account.id, b.rows, b.tag, itemId));
          case "bulk": {
            const bulk = (b.bulk ?? {}) as { kind?: string; status?: unknown; tag?: unknown };
            if (bulk.kind !== "status" && bulk.kind !== "tag" && bulk.kind !== "delete") return json({ error: "Nothing to do." }, 400);
            await bulkJournalists(account.id, b.ids, bulk.kind === "status" ? { kind: "status", status: bulk.status } : bulk.kind === "tag" ? { kind: "tag", tag: bulk.tag } : { kind: "delete" });
            break;
          }
          case "export": {
            const today = new Date().toISOString().slice(0, 10);
            // Both paths apply the list's rules: other customers' outlets left out, unsafe outlet emails blanked.
            const { otherClientDomains } = await import("./autopilot/clients");
            const others = await otherClientDomains((await readProfile(account.id)).siteDomain ?? "");
            if (Array.isArray(b.ids)) return json({ rows: await journalistsByIds(account.id, b.ids, others, today) });
            return json({ rows: (await listJournalists(account.id, { ...parseListQuery(b.query as Record<string, unknown>), page: 0 }, others, today, undefined, IMPORT_MAX_ROWS)).rows });
          }
          case "dismiss-paid":
            await dismissPaid(account.id, String(b.url ?? ""));
            break;
          case "dismiss-request":
            await dismissRequest(account.id, String(b.url ?? ""));
            break;
          // Work done by the agents: rests in the Sabbath and while the autopilot is paused.
          case "pitch":
          case "answer":
          case "find": {
            if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Try again after Saturday sundown." }, 409);
            if (!(await readAccountAutopilot(account.id)).enabled) return json({ error: "The autopilot is paused. Turn it on first." }, 409);
            if (b.action === "find") {
              if (!(await takeFindNow(account.id))) return json({ error: "Find more works once a day. Try again tomorrow." }, 429);
              await runPress(account.id, Date.now() + 100_000);
              break;
            }
            const out = b.action === "pitch" ? await draftPitch(account.id, id) : await draftAnswer(account.id, String(b.url ?? ""));
            if (!out.ok) return json({ error: out.error }, out.status);
            break;
          }
          default:
            return json({ error: "Nothing to do." }, 400);
        }
      } catch (err) {
        return json({ error: publicError(err, "outreach") }, 400);
      }
    }
    const query = parseListQuery(req.method === "POST" ? ((b0 as { query?: Record<string, unknown> }).query ?? null) : new URL(req.url).searchParams);
    return json(await outreachView(account.id, query));
  });

/** Stops posting to Threads: the saved access is deleted. */
export const threadsDisconnect = (req: Request) =>
  ownerOnly(req, async (account) => {
    await removeThreads(account.id);
    return json({ ok: true });
  });

/** Meta's signed request (Threads or Facebook): the user it names, or null when the signature doesn't match the app secret. */
export function threadsSignedUser(signed: string | null, secret: string): string | null {
  const [sig, payload] = (signed ?? "").split(".");
  if (!sig || !payload) return null;
  const expected = Buffer.from(crypto.createHmac("sha256", secret).update(payload).digest("base64url"));
  const given = Buffer.from(sig.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload.replace(/\+/g, "-").replace(/\//g, "_"), "base64url").toString("utf8")) as { user_id?: string | number };
    return data.user_id != null ? String(data.user_id) : null;
  } catch {
    return null;
  }
}

/** Meta calls this when someone removes DashPatrol from Threads, or asks for their data to be deleted. */
export async function threadsRemoved(req: Request): Promise<Response> {
  const app = await threadsApp().catch(() => null);
  const form = await req.formData().catch(() => null);
  const user = app ? threadsSignedUser(String(form?.get("signed_request") ?? ""), app.secret) : null;
  if (!user) return json({ error: "Not a valid request." }, 400);
  try {
    await removeThreadsUser(user);
  } catch (err) {
    console.error(`threads removal failed: ${message(err)}`);
    return json({ error: "Please try again." }, 500);
  }
  const code = crypto.createHash("sha256").update(`threads-removed:${user}`).digest("hex").slice(0, 16);
  return json({ url: `${appOrigin(req)}/privacy`, confirmation_code: code });
}

/** The donut in the weekly email: drawn here from the signed numbers in its link, never by a third party. */
export async function reportChart(req: Request): Promise<Response> {
  const u = new URL(req.url);
  const png = (() => {
    try {
      return chartFromUrl(u.searchParams.get("d"), u.searchParams.get("s"));
    } catch {
      return null;
    }
  })();
  if (!png) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, immutable" } });
}

// ---------- Facebook Page and Instagram ----------

const FACEBOOK_STATE_COOKIE = "insights_facebook_state";
const FACEBOOK_CONFIRM_COOKIE = "insights_facebook_confirm";
const facebookRedirectUri = (req: Request) => `${appOrigin(req)}/api/auth/facebook/callback`;

async function facebookApp(): Promise<{ id: string; secret: string } | null> {
  const p = await readPlatformSettings();
  return p.facebookAppId && p.facebookAppSecret ? { id: p.facebookAppId, secret: p.facebookAppSecret } : null;
}

/** Whether a Facebook Page (and its Instagram account) is connected for this site, its posts, and the automatic posting choices. */
export const facebookStatus = (req: Request) =>
  withAccount(req, async (account) => {
    const configured = Boolean(await facebookApp());
    const link = await getFacebook(account.id).catch(() => null);
    return json({
      configured,
      connected: Boolean(link),
      pageName: link?.pageName ?? null,
      igUsername: link?.igUsername ?? null,
      hasInstagram: Boolean(link?.igUserId),
      autoFacebook: link?.autoFacebook ?? false,
      autoInstagram: link?.autoInstagram ?? false,
      lastError: link?.lastError ?? null,
      posts: link ? await metaPosts(account.id) : [],
      skips: link ? await metaSkips(account.id) : [],
      postedThisWeek: link ? { facebook: await metaPostsThisWeek(account.id, "facebook"), instagram: await metaPostsThisWeek(account.id, "instagram") } : { facebook: 0, instagram: 0 },
      cap: SOCIAL_WEEKLY_CAP,
    });
  });

/** A Facebook connect link tied to this account (opened at the top level, also from inside Shopify admin). */
export const facebookLinkStart = (req: Request) =>
  ownerOnly(req, async (account) => {
    if (!(await facebookApp())) return json({ error: "Facebook isn't set up on DashPatrol yet." }, 400);
    const acct = await readAccountAutopilot(account.id);
    const embedded = Boolean(req.headers.get("authorization"));
    const back = embedded && acct.shopDomain ? await adminAppUrl(acct.shopDomain) : `${appOrigin(req)}/analytics`;
    const session = (await currentAccount(req).catch(() => null))?.id === account.id;
    // creators=1: the Creators card's "Turn on creator search", which asks again with the creator permissions too.
    const creators = new URL(req.url).searchParams.get("creators") === "1";
    if (creators && !(await getFacebook(account.id))) return json({ error: "Connect Facebook first, under Share this week." }, 400);
    return json({
      url: `${appOrigin(req)}/api/auth/facebook/start?link=${encodeURIComponent(googleLinkTicket(account.id, back, session, "facebook"))}${creators ? "&creators=1" : ""}`,
    });
  });

/** Sends the owner to Facebook to allow posting to a Page they manage. Only a ticket made for Facebook is accepted. */
export async function facebookAuthStart(req: Request): Promise<Response> {
  const app = await facebookApp();
  const ticket = new URL(req.url).searchParams.get("link");
  if (!app || !ticketFor(ticket, "facebook")) return redirect(`${appOrigin(req)}/analytics?auth_error=${encodeURIComponent("Please start again from Share this week.")}`);
  const state = `${ticket}.${crypto.randomBytes(16).toString("hex")}`;
  const creators = new URL(req.url).searchParams.get("creators") === "1";
  return redirect(
    facebookAuthorizeUrl(app.id, facebookRedirectUri(req), state, creators),
    tempCookie(req, FACEBOOK_STATE_COOKIE, state, 900),
    tempCookie(req, FACEBOOK_MODE_COOKIE, creators ? "creators" : "", creators ? 900 : 0),
  );
}

const FACEBOOK_MODE_COOKIE = "insights_facebook_mode";

/** Facebook redirects here: the Pages are held until the person picks one and confirms the site, in this same browser. */
export async function facebookAuthCallback(req: Request): Promise<Response> {
  const params = new URL(req.url).searchParams;
  const clear = tempCookie(req, FACEBOOK_STATE_COOKIE, "", 0);
  const state = params.get("state") ?? "";
  const ticket = state.slice(0, state.lastIndexOf("."));
  const link = state && state === readCookie(req, FACEBOOK_STATE_COOKIE) ? ticketFor(ticket, "facebook", LINK_FINISH_MS) : null;
  const home = link?.returnTo || `${appOrigin(req)}/analytics`;
  const creators = readCookie(req, FACEBOOK_MODE_COOKIE) === "creators";
  const back = (p: Record<string, string>) =>
    redirect(`${home}${home.includes("?") ? "&" : "?"}${new URLSearchParams(p)}`, clear, tempCookie(req, FACEBOOK_MODE_COOKIE, "", 0));
  if (creators) return creatorGrantCallback(req, params, link, back);
  if (params.get("error")) return back({ auth_error: "Facebook access was not allowed. Nothing changed." });
  const code = params.get("code");
  const app = await facebookApp();
  if (!code || !link || !app) return back({ auth_error: "The Facebook link expired. Please try again from Share this week." });
  try {
    const here = await currentAccount(req).catch(() => null);
    if (here?.role === "member") throw new Error(OWNER_ONLY);
    if (link.session && here && here.id !== link.accountId) throw new Error("This browser is signed in to a different account. Connect Facebook from inside that account instead.");
    if (link.session && !here) throw new Error("Please sign in again, then connect Facebook from the app.");
    if (!(await useLinkTicket(link))) throw new Error("That link was already used. Please start again from the app.");
    const out = await exchangeFacebookCode(app, code, facebookRedirectUri(req));
    if (!out.pages.length) throw new Error("Facebook didn't share any Page you manage. Connect again and choose the Page to post to.");
    const id = await holdFacebook(link.accountId, out.userId, out.pages, home);
    const confirm = crypto.randomBytes(16).toString("hex");
    const profile = await readProfile(link.accountId).catch(() => null);
    const site = profile?.siteDomain || (await readAccountAutopilot(link.accountId).catch(() => null))?.shopDomain || "your site";
    return facebookConfirmPage(req, { id, confirm, site, pages: out.pages }, clear, tempCookie(req, FACEBOOK_CONFIRM_COOKIE, `${id}.${confirm}`, 900));
  } catch (err) {
    return back({ auth_error: message(err) });
  }
}

/**
 * The "Turn on creator search" login coming back. It never touches the posting connection unless the same Facebook
 * person allowed a creator permission for the same connected Page; whatever happens, only the creator search status
 * and its plain note change.
 */
async function creatorGrantCallback(
  req: Request,
  params: URLSearchParams,
  link: ReturnType<typeof ticketFor>,
  back: (p: Record<string, string>) => Response,
): Promise<Response> {
  const code = params.get("code");
  const app = await facebookApp();
  if (!link || !app) return back({ auth_error: "The Facebook link expired. Please try again from the Creators card." });
  const fail = async (why: string) => {
    await recordCreatorGrant(link.accountId, null, why).catch((e) => console.error(`creator note not saved: ${message(e)}`));
    return back({ auth_error: `Creator search wasn't turned on. ${why} Posting is unchanged.` });
  };
  if (params.get("error") || !code) return fail("Facebook access was not allowed.");
  try {
    const here = await currentAccount(req).catch(() => null);
    if (here?.role === "member") return fail(OWNER_ONLY);
    if (link.session && here && here.id !== link.accountId) return fail("This browser is signed in to a different account.");
    if (link.session && !here) return fail("Please sign in again first.");
    if (!(await useLinkTicket(link))) return fail("That link was already used.");
    const out = await exchangeFacebookCode(app, code, facebookRedirectUri(req));
    const granted = await applyCreatorGrant(link.accountId, out.userId, out.granted, out.pages);
    await recordCreatorGrant(link.accountId, granted);
    return back({ connected: "creators" });
  } catch (err) {
    return fail(message(err));
  }
}

function facebookConfirmPage(
  req: Request,
  p: { id: string; confirm: string; site: string; pages: { id: string; name: string; igUsername: string | null }[] },
  ...cookies: string[]
): Response {
  const choices = p.pages
    .map(
      (pg, i) =>
        `<label class="pg"><input type="radio" name="page" value="${escapeHtml(pg.id)}"${i === 0 ? " checked" : ""}> <strong>${escapeHtml(pg.name)}</strong>${
          pg.igUsername ? `<br><span>Instagram: @${escapeHtml(pg.igUsername)}</span>` : "<br><span>No Instagram account linked</span>"
        }</label>`,
    )
    .join("");
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect Facebook</title>
<style>body{margin:0;background:#F7F3EC;color:#1F1D1A;font:16px/1.5 Inter,system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}
main{max-width:460px;background:#fff;border:1px solid #E6E0D6;border-radius:16px;padding:24px}h1{font-size:20px;margin:0 0 12px}.pg{display:block;border:1px solid #E6E0D6;border-radius:10px;padding:10px;margin:8px 0}.pg span{color:#6B675F;font-size:14px}
button{font:600 15px Inter,system-ui,sans-serif;border:0;border-radius:10px;padding:10px 16px;cursor:pointer}.yes{background:#0F5A32;color:#fff}.no{background:#EFEAE1;color:#1F1D1A;margin-left:8px}</style></head>
<body><main><h1>Which Page should DashPatrol post to?</h1>
<p>DashPatrol will post about new articles from <strong>${escapeHtml(p.site)}</strong> to the Page you pick (and its Instagram account), only when you click Post or turn on automatic posting.</p>
<p>If this isn't your site, click Cancel.</p>
<form method="post" action="${appOrigin(req)}/api/auth/facebook/confirm"><input type="hidden" name="id" value="${escapeHtml(p.id)}"><input type="hidden" name="confirm" value="${escapeHtml(p.confirm)}">
${choices}
<button class="yes" name="answer" value="yes">Connect</button><button class="no" name="answer" value="no">Cancel</button></form></main></body></html>`;
  const headers = new Headers({ "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Frame-Options": "DENY" });
  cookies.forEach((c) => headers.append("Set-Cookie", c));
  return new Response(html, { status: 200, headers });
}

/** The Connect or Cancel click on the confirm page, from the same browser that allowed it on Facebook. */
export async function facebookAuthConfirm(req: Request): Promise<Response> {
  const form = await req.formData().catch(() => null);
  const id = String(form?.get("id") ?? "");
  const confirm = String(form?.get("confirm") ?? "");
  const page = String(form?.get("page") ?? "");
  const clear = tempCookie(req, FACEBOOK_CONFIRM_COOKIE, "", 0);
  const fallback = `${appOrigin(req)}/analytics`;
  const go = (to: string, p: Record<string, string>) => redirect(`${to}${to.includes("?") ? "&" : "?"}${new URLSearchParams(p)}`, clear);
  const expired = { auth_error: "That Facebook link expired. Please connect Facebook again from Share this week." };
  try {
    if ((await currentAccount(req).catch(() => null))?.role === "member") return go(fallback, { auth_error: OWNER_ONLY });
    const pending = id ? await readFacebookPending(id) : null;
    if (!pending || !id || !confirm || readCookie(req, FACEBOOK_CONFIRM_COOKIE) !== `${id}.${confirm}`) return go(fallback, expired);
    if (form?.get("answer") !== "yes") {
      await dropFacebookPending(id);
      return go(pending.returnTo || fallback, { auth_error: "Facebook was not connected. Nothing changed." });
    }
    if (!pending.pages.some((p) => p.id === page)) return go(pending.returnTo || fallback, { auth_error: "Pick a Page first." });
    const to = await confirmFacebookPending(id, page);
    if (!to) return go(fallback, expired);
    return go(to, { connected: "facebook" });
  } catch (err) {
    return go(fallback, { auth_error: message(err) });
  }
}

/** Posts one article to the owner's Facebook Page or Instagram account. Only the owner's click (or their automatic posting choice) calls this. */
export const facebookPost = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = (await req.json().catch(() => ({}))) as { changeId?: string; channel?: string };
    const channel = b.channel === "instagram" ? "instagram" : b.channel === "facebook" ? "facebook" : null;
    if (!channel) return json({ error: "Pick Facebook or Instagram." }, 400);
    // Sabbath rest: nothing is posted from Friday sundown to Saturday sundown.
    if (isSabbath()) return json({ error: "DashPatrol rests for the Sabbath. Post it again after Saturday sundown." }, 409);
    const item = (await readShareKits(account.id)).find((i) => i.changeId === String(b.changeId ?? ""));
    if (!item) return json({ error: "That article isn't on the list anymore." }, 404);
    const out = await postToMeta(account.id, channel, item, "owner");
    if (!out.ok) return json({ error: out.error }, out.status);
    return json({ ok: true, post: out.post, postedThisWeek: await metaPostsThisWeek(account.id, channel) });
  });

/** Turns automatic posting to the Facebook Page or Instagram on or off for this site. */
export const facebookSettings = (req: Request) =>
  ownerOnly(req, async (account) => {
    const b = (await req.json().catch(() => ({}))) as { facebook?: unknown; instagram?: unknown };
    const link = await getFacebook(account.id);
    if (!link) return json({ error: "Connect Facebook first." }, 400);
    if (typeof b.facebook === "boolean") await setFacebookAuto(account.id, "facebook", b.facebook);
    if (typeof b.instagram === "boolean") {
      if (b.instagram && !link.igUserId) return json({ error: "No Instagram business account is linked to your Facebook Page." }, 400);
      await setFacebookAuto(account.id, "instagram", b.instagram);
    }
    const now = await getFacebook(account.id);
    return json({ ok: true, autoFacebook: now?.autoFacebook ?? false, autoInstagram: now?.autoInstagram ?? false });
  });

/** Stops posting to Facebook and Instagram: the saved access is deleted. */
export const facebookDisconnect = (req: Request) =>
  ownerOnly(req, async (account) => {
    await removeFacebook(account.id);
    return json({ ok: true });
  });

/** Meta calls this when someone removes DashPatrol from Facebook, or asks for their data to be deleted. */
export async function facebookRemoved(req: Request): Promise<Response> {
  const app = await facebookApp().catch(() => null);
  const form = await req.formData().catch(() => null);
  const user = app ? threadsSignedUser(String(form?.get("signed_request") ?? ""), app.secret) : null;
  if (!user) return json({ error: "Not a valid request." }, 400);
  try {
    await removeFacebookUser(user);
  } catch (err) {
    console.error(`facebook removal failed: ${message(err)}`);
    return json({ error: "Please try again." }, 500);
  }
  const code = crypto.createHash("sha256").update(`facebook-removed:${user}`).digest("hex").slice(0, 16);
  return json({ url: `${appOrigin(req)}/privacy`, confirmation_code: code });
}

// ---------- Claude connector (read only MCP link) ----------

export async function mcpStatus(req: Request): Promise<Response> {
  return withAccount(req, async (account) => json(await mcpKeyStatus(account.id)));
}

/** Makes a new private link (the old one stops working). The link is shown once; only its hash is kept. */
export async function mcpNewKey(req: Request): Promise<Response> {
  return withAccount(req, async (account) => {
    const key = await createMcpKey(account.id);
    return json({ ok: true, url: `${appOrigin(req)}/mcp/${key}` });
  });
}

export async function mcpRevoke(req: Request): Promise<Response> {
  return withAccount(req, async (account) => {
    await revokeMcpKey(account.id);
    return json({ ok: true });
  });
}
