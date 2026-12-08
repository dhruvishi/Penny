/**
 * Ask Penny: rule-based answers over YOUR data (no API key needed).
 * Every answer is computed from your spends, splits and quests.
 * To plug in a real LLM later, replace `answer()` with an API call and pass it `context()`.
 */
import type { Mood, Quest, Spend, Split } from "./types";
import { monthStats, questImpact } from "./budget";
import { CATEGORIES } from "./categories";
import { monthKey, monthName, rupees } from "./format";
import { computeSplit } from "./split";

export interface Reply {
  text: string;
  mood: Mood;
  chips?: string[];
  /** start the Need-or-Vibes check */
  vibeCheck?: { item: string; amount: number | null };
}

export interface Ctx {
  spends: Spend[];
  splits: Split[];
  quests: Quest[];
  budget: number;
  name: string;
  now: Date;
}

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
const amountIn = (t: string) => {
  const m = t.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i);
  return m ? parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1) : null;
};

export const STARTERS = ["should I buy this?", "roast my spending", "where's my money going?", "can I afford ₹2,000 concert?", "who owes me?", "how do I save more?"];

export function answer(q: string, c: Ctx): Reply {
  const t = q.toLowerCase().trim();
  const st = monthStats(c.spends, c.budget, c.now);
  const month = monthName(st.key).toLowerCase();

  if (/^(hi|hey|hello|yo|hii+|sup|heyy+)\b/.test(t))
    return { text: pick([`heyyy ${c.name.toLowerCase() || "bestie"} 🪙 what are we spending (or not spending) today?`, `hi hi! ask me anything about your money. i have receipts. literally.`]), mood: "happy", chips: STARTERS.slice(0, 3) };

  // Need or Vibes check
  if (/(should i (buy|get|order)|worth it|need (it|this)|is it a need|vibe check|impulse|tempted)/.test(t)) {
    const item = t.replace(/.*?(buy|get|order)\s*(a|an|the|this|these|that)?\s*/, "").replace(/[?₹\d,]+.*$/, "").trim();
    return { text: "ooh okay. vibe check time. 3 quick questions, be honest 👀", mood: "thinking", vibeCheck: { item: item && item !== "this" && item.length < 40 ? item : "it", amount: amountIn(t) } };
  }

  // Can I afford
  if (/(can i afford|afford|can i spend|is it ok(ay)? to spend)/.test(t)) {
    const a = amountIn(t);
    if (!a) return { text: "how much are we talking? say like “can i afford ₹2,000”", mood: "thinking" };
    const safeWeek = st.perDay * Math.min(7, st.daysLeft);
    const imp = questImpact(a, c.quests);
    if (a > st.left)
      return { text: `ok so… you have ${rupees(Math.max(0, st.left))} left for ${month} and this is ${rupees(a)}. that's a no from me, bestie 🙅 wait till the 1st?`, mood: "shook" };
    if (a > safeWeek)
      return { text: `technically yes (${rupees(st.left)} left) but it's more than your whole next week's budget (${rupees(safeWeek)}). you'd be eating maggi till ${st.daysLeft < 8 ? "month end" : "next week"} 🍜${imp ? ` also it's ${imp.pct.toFixed(1)}% of ${imp.quest.emoji} ${imp.quest.name}` : ""}`, mood: "nervous", chips: ["should I buy this?"] };
    return { text: `yes! ${rupees(a)} fits. you'd still have ${rupees(st.left - a)} for ${month}, about ${rupees((st.left - a) / st.daysLeft)}/day. go have fun 💚`, mood: "happy" };
  }

  // Breakdown
  if (/(where.*money|breakdown|spending on|what did i spend|summary|spent (this|so far))/.test(t)) {
    const by = new Map<string, number>();
    for (const s of st.list) by.set(s.category, (by.get(s.category) ?? 0) + s.amount);
    const top = [...by.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
    if (!top.length) return { text: `nothing logged in ${month} yet. clean slate era ✨`, mood: "happy" };
    const lines = top.map(([k, v]) => `${CATEGORIES[k as keyof typeof CATEGORIES].emoji} ${CATEGORIES[k as keyof typeof CATEGORIES].label.toLowerCase()}: ${rupees(v)} (${Math.round((v / st.spent) * 100)}%)`).join("\n");
    return { text: `${month} so far: ${rupees(st.spent)} of ${rupees(c.budget)}\n\n${lines}\n\n${st.pace > 1.1 ? `you're spending ${Math.round((st.pace - 1) * 100)}% faster than planned. ease up a lil?` : "pace looks fine. carry on 🫡"}`, mood: st.pace > 1.1 ? "nervous" : "chill", chips: ["roast my spending", "how do I save more?"] };
  }

  // Roast
  if (/(roast|be honest|judge me|drag me)/.test(t)) {
    const last = monthKey(new Date(c.now.getFullYear(), c.now.getMonth() - 1, 1));
    const pool = c.spends.filter((s) => s.date.startsWith(st.key) || s.date.startsWith(last));
    const count = new Map<string, number>();
    for (const s of pool) count.set(s.merchant, (count.get(s.merchant) ?? 0) + 1);
    const [fav, n] = [...count.entries()].filter(([m]) => !/recharge|spotify|netflix/i.test(m)).sort((a, b) => b[1] - a[1])[0] ?? ["nothing", 0];
    const late = pool.filter((s) => {
      const h = new Date(s.date).getHours();
      return h >= 22 || h < 4;
    }).length;
    const vibes = pool.filter((s) => s.tag === "vibes").reduce((a, s) => a + s.amount, 0);
    const roasts = [
      `${n} trips to ${fav} in two months. at this point you're not a customer, you're an investor 💀`,
      `${late} purchases after 10pm. your bank balance needs a curfew more than you do 🌙`,
      `${rupees(vibes)} on pure vibes lately. the vibes were immaculate. the bank statement, less so ✨`,
    ];
    return { text: pick(roasts), mood: "party", chips: ["roast me again", "ok how do I fix it?"] };
  }

  // Who owes
  if (/(owe|owes|pending|pay me back|split)/.test(t)) {
    const m = new Map<string, number>();
    for (const sp of c.splits) {
      if (sp.payer !== "You") continue;
      for (const sh of computeSplit(sp).shares) if (sh.name !== "You" && !sp.settled.includes(sh.name)) m.set(sh.name, (m.get(sh.name) ?? 0) + sh.total);
    }
    if (!m.size) return { text: "nobody owes you anything rn. debt free friendships 🫶", mood: "happy" };
    const lines = [...m.entries()].map(([k, v]) => `• ${k}: ${rupees(v)}`).join("\n");
    return { text: `the debtors list 📜\n${lines}\n\nhead to split to send them a cheeky nudge 💬`, mood: "chill" };
  }

  // Save tips
  if (/(save|saving|fix it|tips?|cut back|spend less|help)/.test(t)) {
    const del = st.list.filter((s) => /swiggy|zomato|dominos/i.test(s.merchant));
    const delTotal = del.reduce((a, s) => a + s.amount, 0);
    const rides = st.list.filter((s) => /uber|ola/i.test(s.merchant)).reduce((a, s) => a + s.amount, 0);
    const q = c.quests.find((x) => x.saved < x.target);
    const tips = [
      delTotal > 0 && `🛵 ${del.length} delivery orders this month (${rupees(delTotal)}). cook or eat at the canteen twice a week and that's ~${rupees(delTotal / 3)} saved`,
      rides > 0 && `🚕 ${rupees(rides)} on cabs. rapido/metro for the short ones could cut that in half`,
      q && `🏁 auto-stash ${rupees(Math.max(100, Math.round(c.budget * 0.05 / 100) * 100))} into ${q.emoji} ${q.name} the day your money comes in. pay yourself first`,
      `🧊 the 48h rule: if it's ✨vibes✨, wait 2 days. if you still want it, get it guilt-free`,
    ].filter(Boolean) as string[];
    return { text: tips.slice(0, 3).join("\n\n"), mood: "thinking", chips: ["should I buy this?", "where's my money going?"] };
  }

  // Spend on X
  const merch = c.spends.find((s) => t.includes(s.merchant.toLowerCase()));
  const catKey = (Object.keys(CATEGORIES) as (keyof typeof CATEGORIES)[]).find((k) => t.includes(k) || t.includes(CATEGORIES[k].label.toLowerCase().split(" ")[0]));
  if (merch || catKey || /how much/.test(t)) {
    const match = (s: Spend) => (merch ? s.merchant === merch.merchant : catKey ? s.category === catKey : true);
    const now = st.list.filter(match);
    const lastKey = monthKey(new Date(c.now.getFullYear(), c.now.getMonth() - 1, 1));
    const prev = c.spends.filter((s) => s.date.startsWith(lastKey) && match(s));
    const label = merch?.merchant ?? (catKey ? CATEGORIES[catKey].label.toLowerCase() : "everything");
    const a = now.reduce((x, s) => x + s.amount, 0);
    const b = prev.reduce((x, s) => x + s.amount, 0);
    return { text: `${label}: ${rupees(a)} in ${month} (${now.length}x). last month was ${rupees(b)} (${prev.length}x). ${a > b ? "📈 trending up…" : "📉 trending down, love that"}`, mood: a > b ? "nervous" : "happy" };
  }

  if (/budget|left|how am i doing|status/.test(t))
    return { text: `${rupees(st.left)} left for ${month}, ${st.daysLeft} days to go. that's ${rupees(st.perDay)}/day. ${st.pace > 1.1 ? "slightly ahead of pace, so chill on the vibes spends" : "you're on track 💚"}`, mood: st.pace > 1.1 ? "nervous" : "happy" };

  return { text: "hmm i'm a coin not a genius 🪙 but i can do these:", mood: "thinking", chips: STARTERS };
}

/** The 3-question Need-or-Vibes check */
export const VIBE_QS = ["will you still use it a month from now?", "did you want it before today? (not just after seeing an ad/reel)", "would you still buy it at double the price?"];

export function vibeVerdict(yes: number, amount: number | null, c: Ctx): Reply {
  const st = monthStats(c.spends, c.budget, c.now);
  const fits = amount === null || amount <= st.perDay * 4;
  const imp = amount ? questImpact(amount, c.quests) : null;
  const questLine = imp ? `\n\n(${rupees(amount!)} = ${imp.pct.toFixed(1)}% of ${imp.quest.emoji} ${imp.quest.name})` : "";
  if (yes >= 2 && fits) return { text: `verdict: NEED ✅ ok this one's legit. buy it, guilt-free 💚${questLine}`, mood: "happy" };
  if (yes >= 2) return { text: `verdict: NEED-ish, BUT it's a big one for your budget rn. maybe wait till the 1st?${questLine}`, mood: "nervous" };
  if (yes === 1) return { text: `verdict: VIBES ✨ not a no. a “sleep on it”. if you still want it in 48 hours, go for it${questLine}`, mood: "thinking" };
  return { text: `verdict: PURE VIBES 🫠 this is the algorithm talking, not you. close the tab bestie${questLine}`, mood: "shook" };
}
