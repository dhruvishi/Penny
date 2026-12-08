import type { CategoryId, Tag } from "./types";

type Rule = { words: string[]; category: CategoryId; tag: Tag; merchant?: string };

// Order matters: first match wins. Brand rules carry a canonical merchant name.
const RULES: Rule[] = [
  { words: ["swiggy"], category: "food", tag: "want", merchant: "Swiggy" },
  { words: ["zomato"], category: "food", tag: "want", merchant: "Zomato" },
  { words: ["dominos", "domino's"], category: "food", tag: "want", merchant: "Dominos" },
  { words: ["starbucks"], category: "food", tag: "vibes", merchant: "Starbucks" },
  { words: ["boba", "bubble tea"], category: "food", tag: "vibes" },
  { words: ["coffee", "latte", "matcha", "cafe", "frappe", "cold brew", "dessert", "ice cream", "icecream", "waffle", "brownie"], category: "food", tag: "vibes" },
  { words: ["canteen", "mess", "tiffin", "thali"], category: "food", tag: "need" },
  { words: ["chai", "maggi", "maggie", "momos", "pizza", "biryani", "burger", "shawarma", "rolls", "lunch", "dinner", "breakfast", "snacks", "mcd", "kfc", "food", "pasta", "noodles", "dosa", "kebab", "sandwich"], category: "food", tag: "want" },
  { words: ["blinkit"], category: "groceries", tag: "need", merchant: "Blinkit" },
  { words: ["zepto"], category: "groceries", tag: "need", merchant: "Zepto" },
  { words: ["instamart"], category: "groceries", tag: "need", merchant: "Instamart" },
  { words: ["bigbasket", "dmart", "grocery", "groceries", "milk", "fruits", "veggies", "eggs", "bread"], category: "groceries", tag: "need" },
  { words: ["myntra"], category: "shopping", tag: "vibes", merchant: "Myntra" },
  { words: ["nykaa"], category: "shopping", tag: "vibes", merchant: "Nykaa" },
  { words: ["amazon"], category: "shopping", tag: "want", merchant: "Amazon" },
  { words: ["flipkart"], category: "shopping", tag: "want", merchant: "Flipkart" },
  { words: ["ajio", "zara", "h&m", "meesho", "uniqlo"], category: "shopping", tag: "vibes" },
  { words: ["clothes", "jeans", "top", "dress", "fit", "outfit", "sneakers", "shoes", "skincare", "makeup", "lipstick", "perfume", "earrings", "jewellery", "bag", "hoodie", "tee", "tshirt", "t-shirt"], category: "shopping", tag: "vibes" },
  { words: ["uber"], category: "rides", tag: "need", merchant: "Uber" },
  { words: ["ola"], category: "rides", tag: "need", merchant: "Ola" },
  { words: ["rapido"], category: "rides", tag: "need", merchant: "Rapido" },
  { words: ["metro", "auto", "cab", "petrol", "bus", "train", "fuel", "toll", "parking"], category: "rides", tag: "need" },
  { words: ["bookmyshow", "pvr", "inox"], category: "going-out", tag: "vibes" },
  { words: ["movie", "concert", "club", "party", "bowling", "smaaash", "drinks", "bar", "pub", "gig", "standup", "stand-up", "trip", "cover"], category: "going-out", tag: "vibes" },
  { words: ["spotify", "netflix", "prime", "youtube", "hotstar", "icloud", "chatgpt", "subscription", "claude"], category: "subscriptions", tag: "want" },
  { words: ["recharge", "jio", "airtel", "wifi", "rent", "electricity", "laundry", "bill", "hostel", "pg"], category: "bills", tag: "need" },
  { words: ["pharmacy", "medicine", "meds", "apollo", "1mg", "gym", "doctor", "cult", "dentist"], category: "health", tag: "need" },
  { words: ["books", "book", "course", "coursera", "udemy", "stationery", "prints", "xerox", "notes", "exam", "fees"], category: "study", tag: "need" },
];

export interface ParsedSpend {
  amount: number | null;
  merchant: string;
  note: string;
  category: CategoryId;
  tag: Tag;
  people: string[];
}

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * "₹180 boba w/ riya" -> { amount: 180, merchant: "Boba", category: food, tag: vibes, people: ["Riya"] }
 * Rule-based on purpose (no API key needed). Swap for an LLM call later if you want.
 */
export function parseSpend(input: string): ParsedSpend {
  let text = ` ${input.trim()} `;

  // amount: ₹180, rs 180, 1.2k, 1,200
  let amount: number | null = null;
  const m = text.match(/(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i);
  if (m) {
    amount = parseFloat(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1);
    text = text.replace(m[0], " ");
  }

  // people: "w/ riya and kabir", "with riya, kabir"
  let people: string[] = [];
  const p = text.match(/\b(?:w\/|with)\s+(.+)$/i);
  if (p) {
    people = p[1]
      .split(/,|&|\band\b/i)
      .map((x) => x.trim().replace(/[^\p{L} ]/gu, ""))
      .filter(Boolean)
      .map((x) => cap(x.split(" ")[0]));
    text = text.replace(p[0], " ");
  }

  const clean = text.replace(/\b(on|at|for|from|spent|paid)\b/gi, " ").replace(/\s+/g, " ").trim();
  const lower = ` ${clean.toLowerCase()} `;
  const rule = RULES.find((r) => r.words.some((w) => new RegExp(`(^|[^a-z])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`).test(lower)));

  const merchant = rule?.merchant ?? (clean ? cap(clean) : "Something");
  const note = rule?.merchant ? clean.replace(new RegExp(rule.merchant, "i"), "").trim() : "";

  return {
    amount,
    merchant: merchant.slice(0, 40),
    note,
    category: rule?.category ?? "other",
    tag: rule?.tag ?? "want",
    people,
  };
}
