# DashPatrol: the SEO operating system

DashPatrol (the `/analytics` app, run as the Neon Function `insights`) is a framework that ranks **any** website on Google and turns that traffic into money for the site owner. It is not a report. The agents understand the site, its data and its competition, act on it, measure what worked, and repeat, for every site that connects.

## The goal for every site

About 20,000 visitors a month from Google, and revenue from them. Every feature should move a site toward that, or make the agents better at moving it.

## How the agents work together

- **Understand:** read the site (Shopify, WordPress, Webflow, Wix, or any site through the snippet), Search Console, Analytics, Keyword Planner, Google page one and competitors.
- **Plan:** the Strategist (`autopilot/strategist.ts`) plans each week from real numbers; a second AI from another provider challenges every move, and only moves backed by the data are acted on.
- **Act:** the autopilot improves pages, writes new articles (checked by a second AI so they read as human), adds internal links, and finds backlink prospects. Easy searches first, harder ones as site strength grows.
- **Measure:** daily rank checks; every change is measured and kept or undone.
- **Watch each other:** the Inspector (`autopilot/inspector.ts`) checks every part each hour, repairs what an agent can, and tells the owner in plain words what only a person can fix. Services report to the status board (`autopilot/status.ts`) so nothing fails quietly. The App checker (`autopilot/app-check.ts`) looks past every agent's job at each account as its owner sees it, puts stalled agents back to work, and collects browser errors; the code repair agent (`docs/code-repair.md`, a scheduled Claude Code session) fixes the app's own code, releases it after tests and review, and rolls back a bad release.
- **Learn:** the Learning loop (`autopilot/apps/feedback.ts`) feeds results back: rescue drops, follow sales, build on won links.

## Rules for building it

- No narrow agents. Anything that is good for the site or the app, an agent should fix, improve or make work, and anything broken it should repair, as creatively as it likes, as long as the app keeps working.
- Never assume and never invent. Every piece of work is double checked by another agent before it counts: content by a second AI, plans by the Strategist's critic, the system by the Inspector, and code changes by an independent review before release.

- Each site is worked on with its own data only. Per site data is keyed by account; shared caches hold only public facts (Google page one, Keyword Planner volumes, Open PageRank) and never a site's own results. Other customers' sites are never studied as competitors, used as writing material, or suggested as backlinks (`autopilot/clients.ts`).
- Generic for any site and any niche. Nothing hard coded to one store; site specifics come from its data and profile.
- Act, don't just show. If the app can do it, it does it; the owner only does what truly needs a person (keys, sending outreach email).
- Agents check and challenge each other. A failure must be visible to the Inspector, never swallowed.
- Never invent searches, numbers or facts. Guardrails stay on (junk keywords, unsourced claims, AI tells).
- No paid links or link schemes; outreach is sent by the owner.
- Simple view first for owners, Advanced for data people. Plain, short wording, no hyphens or dashes in user facing text.
- Sabbath: nothing runs from Friday sundown to Saturday sundown, except church projects.

## Copy rules (from the owner)

Visitors decide in about 2 seconds. Every homepage or landing headline, hero, product or collection opening and short sales copy, for any site, whether an agent or a Claude session writes it (article titles, informational sections and FAQs follow the search instead):

- The headline says plainly what the business offers and the problem it solves, in 10 words or fewer. A subheadline is 25 words or fewer. Short and to the point.
- Use one of these frameworks:
  - *Problem, solution, result (StoryBrand one liner):* name the problem, say what you provide, show the outcome. Homepage header.
  - *Value proposition:* [desirable outcome] for [specific audience] without [painful trade off]. Headline and subheadline.
  - *Four part:* audience + category + outcome + differentiator, in one sentence.
  - *Plain version:* We help [who] get [result] without [worry]. Quick drafts.
- No medical claims, and no benefit stated as a promise. Wellness benefits only with "supports" or "may help", from the site's own words.
- Only claims every product in scope backs: a site wide line can't say what only some products' pages say (for example "nothing hidden" when some formulas are proprietary blends). Check the product pages and policies first.
- Every number, rating and review count comes from the site's own data (for a Shopify store, the reviews metafields), the same number everywhere on the site, and star icons that match it. Never round up or invent one.
- The rules live in `COPY_RULES` (`autopilot/writer.ts`). The writer follows them, the second AI checks against them, and the store audit holds the homepage to them. A Claude session writing copy has an independent agent check it against these rules before it ships.

## Conversion rules (from the owner)

The conversion agents work the way conversion experts do (`CONVERSION_RULES` in `autopilot/writer.ts`, used by the conversion lead and the store audit):

- Research first: customers' own words from real reviews and messages, never an invented quote.
- A product page sells as one piece: outcome headline, up to 3 benefit lines, real proof beside the buy button, top worries answered, one clear button.
- Emails and ads are direct response: one problem, one carefully stated benefit, one action, every claim sourced.
- One change per page at a time, measured against the baseline, kept or undone. A rise is evidence, not proof.
- Video sales letters and advertorials wait until ads come after the weekly loop works.

## Outreach rules (from the owner)

Every first email and follow up the agents draft (backlinks, creators, journalists, wholesale and local businesses) follows `OUTREACH_RULES` in `autopilot/writer.ts`, from the outbound and cold email experts: a real reason from their own public information, about them not us, under 120 words, one easy yes or no question (never a meeting ask in a first message), a follow up that adds something or checks in once, and a no or silence after it ends it. The owner sends every message. Cold calling, hiring a sales team and executive sales don't apply to the app.

## Product direction (from the owner)

One repeatable loop, not every marketing channel at once:

Analyze the website → find traffic opportunities → create content and improvements → get approval and publish → measure visitors, leads and sales → improve the next campaign.

- **Same system, different strategy per business.** "Any website" means a reusable system, not the same strategy for everyone. Each customer gives their audience, offer, location, goals and account permissions (the site profile); plans come from that plus their own data.
- **Five capabilities:**
  - *Website analysis:* read the pages; find the business, products, audience and missing information.
  - *Opportunity discovery:* existing search queries, underperforming pages, useful topics.
  - *Content creation:* page improvements, articles, social posts and short video scripts.
  - *Distribution:* send approved content to connected publishing channels, linking back to the relevant pages.
  - *Measurement:* which channels and pages bring visitors, leads and purchases.
- **Data sources are complementary, not interchangeable.** Search Console gives queries, impressions, clicks, CTR, position and URL inspection; Analytics (Data API) gives what visitors do after arriving and conversions. Both need the customer's authorized access; a URL alone never unlocks private data.
- **Small stack.** One AI for writing plus a second from another provider for checking, scheduled jobs (the hourly tick), Search Console API, Analytics Data API, one publishing integration done well before the next, and the database for sites, tasks, content, approvals and results. MCP is optional plumbing, not the strategy.
- **First product: the weekly traffic assistant.** Each week, for a connected site: pick three promising existing pages (example rule: impressions but few clicks, then match the query, title and content to what the searcher needs), draft their improvements and one supporting article, repurpose the article into social posts and a short video script, ask the owner to approve, then track the clicks, visits and conversions that follow. Ads, influencer outreach and full video production come after this works and is measured.
- **Limits around the automation:**
  - Approval before publishing, sending outreach or spending money. Publishing on its own is allowed only where the owner turned it on in Autopilot settings, and every change stays undoable.
  - Spending caps and a pause button.
  - Source checks for factual claims, strictest on health content.
  - No fabricated reviews, fake traffic or mass unsolicited messages.
  - Report qualified leads and sales, not just visitor counts.
  - Compare results against a recorded baseline (and control groups). A rise after a change is evidence, not proof the AI caused it; say so in reports.

## Improve before adding (from the owner)

The app's job is to take what a site already has that works and push it higher. A page that isn't working or ranking gets fixed; when an edit doesn't lift it, the next one tries something different. No piles of new articles: a site must never look like spam. New articles are off by default (`articlesPerWeek` 0) and only written when the owner turns them on.

## Being recommended by AI (from the owner)

This is the biggest goal: when buyers ask ChatGPT, Claude and other assistants what to buy, they should name the site's products. Every week `autopilot/ai-visibility.ts` asks the assistants the site's own buyer searches without saying who is asking, records whether the business is named, and acts on it: pages for the misses are worked on first, pages the assistants rely on go to outreach. Honest means only: facts already on the page, real reviews and real mentions. Never hidden text or instructions to AI, planted reviews or fake lists. No one can promise an AI recommendation, and one answer is a reading, not proof.

## Releasing

`npm run build:neon` (it runs `npm test` first; a failing test stops the release), commit and push, then point the `release` row in `insights_settings` at the new commit (url, sha256 of `neon/insights/release/server.mjs`, assets). The function picks it up within a minute.
