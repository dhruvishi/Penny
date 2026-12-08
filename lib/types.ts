export type Tag = "need" | "want" | "vibes";

export type CategoryId =
  | "food"
  | "groceries"
  | "shopping"
  | "rides"
  | "going-out"
  | "bills"
  | "subscriptions"
  | "health"
  | "study"
  | "other";

export interface Spend {
  id: string;
  /** local ISO string, no timezone: "2026-11-08T11:30:00" */
  date: string;
  amount: number;
  merchant: string;
  category: CategoryId;
  tag: Tag;
  note: string;
  people: string[];
  upiType?: string;
}

export interface Quest {
  id: string;
  emoji: string;
  name: string;
  target: number;
  saved: number;
  color: string;
  createdAt: string;
}

export interface BillItem {
  id: string;
  name: string;
  price: number;
  /** names of people sharing this item */
  sharedBy: string[];
}

/** How an extra charge is shared: by what each person ordered, or evenly. */
export type ChargeMode = "proportional" | "equal";

export type ChargeKind = "gst" | "service" | "vat" | "packing" | "discount" | "roundoff" | "tip" | "other";

export interface Charge {
  id: string;
  kind: ChargeKind;
  label: string;
  /** negative for discounts / round-off down */
  amount: number;
  /** % printed on the bill, if any (e.g. 2.5 for CGST @2.5%) */
  rate?: number;
  mode: ChargeMode;
  /** VAT in India is on alcohol only; some bills print GST "(Food)". Proportional splits use only these items. */
  appliesTo?: "all" | "food" | "alcohol";
}

export interface Split {
  id: string;
  title: string;
  date: string;
  people: string[];
  items: BillItem[];
  charges: Charge[];
  payer: string;
  /** who has paid the payer back */
  settled: string[];
}

export type Mood = "happy" | "chill" | "nervous" | "shook" | "broke" | "party" | "thinking";
