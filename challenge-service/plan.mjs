// The ten questions' allowed answers, and the ten days they shape.
// Everyday habits only: no medical claims and no supplements in the daily plan.
export const ANSWERS = {
  goal: ["energy", "sleep", "stress", "focus", "body"],
  energy: ["great", "dips", "drained"],
  sleep: ["under6", "6to7", "over7"],
  stress: ["low", "some", "high"],
  move: ["rarely", "sometimes", "often"],
  water: ["little", "some", "plenty"],
  breakfast: ["skip", "sweet", "solid"],
  screens: ["always", "sometimes", "rarely"],
  block: ["time", "motivation", "tired", "unsure"],
  doctor: ["yes", "no", "unsure"],
};

export function cleanAnswers(a) {
  if (!a || typeof a !== "object") return null;
  const out = {};
  for (const [k, allowed] of Object.entries(ANSWERS)) {
    if (!allowed.includes(a[k])) return null;
    out[k] = a[k];
  }
  return out;
}

const REASON = {
  energy: "You said you want more energy.",
  sleep: "You said you want better sleep.",
  stress: "You said you want less stress.",
  focus: "You said you want more focus.",
  body: "You said you want to feel good in your body.",
};
const FAVORITE = { energy: 2, sleep: 3, stress: 5, focus: 7, body: 6 };

export function buildPlan(a) {
  const pick = (key, map) => map[a[key]];
  const days = [
    ["Drink more water", pick("water", {
      little: "Have one glass when you wake up and one with each meal. That is plenty for today.",
      some: "Add two glasses to what you normally drink. Fill a bottle now so it is within reach.",
      plenty: "You already do well here. Swap one sweet drink for water today.",
    })],
    ["Take a 10 minute walk", pick("move", {
      rarely: "Go slow and stay close to home. Two walks of five minutes count too.",
      sometimes: "Go right after a meal, outside if you can.",
      often: "Make this one easy on purpose. No tracking, just a walk.",
    })],
    ["Go to bed 30 minutes earlier", pick("sleep", {
      under6: "Set an alarm for bedtime, not just for the morning. Start with 15 minutes if 30 feels like a lot.",
      "6to7": "Pick your time now and start winding down half an hour before it.",
      over7: "You sleep enough hours, so aim for the same bedtime as yesterday instead.",
    })],
    ["A protein breakfast", pick("breakfast", {
      skip: "Keep it small. A boiled egg, yogurt or a handful of nuts is enough.",
      sweet: "Keep what you like and add eggs, yogurt or nut butter next to it.",
      solid: "Make your usual and eat it sitting down today.",
    })],
    ["One screen free hour", pick("screens", {
      always: "Try the last hour before bed. Charge your phone in another room.",
      sometimes: "Choose the hour you scroll the most and put the phone in a drawer.",
      rarely: "Use the hour for something you keep putting off, just for fun.",
    })],
    ["Stretch for 10 minutes", pick("move", {
      rarely: "Neck, shoulders, back and legs. Move gently and stop if anything hurts.",
      sometimes: "Do it while the kettle boils or a show plays.",
      often: "Give the time to the muscles you use the most.",
    })],
    ["One slow meal", pick("stress", {
      low: "No phone at the table. Notice the first five bites.",
      some: "No phone at the table. Put the fork down between bites.",
      high: "Take five slow breaths before you start, and leave the phone in another room.",
    })],
    ["Stack your favorite habits", pick("block", {
      time: "Pick the two that took the least time and do them back to back.",
      motivation: "Pick the two you enjoyed the most. Fun is what lasts.",
      tired: "Pick the two that felt easiest. Easy still counts.",
      unsure: "Pick any two you remember liking. There is no wrong answer.",
    })],
    ["Look back at Day 1", pick("energy", {
      great: "Write down one thing that feels different, even if it is small.",
      dips: "Think about your afternoons. Write down one thing that has changed.",
      drained: "Write down one moment this week when you felt a bit more like yourself.",
    })],
    ["Set your next goal", "Choose one habit to keep for the next month and tell someone about it."],
  ];
  return days.map(([title, how], i) => ({
    day: i + 1, title, how, why: i + 1 === FAVORITE[a.goal] ? `${REASON[a.goal]} This one is for you.` : "",
  }));
}
