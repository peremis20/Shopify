/**
 * Guardrail for keyword ideas. Keyword Planner returns plenty of searches no
 * website should aim at: stuttered phrases ("health health
 * insurance", "symptoms of of stroke"), local searches a website can't win
 * ("doctor near me"), and off topic ones that only share a word with a page
 * ("life church" next to an article about a life change). Everything the
 * autopilot picks, tracks or suggests goes through this first. The owner's
 * own choices (Rank for this, saved keywords) are never filtered.
 */

/**
 * Local and "find a place" searches: won by map listings and directories, not articles. Only wording that asks for a
 * place, so "how many hours of sleep" or "email address format" stay.
 */
const LOCAL =
  /\b(near me|nearby|near by|close to me|around me|open now|open today|opening hours|store hours|business hours|office hours|hours of operation|phone number|directions to|store locations?|store locator|in my area)\b/;

/** Navigational and account searches: people looking for a login, an app or a company's own site. */
const NAVIGATIONAL = /\b(login|log in|sign in|sign up|app download|customer service|contact number|\.com|\.org|\.net|www)\b/;

/**
 * A site's own pages and wording, not searches people make: "contact us", "privacy policy website", "how we make every
 * article", "we're here to help". They come from the site's headings and only rank for the site's own name.
 */
const SITE_PAGE =
  /^(contact us|about us|contact page|about page|our story|our team|meet the team|our mission)( page)?$|\b(privacy policy|terms of (service|use)|terms and conditions|cookie policy|sitemap)\b|^(we re|we are|we ve|weve)\b|\bhow we (make|work|write|test|choose|pick|review|source)\b/;

/** Topics a health and wellness site has nothing to offer on. */
const OFF_TOPIC =
  /\b(casino|lottery|betting|porn|xxx|onlyfans|lyrics|movie|movies|netflix|episode|cast|game|games|minecraft|roblox|fortnite|weather|jobs?|careers?|hiring|salary|salaries|resume|for sale|craigslist|zillow|apartments?|rent|car insurance|auto insurance|home insurance|life insurance|mortgage|loan|loans|stock|stocks|crypto|bitcoin|tattoo|horoscope|zodiac)\b/;

/** Religious searches: off topic, except on a faith and health publication. */
const FAITH = /\b(church|churches|bible|pastor|sermon|mosque|temple|sabbath|prayer|faith|christian|god)\b/;

/** The same word twice in a row, or a word repeated anywhere in a short search ("health insurance health insurance"). */
function stutters(words: string[]): boolean {
  if (words.some((w, i) => i > 0 && w === words[i - 1])) return true;
  const content = words.filter((w) => w.length > 3);
  return new Set(content).size < content.length;
}

/** Why a keyword idea should be dropped, or null when it's fine. */
export function junkReason(keyword: string, opts: { faith?: boolean } = {}): string | null {
  const k = keyword.trim().toLowerCase().replace(/\s+/g, " ");
  const words = k.split(" ");
  if (!k || k.length < 4) return "too short";
  if (words.length > 8) return "too long";
  if (stutters(words)) return "repeated words";
  // Letters of any language count ("café", "jalapeño"); symbols and emoji don't.
  if (/[^\p{L}\p{M}\p{N}\s'&+-]/u.test(k)) return "odd characters";
  if (LOCAL.test(k)) return "local search";
  if (NAVIGATIONAL.test(k)) return "looking for a site or login";
  if (SITE_PAGE.test(k.replace(/'/g, " ").replace(/\s+/g, " "))) return "a site's own page, not a search";
  if (OFF_TOPIC.test(k)) return "off topic";
  if (!opts.faith && FAITH.test(k)) return "off topic (faith)";
  // A place of worship or a congregation is a local search even for a faith publication.
  if (opts.faith && /\b(church|churches|mosque|temple)\b/.test(k) && !/\b(health|healing|wellness|fast|fasting|diet|food)\b/.test(k)) return "looking for a place";
  return null;
}

export const isJunkKeyword = (keyword: string, opts: { faith?: boolean } = {}) => junkReason(keyword, opts) !== null;

const STOP = new Set(["the", "and", "for", "with", "you", "your", "are", "how", "what", "why", "who", "when", "does", "can", "from", "that", "this", "best", "top"]);
/** The main words of a search or title, lowercased, with simple plurals made singular. */
export const mainWords = (s: string) =>
  s
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) =>
      // Drop a plural "s", then a final "e", on both sides alike: headaches/headache, boxes/box, toys/toy all match.
      (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w) ? w.slice(0, -1) : w).replace(/(?<=...)e$/, "")
    );

/**
 * Share (0 to 1) of a search's main words that appear in a title. Google matches the words people type, so an SEO
 * title for a search should carry its main words; 1 when the search has none worth counting.
 */
export function queryCoverage(title: string, query: string): number {
  const want = [...new Set(mainWords(query))];
  if (!want.length) return 1;
  const have = new Set(mainWords(title));
  return want.filter((w) => have.has(w)).length / want.length;
}
