import type { BillItem, Charge, ChargeMode, Split } from "./types.ts";

const r2 = (n: number) => Math.round(n * 100) / 100;

export interface PersonShare {
  name: string;
  items: { name: string; share: number; with: number }[];
  itemsTotal: number;
  charges: { label: string; share: number }[];
  chargesTotal: number;
  total: number;
}

/** Who owes what. Percentage charges (GST, service, VAT) follow what each person ordered unless set to "equal". */
export function computeSplit(split: Pick<Split, "people" | "items" | "charges"> & { payer?: string }): { shares: PersonShare[]; billTotal: number; itemsTotal: number } {
  const { people, items, charges } = split;
  const shares: Record<string, PersonShare> = Object.fromEntries(
    people.map((p) => [p, { name: p, items: [], itemsTotal: 0, charges: [], chargesTotal: 0, total: 0 }]),
  );

  for (const it of items) {
    const by = it.sharedBy.filter((p) => shares[p]);
    const who = by.length ? by : people; // unassigned -> everyone
    const each = it.price / who.length;
    for (const p of who) {
      shares[p].items.push({ name: it.name, share: each, with: who.length });
      shares[p].itemsTotal += each;
    }
  }
  const itemsTotal = items.reduce((a, i) => a + i.price, 0);

  // per-person base for each kind of charge (all items / food only / alcohol only)
  const baseFor = (scope: Charge["appliesTo"]) => {
    const per: Record<string, number> = Object.fromEntries(people.map((p) => [p, 0]));
    let total = 0;
    for (const it of items) {
      if (scope === "alcohol" && !isAlcohol(it.name)) continue;
      if (scope === "food" && isAlcohol(it.name)) continue;
      const by = it.sharedBy.filter((p) => shares[p]);
      const who = by.length ? by : people;
      for (const p of who) per[p] += it.price / who.length;
      total += it.price;
    }
    return total > 0 ? { per, total } : null;
  };

  for (const c of charges) {
    const base = c.appliesTo && c.appliesTo !== "all" ? baseFor(c.appliesTo) ?? baseFor("all") : baseFor("all");
    for (const p of people) {
      const s = shares[p];
      const part = c.mode === "equal" || !base ? c.amount / people.length : (c.amount * base.per[p]) / base.total;
      if (Math.abs(part) < 0.005) continue;
      s.charges.push({ label: c.label, share: part });
      s.chargesTotal += part;
    }
  }

  const list = people.map((p) => {
    const s = shares[p];
    return {
      ...s,
      items: s.items.map((i) => ({ ...i, share: r2(i.share) })),
      charges: s.charges.map((c) => ({ ...c, share: r2(c.share) })),
      itemsTotal: r2(s.itemsTotal),
      chargesTotal: r2(s.chargesTotal),
      total: r2(s.itemsTotal + s.chargesTotal),
    };
  });
  const billTotal = r2(itemsTotal + charges.reduce((a, c) => a + c.amount, 0));
  // paise lost to rounding go to whoever paid, so shares always add up to the bill
  const drift = r2(billTotal - list.reduce((a, s) => a + s.total, 0));
  if (drift !== 0 && list.length) {
    const p = list.find((s) => s.name === split.payer) ?? list[0];
    p.total = r2(p.total + drift);
  }
  return { shares: list, billTotal, itemsTotal: r2(itemsTotal) };
}

// ---------------------------------------------------------------------------
// "I had the pasta, Riya and Kabir shared the pizza, drinks between everyone, tax evenly"
// Rule-based, no API key. It pre-fills the assignment; the user can tap to fix anything.
// ---------------------------------------------------------------------------

const DRINK_WORDS = ["coffee", "tea", "chai", "coke", "pepsi", "sprite", "soda", "matcha", "latte", "beer", "pint", "kingfisher", "budweiser", "mojito", "lime", "juice", "shake", "smoothie", "water", "liit", "wine", "cocktail", "mocktail", "whisky", "whiskey", "vodka", "rum", "gin", "shot", "lassi", "cooler", "frappe", "boba", "espresso", "cappuccino", "americano"];
const ALL_WORDS = /\b(everyone|everybody|every1|all of us|all|we|us|the table|whole table|the group|equally between all)\b/;
const REST_WORDS = /\b(rest|everything else|remaining|the others|other stuff|leftover)\b/;
const EXCEPT = /\b(?:except|but not|minus|apart from|other than|without)\s+([a-z ,&]+)/;
const NOT_HAVE = /\b([a-z]+)\s+(?:didn'?t|did not|doesn'?t|does not|wasn'?t|was not)\s+(?:have|eat|drink|take|order|get|share|part)/;
const CHARGE_WORDS: Record<Charge["kind"] | "all", RegExp> = {
  gst: /\b(gst|cgst|sgst|igst|tax|taxes)\b/,
  service: /\b(service|sc|service charge|svc)\b/,
  vat: /\b(vat|alcohol tax|liquor tax)\b/,
  packing: /\b(packing|packaging|parcel)\b/,
  discount: /\b(discount|offer|coupon|promo)\b/,
  roundoff: /\b(round ?off|rounding)\b/,
  tip: /\b(tip|tips)\b/,
  other: /\b(other charges?)\b/,
  all: /\b(charges|extras|taxes and (service|charges)|tax and service|tax & service)\b/,
};

const ALCOHOL_WORDS = /\b(beer|beers|pint|pints|pitcher|kingfisher|budweiser|bira|heineken|corona|hoegaarden|tuborg|carlsberg|wine|sangria|whisky|whiskey|vodka|rum|gin|tequila|shot|shots|liit|long island|cocktail|cocktails|old monk|jameson|jack daniel|breezer|cider|ale|lager|ipa|stout|martini|margarita|negroni|daiquiri|bloody mary|sake|soju|feni)\b/i;
export const isAlcohol = (name: string) => ALCOHOL_WORDS.test(name);

/** Which items a charge sits on: VAT (alcohol), "GST (Food)", or everything. */
export function inferAppliesTo(kind: Charge["kind"], label: string): Charge["appliesTo"] {
  const l = label.toLowerCase();
  if (kind === "vat" || /liquor|alcohol|\bbar\b|beverage/.test(l)) return "alcohol";
  if (/\(food\)|on food|food\s*gst/.test(l)) return "food";
  return "all";
}

const singular = (w: string) => w.replace(/(ies)$/, "y").replace(/(es|s)$/, "");
const words = (s: string) => s.toLowerCase().match(/[a-z]+/g) ?? [];

export interface InstructionResult {
  items: BillItem[];
  charges: Charge[];
  payer: string | null;
  notes: string[];
}

function editDistance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/**
 * People type names however they like: "ananya" for Aanya, "kabs"/"kabir", "rhea" for Riya.
 * Rewrites close spellings to the real name, but only when exactly one person is that close
 * and the word isn't an item word ("riya" won't eat "rava").
 */
function normaliseNames(text: string, people: string[], items: BillItem[]) {
  const keys = people.filter((p) => p !== "You").map((p) => p.toLowerCase());
  const itemWords = new Set(items.flatMap((i) => words(i.name)));
  const COMMON = new Set("and the had has have had also with without for from split evenly equally rest everyone everything except drinks food paid tax taxes service charge shared share between both all".split(" "));
  return text.replace(/[a-z]{3,}/g, (w) => {
    if (keys.includes(w) || COMMON.has(w) || itemWords.has(w)) return w;
    const close = keys.filter((k) => {
      if (k.length >= 4 && w.length >= 3 && (k.startsWith(w) || w.startsWith(k)) && Math.abs(k.length - w.length) <= 2) return true;
      const max = Math.min(k.length, w.length) >= 6 ? 2 : Math.min(k.length, w.length) >= 4 ? 1 : 0;
      return editDistance(w, k) <= max;
    });
    return close.length === 1 ? close[0] : w;
  });
}

/**
 * Which items does a phrase mean? "rava onion dosa" should pick RAVA ONION DOSA, not every dosa.
 * Most words in common wins; if a bill item is fully named, only fully named items count;
 * a vague word ("the dosa") still means all of them.
 */
function itemsFor(phrase: string, items: BillItem[]) {
  const ws = new Set(words(phrase).map(singular));
  const scored = items.map((it) => {
    const iw = Array.from(new Set(words(it.name).map(singular).filter((w) => w.length >= 3)));
    const hit = iw.filter((w) => ws.has(w)).length;
    return { it, hit, full: iw.length > 0 && hit === iw.length, size: iw.length };
  });
  const best = Math.max(0, ...scored.map((s) => s.hit));
  if (!best) return [];
  let top = scored.filter((s) => s.hit === best);
  if (top.some((s) => s.full)) top = top.filter((s) => s.full);
  return top.map((s) => s.it);
}

export function applyInstructions(text: string, people: string[], items: BillItem[], charges: Charge[]): InstructionResult {
  const lowerPeople = people.map((p) => ({ name: p, key: p.toLowerCase() }));
  const others = people.filter((p) => p !== "You");
  const assigned = new Map<string, string[]>(); // itemId -> people
  const nextCharges = charges.map((c) => ({ ...c }));
  const notes: string[] = [];
  let payer: string | null = null;

  const t = ` ${normaliseNames(text.toLowerCase().replace(/[’']/g, "'"), people, items)} `;

  // payer: "kabir paid", "paid by riya", "i paid"
  const pm = t.match(/\b([a-z]+)\s+paid\b/) ?? t.match(/\bpaid\s+by\s+([a-z]+)/);
  if (pm) {
    const k = pm[1] === "i" || pm[1] === "me" ? "you" : pm[1];
    payer = lowerPeople.find((p) => p.key === k)?.name ?? null;
  }

  const clauses = t
    .split(/[.;\n]|,(?![^(]*\))|\bthen\b|\bbut\b(?!\s+not)/)
    .map((c) => c.trim())
    .filter(Boolean);
  // "the rest" clauses run last so specific ones win
  clauses.sort((a, b) => Number(REST_WORDS.test(a)) - Number(REST_WORDS.test(b)));

  for (const c of clauses) {
    const ws = new Set(words(c).map(singular));

    // who
    let who = new Set<string>();
    if (/\b(i|me|my|mine|i'll|i'd|myself)\b/.test(c)) who.add("You");
    for (const p of lowerPeople) if (p.key !== "you" && new RegExp(`\\b${p.key}\\b`).test(c)) who.add(p.name);
    if (ALL_WORDS.test(c) || /\b(evenly|equally|split (it )?equally)\b/.test(c) && who.size === 0) people.forEach((p) => who.add(p));
    const ex = c.match(EXCEPT);
    if (ex) {
      if (who.size <= 1) people.forEach((p) => who.add(p));
      for (const p of lowerPeople) if (new RegExp(`\\b${p.key}\\b`).test(ex[1])) who.delete(p.name);
    }
    const nh = c.match(NOT_HAVE);
    if (nh) {
      const p = lowerPeople.find((x) => x.key === nh[1] || (nh[1] === "i" && x.key === "you"));
      if (p) {
        who = new Set(people.filter((x) => x !== p.name));
      }
    }

    // charges: "tax evenly", "service charge equally", "split charges by what we ordered"
    const evenly = /\b(evenly|equally|equal|same)\b/.test(c);
    const byOrder = /\b(by what|proportion|according|based on|ratio)\b/.test(c);
    if (evenly || byOrder) {
      const mode: ChargeMode = evenly ? "equal" : "proportional";
      for (const ch of nextCharges) {
        if (CHARGE_WORDS.all.test(c) || CHARGE_WORDS[ch.kind].test(c)) ch.mode = mode;
      }
    }
    // "remove service charge" / "no service charge"
    if (/\b(remove|no|skip|waive|without)\b.*\bservice\b/.test(c)) {
      const before = nextCharges.length;
      for (let i = nextCharges.length - 1; i >= 0; i--) if (nextCharges[i].kind === "service") nextCharges.splice(i, 1);
      if (nextCharges.length < before) notes.push("Removed the service charge. It's optional in India anyway 💅");
    }

    if (!who.size) continue;

    // what
    // "the paneer tikka and cold coffee" -> each part names its own item(s)
    let matched = Array.from(new Set(c.split(/\band\b|&|\+|\bwith\b/).flatMap((ph) => itemsFor(ph, items))));
    void ws;
    if (!matched.length && /\b(drink|drinks|beverage|beverages|bev|bevs)\b/.test(c)) {
      matched = items.filter((it) => words(it.name).some((w) => DRINK_WORDS.includes(singular(w)) || DRINK_WORDS.includes(w)));
    }
    if (!matched.length && /\b(food|starters?|mains?|apps|appetizers?)\b/.test(c)) {
      matched = items.filter((it) => !words(it.name).some((w) => DRINK_WORDS.includes(singular(w)) || DRINK_WORDS.includes(w)));
    }
    if (REST_WORDS.test(c) || (!matched.length && /\b(everything|whole bill|the bill|it all|all of it|split it)\b/.test(c))) {
      matched = items.filter((it) => !assigned.has(it.id));
    }
    for (const it of matched) {
      // "Riya and Kabir shared the pizza" overrides; repeated mentions add people ("I also had some fries")
      const prev = assigned.get(it.id) ?? [];
      const add = /\b(also|too|as well)\b/.test(c);
      assigned.set(it.id, add ? Array.from(new Set([...prev, ...who])) : Array.from(who));
    }
  }

  const nextItems = items.map((it) => ({ ...it, sharedBy: assigned.get(it.id) ?? (it.sharedBy.length ? it.sharedBy : [...people]) }));
  const unassigned = items.filter((it) => !assigned.has(it.id));
  if (text.trim() && unassigned.length && unassigned.length < items.length) {
    notes.push(`Wasn't sure about ${unassigned.map((u) => u.name).join(", ")}, so I split ${unassigned.length > 1 ? "them" : "it"} between everyone. Tap to fix.`);
  }
  void others;
  return { items: nextItems, charges: nextCharges, payer, notes };
}

// ---------------------------------------------------------------------------
// UPI + reminders
// ---------------------------------------------------------------------------

export function upiLink(opts: { upiId: string; payeeName: string; amount: number; note: string }) {
  const q = new URLSearchParams({
    pa: opts.upiId,
    pn: opts.payeeName,
    am: opts.amount.toFixed(2),
    cu: "INR",
    tn: opts.note.slice(0, 50),
  });
  return `upi://pay?${q.toString()}`;
}

const NUDGES = [
  (n: string, a: string, t: string) => `${n}. bestie. the ${t} was a while ago 👀 you owe me ${a}`,
  (n: string, a: string, t: string) => `not to be dramatic but ${a} from ${t} is still pending, ${n} 🥲`,
  (n: string, a: string, t: string) => `${n} pls send ${a} for ${t} before i start charging interest (jk) (unless?) 💸`,
  (n: string, a: string, t: string) => `friendly reminder from my money bestie Penny: ${n} owes ${a} for ${t} 🪙`,
  (n: string, a: string, t: string) => `${a}. ${t}. you know what to do ${n} 🫶`,
];
export function nudgeText(name: string, amount: string, title: string) {
  return NUDGES[Math.floor(Math.random() * NUDGES.length)](name, amount, title);
}

export function shareText(split: Split, name: string, amount: string, upi?: string) {
  return `🧾 ${split.title}\n${name}, your share is ${amount}${upi ? `\nUPI: ${upi}` : ""}\n— split with Penny 🪙`;
}
