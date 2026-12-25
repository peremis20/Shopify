import { test } from "node:test";
import assert from "node:assert/strict";
import { aiProvider } from "../src/lib/analytics/autopilot/settings";
import { checkedOrOwner, endRest, lostSecondAi, hasSecondAi, noteWriter, NO_SECOND_AI, ownerApproves, pickCompetitors, rest, reviewerOf, reviewProspects } from "../src/lib/analytics/autopilot/writer";
import { pickByTurn } from "../src/lib/analytics/autopilot/new-articles";

const both = () => aiProvider({ groqKey: "g", anthropicKey: "c" } as never)!;

test("cost plan: Groq writes first and Claude checks it", () => {
  const ai = both();
  assert.equal(ai.kind, "groq");
  assert.equal(reviewerOf(ai).kind, "claude");
  assert.equal(hasSecondAi(ai), true);
});

test("cost plan: while Groq rests, Claude writes and never checks its own work; the owner approves", async () => {
  await rest("groq", 3600_000);
  try {
    const ai = both();
    assert.equal(hasSecondAi(ai), false);
    assert.throws(() => reviewerOf(ai), { message: NO_SECOND_AI });
    const prospects = [{ domain: "a.com", title: "A", snippet: "", kind: "resource", topic: "t" }];
    assert.deepEqual(await ownerApproves(ai, () => reviewProspects(ai, "me.com", prospects)), { keep: [true] });
  } finally {
    await endRest(["groq"]);
  }
});

test("cost plan: a service that wrote in this run is never picked to check it", () => {
  const ai = both();
  const copy = { ...ai, site: undefined };
  // Claude had to write a piece: Groq, free again, checks it.
  noteWriter(copy, "claude");
  assert.equal(reviewerOf(ai).kind, "groq");
  // Both wrote: nobody independent is left.
  noteWriter(copy, "groq");
  assert.throws(() => reviewerOf(ai), { message: NO_SECOND_AI });
  // A fresh run starts clean.
  assert.equal(reviewerOf(both()).kind, "claude");
});

test("articles: topics take turns, never written first, then the one written longest ago", () => {
  const due = [
    { keyword: "magnesium for sleep", cluster: "Sleep" },
    { keyword: "lion's mane focus", cluster: "Brain health" },
    { keyword: "b12 energy", cluster: "Energy" },
  ];
  assert.equal(pickByTurn(due, { sleep: 3, "brain health": 2 })?.cluster, "Energy");
  assert.equal(pickByTurn(due, { sleep: 3, "brain health": 2, energy: 5 })?.cluster, "Brain health");
  // Within a topic, the order given (best search first) stands.
  assert.equal(pickByTurn([{ keyword: "a", cluster: "X" }, { keyword: "b", cluster: "X" }], {})?.keyword, "a");
  assert.equal(pickByTurn([], {}), undefined);
});

/** Answers as each service would; `groq` gives Groq's reply for each call in turn. */
async function withServices(groq: (() => Response)[], work: (calls: string[]) => Promise<void>, claude: (() => Response)[] = []) {
  const real = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (url: string | URL | Request) => {
    const u = String(url instanceof Request ? url.url : url);
    if (u.endsWith("/models")) return Response.json({ data: [{ id: "openai/gpt-oss-120b" }] });
    if (u.includes("groq")) {
      calls.push("groq");
      return (groq.shift() ?? (() => Response.json({ choices: [{ message: { content: '{"competitors":[0]}' } }] })))();
    }
    calls.push("claude");
    const next = claude.shift();
    if (next) return next();
    return Response.json({ id: "m", type: "message", role: "assistant", model: "x", content: [{ type: "text", text: '{"competitors":[0]}' }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } });
  }) as typeof fetch;
  try {
    await work(calls);
  } finally {
    globalThis.fetch = real;
    await endRest(["groq", "claude"]);
  }
}
const limited = (wait: string) => () => Response.json({ error: { message: `Rate limit reached. Please try again in ${wait}.` } }, { status: 429 });
const us = { name: "Me", domain: "me.com", about: "", searches: ["a"], strength: 1, grown: false };

test("cost plan: a limit that clears in seconds is waited out, so Groq still writes and Claude still checks", async () => {
  await withServices([limited("1.2s")], async (calls) => {
    const picked = await pickCompetitors(both(), us, [{ domain: "a.com", titles: ["A"], strength: 1 }]);
    assert.deepEqual([...picked], [0]);
    assert.deepEqual(calls, ["groq", "groq", "claude"]);
  });
});

test("cost plan: a second AI lost half way hands the work to the owner instead of stopping", async () => {
  await withServices([limited("5h0m0s")], async () => {
    const ai = both();
    const modes: boolean[] = [];
    const r = await checkedOrOwner(ai, async (owner) => {
      modes.push(owner);
      if (owner) return "waits for approval";
      return pickCompetitors(ai, us, [{ domain: "a.com", titles: ["A"], strength: 1 }]);
    });
    assert.deepEqual(modes, [false, true]);
    assert.deepEqual(r, { out: "waits for approval", owner: true });
  });
  await assert.rejects(checkedOrOwner(both(), async () => Promise.reject(new Error("other fault"))), /other fault/);
});

test("cost plan: a checker that hits its limit while checking hands the work to the owner too", async () => {
  const claudeLimit = Array.from({ length: 6 }, () => () => Response.json({ type: "error", error: { type: "rate_limit_error", message: "Daily limit reached. Please try again in 5h." } }, { status: 429, headers: { "x-should-retry": "false" } }));
  await withServices([], async () => {
    const ai = both();
    const r = await checkedOrOwner(ai, async (owner) => (owner ? "waits" : pickCompetitors(ai, us, [{ domain: "a.com", titles: ["A"], strength: 1 }])));
    assert.deepEqual(r, { out: "waits", owner: true });
  }, claudeLimit);
});

test("cost plan: inside an owner checked run, work counts as checked by an AI only when one really checked it", async () => {
  await withServices([], async () => {
    const ai = both();
    noteWriter(ai, "claude");
    // Groq is free again, so a second AI looks possible; Groq then writes this piece itself and nobody is left.
    const r = await ownerMode(() => checkedOrOwner(ai, async () => {
      noteWriter(ai, "groq");
      return reviewProspects(ai, "me.com", [{ domain: "a.com", title: "A", snippet: "", kind: "resource", topic: "t" }]);
    }));
    assert.equal(r.owner, true);
  });
  assert.equal(lostSecondAi(new Error("other")), false);
});
/** An owner checked run around the work: with Groq resting long, ownerApproves runs it that way. */
async function ownerMode<T>(work: () => Promise<T>): Promise<T> {
  await rest("groq", 3600_000);
  return ownerApproves(both(), async () => {
    await endRest(["groq"]);
    return work();
  });
}
