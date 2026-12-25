/** AI visibility: which questions are asked, and how an assistant's answer is read. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockedAssistants, completeOnly, namesBusiness, newestGpt, parseOpenAi, pickQuestions, questionFor, readAnswer, topSources } from "../src/lib/analytics/autopilot/ai-visibility";
import { answersFor } from "../src/lib/analytics/autopilot/apps/ai-visibility";

const kw = (keyword: string, monthlySearches = 100) => ({ keyword, monthlySearches });

test("questions are choosing searches, and stay the same week to week", () => {
  const pool = [kw("how much magnesium per day", 9000), kw("magnesium for sleep", 800), kw("best magnesium supplement", 300), kw("magnesium supplement best", 200)];
  const first = pickQuestions(pool, []);
  assert.deepEqual(first, ["best magnesium supplement", "magnesium for sleep"]);
  assert.deepEqual(pickQuestions([kw("best zinc", 99999), ...pool], ["magnesium for sleep", "gone"], 2), ["magnesium for sleep", "best zinc"]);
  assert.doesNotMatch(questionFor("best magnesium"), /acme/i);
});

test("the business counts as named only by its own name or address", () => {
  assert.equal(namesBusiness("I like Acme and Other.", "Acme", "acme.com"), true);
  assert.equal(namesBusiness("Try Acmeline.", "Acme", "acme.com"), false);
  assert.equal(namesBusiness("the acme of quality", "Acme", "acme.com"), false);
  assert.equal(namesBusiness("I recommend Acme.", "ACME", "acme.com"), true);
  assert.equal(namesBusiness("I recommend Acme.", "acme", "acme.com"), true);
  assert.equal(namesBusiness("See acme.com for more", null, "www.acme.com"), true);
  assert.equal(namesBusiness("See notacme.com", null, "acme.com"), false);
});

test("a link to the site counts as cited, not named, and never as a source", () => {
  const a = readAnswer("k", "ChatGPT", { text: "Several work ([source](https://acme.com/a)).", cites: [{ url: "https://www.acme.com/a", title: "" }, { url: "https://list.com/best?utm_source=openai", title: "Best" }, { url: "https://list.com/best", title: "Best" }] }, "Acme", "acme.com");
  assert.deepEqual([a.named, a.cited, a.sources], [false, true, [{ url: "https://list.com/best", title: "Best" }]]);
  const b = readAnswer("k", "ChatGPT", { text: "Try Thorne. ([acme.com](https://www.acme.com/blog?utm_source=openai))", cites: [] }, "Acme", "acme.com");
  assert.equal(b.named, false);
  assert.equal(readAnswer("k", "ChatGPT", { text: "Try [Acme](https://acme.com).", cites: [] }, "Acme", "acme.com").named, true);
  assert.deepEqual(topSources([a, a]), [{ domain: "list.com", answers: 2 }]);
});

test("openai: text and citations are read, other items ignored", () => {
  const r = parseOpenAi({ output: [{ type: "web_search_call" }, { type: "message", content: [{ type: "output_text", text: "Hi", annotations: [{ type: "url_citation", url: "https://a.com/x", title: "A" }] }] }] });
  assert.deepEqual(r, { text: "Hi", cites: [{ url: "https://a.com/x", title: "A" }] });
  assert.deepEqual(parseOpenAi({}), { text: "", cites: [] });
  assert.equal(newestGpt(["gpt-4", "gpt-5.2", "gpt-5.2-mini", "gpt-5", "whisper-1"]), "gpt-5.2");
  assert.equal(newestGpt(["whisper-1"]), null);
});

test("robots.txt: only assistants shut out of the whole site are listed", () => {
  assert.deepEqual(blockedAssistants("User-agent: *\nDisallow: /cart"), []);
  assert.deepEqual(blockedAssistants("User-agent: OAI-SearchBot\nDisallow: /\n\nUser-agent: *\nDisallow: /cart"), ["ChatGPT"]);
});

test("a page's search is matched to the question on the same topic only", () => {
  const a = { keyword: "best magnesium supplement", assistant: "Claude" as const, named: false, cited: false, sources: [] };
  assert.equal(answersFor("magnesium supplement", [a]).length, 1);
  assert.equal(answersFor("best zinc supplement", [a]).length, 0);
});

test("one assistant failing never costs the other's answers", () => {
  const one = (assistant: "Claude" | "ChatGPT", keyword: string) => ({ keyword, assistant, named: false, cited: false, sources: [] });
  const r = completeOnly([one("Claude", "a"), one("Claude", "b"), one("Claude", "c"), one("ChatGPT", "a")], 4);
  assert.deepEqual([r.complete, r.answers.length], [["Claude"], 3]);
});
