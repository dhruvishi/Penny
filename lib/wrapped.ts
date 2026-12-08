import type { CategoryId, Mood, Quest, Spend, Split, Tag } from "./types";
import { computeSplit } from "./split";

export interface Persona {
  title: string;
  emoji: string;
  color: string;
  blurb: string;
  mood: Mood;
}

export interface WrappedData {
  key: string;
  total: number;
  budget: number;
  count: number;
  prevTotal: number | null;
  byCategory: { id: CategoryId; total: number; count: number }[];
  topMerchant: { name: string; count: number; total: number } | null;
  tags: Record<Tag, number>;
  biggest: Spend | null;
  nightShare: number;
  lateNight: { count: number; total: number };
  weekendShare: number;
  delivery: { count: number; total: number };
  busiestDay: { date: string; total: number } | null;
  covered: number;
  splitsCount: number;
  quests: Quest[];
  persona: Persona;
}

const DELIVERY = ["Swiggy", "Zomato", "Dominos", "Blinkit", "Zepto", "Instamart"];

export function computeWrapped(spends: Spend[], splits: Split[], quests: Quest[], budget: number, key: string): WrappedData {
  const list = spends.filter((s) => s.date.startsWith(key));
  const total = list.reduce((a, s) => a + s.amount, 0);
  const [y, m] = key.split("-").map(Number);
  const prevKey = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, "0")}`;
  const prev = spends.filter((s) => s.date.startsWith(prevKey));

  const cat = new Map<CategoryId, { total: number; count: number }>();
  const mer = new Map<string, { count: number; total: number }>();
  const day = new Map<string, number>();
  const tags: Record<Tag, number> = { need: 0, want: 0, vibes: 0 };
  let night = 0, weekend = 0;
  const lateNight = { count: 0, total: 0 };
  const delivery = { count: 0, total: 0 };

  for (const s of list) {
    const c = cat.get(s.category) ?? { total: 0, count: 0 };
    c.total += s.amount;
    c.count++;
    cat.set(s.category, c);
    const mm = mer.get(s.merchant) ?? { count: 0, total: 0 };
    mm.count++;
    mm.total += s.amount;
    mer.set(s.merchant, mm);
    tags[s.tag] += s.amount;
    const d = new Date(s.date);
    const h = d.getHours();
    if (h >= 21 || h < 4) {
      night += s.amount;
      if (s.category === "food" || s.category === "shopping" || s.category === "groceries") {
        lateNight.count++;
        lateNight.total += s.amount;
      }
    }
    if (d.getDay() === 0 || d.getDay() === 6) weekend += s.amount;
    if (DELIVERY.includes(s.merchant)) {
      delivery.count++;
      delivery.total += s.amount;
    }
    const k = s.date.slice(0, 10);
    day.set(k, (day.get(k) ?? 0) + s.amount);
  }

  const byCategory = [...cat.entries()].map(([id, v]) => ({ id, ...v })).sort((a, b) => b.total - a.total);
  const merchants = [...mer.entries()].filter(([n]) => !/recharge|spotify|netflix/i.test(n)).sort((a, b) => b[1].count - a[1].count || b[1].total - a[1].total);
  const topMerchant = merchants[0] ? { name: merchants[0][0], ...merchants[0][1] } : null;
  const biggest = list.reduce<Spend | null>((a, s) => (!a || s.amount > a.amount ? s : a), null);
  const busiest = [...day.entries()].sort((a, b) => b[1] - a[1])[0];

  let covered = 0, splitsCount = 0;
  for (const sp of splits) {
    if (!sp.date.startsWith(key)) continue;
    splitsCount++;
    if (sp.payer === "You") covered += computeSplit(sp).shares.filter((x) => x.name !== "You").reduce((a, x) => a + x.total, 0);
  }

  const data: Omit<WrappedData, "persona"> = {
    key,
    total,
    budget,
    count: list.length,
    prevTotal: prev.length ? prev.reduce((a, s) => a + s.amount, 0) : null,
    byCategory,
    topMerchant,
    tags,
    biggest,
    nightShare: total ? night / total : 0,
    lateNight,
    weekendShare: total ? weekend / total : 0,
    delivery,
    busiestDay: busiest ? { date: busiest[0], total: busiest[1] } : null,
    covered,
    splitsCount,
    quests,
  };
  return { ...data, persona: pickPersona(data) };
}

function pickPersona(d: Omit<WrappedData, "persona">): Persona {
  const top = d.byCategory[0]?.id;
  const vibes = d.total ? d.tags.vibes / d.total : 0;
  const need = d.total ? d.tags.need / d.total : 0;
  const under = d.total <= d.budget;

  if (d.lateNight.count >= 6)
    return { title: "Midnight Cart Goblin", emoji: "🌙", color: "#C9A7FF", mood: "party", blurb: `${d.lateNight.count} orders after 9pm. sleep is a suggestion, apparently.` };
  if (top === "food" && d.delivery.count >= 8)
    return { title: "Swiggy Sleeper Agent", emoji: "🛵", color: "#FF9F5A", mood: "happy", blurb: "the delivery guys know your gate code. and your name. and your dog's name." };
  if (vibes > 0.4)
    return { title: "Main Character Spender", emoji: "💅", color: "#FF90E8", mood: "party", blurb: "if it sparked joy, it got bought. iconic. financially questionable." };
  if (top === "shopping")
    return { title: "Add-To-Cart Athlete", emoji: "🛍️", color: "#FF90E8", mood: "party", blurb: "cardio? no. checkout speedruns? absolutely." };
  if (top === "going-out")
    return { title: "The Plan Maker", emoji: "🪩", color: "#C9A7FF", mood: "party", blurb: "every group chat's favourite person. every wallet's least favourite." };
  if (top === "rides")
    return { title: "Uber Royalty", emoji: "🚕", color: "#8FD3FF", mood: "chill", blurb: "walking is for people with less aura." };
  if (top === "food")
    return { title: "Certified Snack Critic", emoji: "🍜", color: "#FF9F5A", mood: "happy", blurb: "you don't eat to live. you live to try the new place." };
  if (need > 0.6 && under)
    return { title: "Lowkey Saver Era", emoji: "🌱", color: "#B8F25B", mood: "happy", blurb: "quietly winning. your future self is sending heart reacts." };
  return { title: "Balanced Icon", emoji: "⚖️", color: "#B8F25B", mood: "chill", blurb: "a little treat, a little responsibility. the dream." };
}

/** "₹2,800 = 11 boba" style conversions */
export function conversions(amount: number) {
  return [
    { per: 250, label: "boba teas", emoji: "🧋" },
    { per: 2500, label: "concert tickets", emoji: "🎟️" },
    { per: 199, label: "months of Netflix", emoji: "📺" },
    { per: 60, label: "metro rides", emoji: "🚇" },
    { per: 1299, label: "new fits", emoji: "👕" },
  ]
    .map((c) => ({ ...c, n: Math.floor(amount / c.per) }))
    .filter((c) => c.n >= 1);
}
