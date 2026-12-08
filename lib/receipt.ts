/**
 * Receipt text -> items + charges. Built for Indian restaurant bills
 * (CGST/SGST/IGST, service charge, VAT on alcohol, packing, round off),
 * and tested against US receipts too (scripts/eval_receipts.ts).
 *
 * No imports on purpose, so node can run the eval script directly.
 */

export type ParsedChargeKind = "gst" | "service" | "vat" | "packing" | "discount" | "roundoff" | "tip" | "other";

export interface ParsedItem {
  name: string;
  qty: number;
  price: number; // line amount (qty x rate)
  /** the numbers on this line were unreadable; price = what the bill was short by */
  guessed?: boolean;
  /** OCR was messy on this line (we guessed from qty x rate); worth a double-check */
  uncertain?: boolean;
}
export interface ParsedCharge {
  /** printed between the items, before the subtotal (e.g. an item discount) */
  beforeSubtotal?: boolean;
  kind: ParsedChargeKind;
  label: string;
  amount: number;
  rate?: number;
  /** "Rs 1145 includes CGST @2.5%": already inside the item prices, NOT added on top */
  included?: boolean;
}
export interface ParsedReceipt {
  merchant: string;
  items: ParsedItem[];
  charges: ParsedCharge[];
  itemsTotal: number;
  printedSubtotal: number | null;
  printedTotal: number | null;
  /** bill says prices already include GST/VAT */
  taxInclusive: boolean;
  /** "12/12 Total" on Indian bills = number of lines / total quantity */
  printedCount: { lines: number; qty: number } | null;
  /** items + charges */
  computedTotal: number;
  /** does everything add up to the printed total? */
  checks: { itemsMatchSubtotal: boolean | null; matchesTotal: boolean | null };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

// trailing amount: 1,280.00 | 280 | -12.50 | (12.50) | $10.70 | ₹ 560.00, optionally followed by a tax flag like "T"/"F"/"N"
const AMOUNT_AT_END = /(?:₹|rs\.?|inr|\$)?\s*(\(?-?\s*\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?\)?|\(?-?\s*\d+(?:\.\d{1,2})?\)?)\s*(?:[A-Z]{1,2})?\s*$/i;

// lines that are never items (header / footer / payment info)
const SKIP =
  /\b(you saved|total\s*(qty|quantity|items?|count)|no\.?\s*of\s*items|items?\s*:|gstin|fssai|hsn|sac\b|invoice|bill\s*no|kot|tbl|table\s*[:#]?\s*\d|guests?\s*[:#]?\s*\d|covers?\s*:|server|cashier|steward|captain|check\s*#?\s*\d|chk\s*#?\s*\d|order\s*#|tel|phone|ph[:.]|www\.|date|time|thank|auth|approval|ref\s*#|acct|account|reprint|suggested|lbs?\s*@|savings\s*summary)\b/i;
// payment lines: never items, never totals ("Cash 100.00", "Change 4.30", "Total Tendered")
const PAYMENT = /\b(cash|change|tender(ed)?|visa|master\s*card|mastercard|amex|discover|debit|credit|card|paid|payment|upi|gpay|paytm|phonepe|balance(?!\s*due))\b/i;

function classify(label: string): ParsedChargeKind | "subtotal" | "total" | null {
  const l = label.toLowerCase().replace(/\s+/g, " ");
  if (/suggest|guide/.test(l)) return null;
  // tax lines first, so "Total Tax" isn't read as the total
  if (/\btax(es)?\s*\d?\b|\btax\s*\(/.test(l) && !/taxable|w\/\s*tax|with\s*tax|incl|after\s*tax/.test(l)) {
    if (/\bvat\b/.test(l)) return "vat";
    return "gst"; // CGST/SGST/IGST or a generic "Tax" line (US): a % tax, shared proportionally
  }
  if (/(sub\s*-?\s*total|sbtl(?!.*tax)|food\s*total|item\s*total|gross\s*(amount|total)|taxable\s*(amount|value|amt)|net\s*sales|basic\s*amount|^amount\s*:?$)/.test(l.trim())) return "subtotal";
  if (/\b(c\s*gst|s\s*gst|i\s*gst|ut\s*gst|gst|cess)\b/.test(l) && !/gst\s*:?\s*\d+\s*$/.test(l)) return "gst"; // "Gst 2" on US bills = guests
  if (/\bvat\b/.test(l)) return "vat";
  if (/(service\s*(charge|chg|fee|tax)|\bs\.?\s*charge|\bsvc\b|\bsc\b\s*@|gratuity)/.test(l)) return "service";
  if (/(packing|packaging|container|parcel|carry\s*bag)/.test(l)) return "packing";
  if (/(round(ed)?\s*-?\s*off|rounding|\br\/off\b|round\s*adj)/.test(l)) return "roundoff";
  if (/(discount|\bdisc\b|offer|promo|coupon|comp\b|happy\s*hour|less\s*:)/.test(l)) return "discount";
  if (/^(add\s*)?tips?\b|\btip\s*(amount|:)/.test(l.trim())) return "tip";
  if (/(grand\s*total|net\s*(amount|payable|amt|total)|total\s*(amount|due|payable|amt|bill|inr|rs)?\b|amount\s*(due|payable)|amt\s*due|balance\s*due|bill\s*amount|sbtl.*tax|to\s*pay|^due\b|\bdue\s*:?$)/.test(l.trim())) return "total";
  if (/\btax\s*\d?\b/.test(l)) return "gst"; // generic "Tax" line (US) — still a % tax, shared proportionally
  return null;
}

const ADDRESS = /^\W*#?\d+\s*,|\b(main\s*r(oa)?d|road|cross|layout|nagar|street|marg|sector|phase|block|floor|near|opp\.?|bengaluru|bangalore|mumbai|delhi|pune|chennai|hyderabad|kolkata)\b/i;

function mode(xs: number[]) {
  const c = new Map<number, number>();
  for (const x of xs) c.set(x, (c.get(x) ?? 0) + 1);
  return Array.from(c).sort((a, b) => b[1] - a[1])[0][0];
}

function toNumber(raw: string) {
  // "6,00" -> decimal comma
  if (/,\d{2}\)?$/.test(raw) && !raw.includes(".")) raw = raw.replace(/,(\d{2})\)?$/, ".$1");
  const neg = /^\(.*\)$/.test(raw.trim()) || raw.includes("-");
  const n = parseFloat(raw.replace(/[(),\s-]/g, ""));
  return neg ? -n : n;
}

// item lines with Qty / Rate / Amount columns: "RAVA ONION DOSA   1  115  115" (anything after is OCR noise)
const NUM_TOK = "[\\dOoIl|SB%]+(?:[.,]\\d{1,2})?";
const COLS = new RegExp(`^(.*?[A-Za-z]{2}.*?)\\s+(\\d{1,3})\\s+(${NUM_TOK})\\s+(${NUM_TOK})(?=\\s|$)`);
// qty and rate readable, amount smudged: "OREO MILKSHAKE   1 90   a0"
const COLS_BAD_AMT = /^(.*?[A-Za-z]{2}.*?)\s+(\d)\s+(\d{2,5}(?:\.\d{1,2})?)\s+(\S{1,6})\s*$/;

/** read a number the way a human would read a smudged receipt: O->0, l->1, S->5, %->5 ... */
function ocrNum(tok: string): number {
  const t = tok.replace(/[Oo]/g, "0").replace(/[Il|]/g, "1").replace(/S/g, "5").replace(/B/g, "8").replace(/%/g, "5").replace(",", ".");
  return /^\d+(\.\d{1,2})?$/.test(t) ? parseFloat(t) : NaN;
}

/** is `a` what you'd get if OCR dropped some digits of `b`? (15 vs 115) */
function droppedDigits(a: number, b: number) {
  const x = String(a).replace(".", ""), y = String(b).replace(".", "");
  if (x.length >= y.length) return false;
  let i = 0;
  for (const ch of y) if (ch === x[i]) i++;
  return i === x.length;
}

/** reject OCR gibberish like "fs waar 4 Hs &sii 5: ¢" */
function looksLikeWords(name: string) {
  // prices / quantities inside a name ("Prem Glass @7.50", "$29.88") aren't gibberish
  name = name.replace(/[@$₹(]?\s?\d[\d.,]*\)?%?/g, " ").replace(/\s+/g, " ").trim();
  const chars = name.replace(/\s/g, "");
  if (!chars) return false;
  const letters = (chars.match(/[A-Za-z]/g) ?? []).length;
  if (letters / chars.length < 0.7) return false;
  // OCR noise leaves odd symbols behind (¢ § : ; « ...); menus use . , ' & / ( ) - +
  if ((chars.match(/[^A-Za-z0-9.,'&/()+\-]/g) ?? []).length >= 2) return false;
  return name.split(/\s+/).some((w) => /[A-Za-z]{3,}/.test(w));
}

/** strip stray OCR marks at the start of a line: "J RAVA ONION…", "\\ GHEE…", ": RAVA…" */
function stripLeadingJunk(s: string) {
  return s.replace(/^(?:[^\sA-Za-z0-9₹(]+\s*|[A-Za-z]\s+(?=[A-Za-z]{2}))+/, "");
}

// CGST/SGST halves and IGST/full rates
const GST_SLABS = [0.25, 1.5, 2.5, 5, 6, 9, 12, 14, 18, 28];

/**
 * Common Indian menu words. OCR often gets one letter wrong ("PANL PURI", "OREQ"),
 * so a word that is exactly one letter off a menu word gets corrected.
 * Only words of 4+ letters, and only when the fix is unambiguous.
 */
const MENU_WORDS = `pani puri dahi sev bhel papdi masala dosa rava onion ghee podi pudi idli vada sambar uttapam upma poha
paneer tikka butter chicken mutton biryani pulao naan roti kulcha paratha parotta chapati tandoori kebab kabab seekh
dal makhani tadka jeera rice curd lassi chaas raita gulab jamun rasmalai kulfi halwa kheer jalebi samosa pakora
chaat aloo gobi chole bhature rajma palak kadai korma vindaloo manchurian noodles hakka fried momos chilli spring
roll soup salad fries burger pizza pasta sandwich wrap toast coffee cold filter chai masala lemon soda lime water
mineral fresh juice milkshake shake oreo mango banana chocolate vanilla strawberry falooda sundae brownie cake
mojito beer whisky vodka rum wine pint mocktail cocktail plain special mini combo thali meals veg nonveg fish prawn
egg omelette bhurji keema pav bhaji misal vada pav kothu appam stew puttu kerala chettinad hyderabadi`
  .split(/\s+/)
  .filter((w) => w.length >= 4);
const MENU_SET = new Set(MENU_WORDS);

function oneOff(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 1) return false;
  return d === 1;
}

function fixMenuWords(name: string) {
  return name.replace(/[A-Za-z]{4,}/g, (w) => {
    const lw = w.toLowerCase();
    if (MENU_SET.has(lw)) return w;
    const hits = MENU_WORDS.filter((m) => oneOff(lw, m));
    if (hits.length !== 1) return w;
    const fix = hits[0];
    return w === w.toUpperCase() ? fix.toUpperCase() : w[0] === w[0].toUpperCase() ? fix[0].toUpperCase() + fix.slice(1) : fix;
  });
}

function cleanName(s: string) {
  return fixMenuWords(s)
    .replace(/[“”"*#~_|]/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/^[-.:\s]+|[-.:@\s]+$/g, "")
    .trim();
}

export function parseReceiptText(text: string): ParsedReceipt {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/\t/g, "  ").trim())
    .filter(Boolean);

  const items: ParsedItem[] = [];
  const charges: ParsedCharge[] = [];
  let printedSubtotal: number | null = null;
  let printedTotal: number | null = null;
  let inFooter = false; // once totals start, no more items
  let merchant = "";
  // most bills print money with 2 decimals; if this one does, ignore integer-only lines
  // (zip codes, phone numbers, table numbers...) when looking for items
  const moneyLines = lines.filter((l) => /\d\s*[A-Z]{0,2}\s*$/i.test(l));
  const decimalLines = lines.filter((l) => /\d[.,]\d{2}\s*[A-Z]{0,2}\s*$/i.test(l));
  const decimalBill = decimalLines.length >= 2 && decimalLines.length >= moneyLines.length * 0.35;
  // "Prices incl. of taxes", "Rs 1145 includes CGST @2.5%", "inclusive of all taxes"
  const taxInclusive = /\bincl(?:\.|usive|udes?|uded)?\b[^\n]*\b(tax|taxes|gst|vat)\b|\b(tax|taxes|gst)\b[^\n]*\bincl/i.test(text);

  // bills with Qty/Rate/Amount columns: only trust column lines as items
  const columnBill = lines.filter((l) => COLS.test(stripLeadingJunk(l))).length >= 3;
  // item lines OCR couldn't make sense of ("TEA  1B 3B"): name readable, numbers not
  const orphans: { name: string; at: number; line: string }[] = [];
  let seenHeader = false;

  for (const raw of lines) {
    const line = stripLeadingJunk(raw);
    if (!merchant && !items.length && /[a-z]{3,}/i.test(line) && !/\d{3,}/.test(line) && !/particulars|\bqty\b|\brate\b|amount|\bdate\b|\bbill\b|invoice|gstin/i.test(line) && looksLikeWords(line))
      merchant = cleanName(line)
        .replace(/\b([A-Za-z]{3,}) [1l|] (?=[A-Za-z])/g, "$1I ")
        .replace(/(\s+[^\sA-Za-z]+|\s+[A-Za-z]{1,2})+$/, "") // trailing OCR crumbs: "PANCHAMI GARDEN q"
        .trim();

    // 1) Qty / Rate / Amount column lines: cross-check qty x rate against the amount
    const cm = !inFooter ? line.match(COLS) : null;
    if (cm) {
      const name = cleanName(cm[1]);
      if (name.length >= 2 && looksLikeWords(name) && !SKIP.test(name) && !PAYMENT.test(name) && !classify(name) && !ADDRESS.test(name)) {
        let qty = parseInt(cm[2]);
        let rate = ocrNum(cm[3]);
        // some bills print Rate before Qty: "TANDOORI CHICKEN 179 1.00 179.00"
        if (qty > 20 && isFinite(rate) && rate >= 1 && rate <= 20 && Number.isInteger(rate)) [qty, rate] = [rate, qty];
        const amt = ocrNum(cm[4]);
        const exp = isFinite(rate) ? r2(qty * rate) : NaN;
        let price: number | null = null;
        let uncertain = false;
        if (isFinite(amt) && isFinite(exp) && Math.abs(exp - amt) < 0.6) price = amt;
        else if (isFinite(amt) && isFinite(exp)) {
          if (droppedDigits(amt, exp)) price = exp; // amount column lost a digit (115 -> 15)
          else if (qty === 1 && droppedDigits(rate, amt)) price = amt; // rate column lost a digit
          else price = amt;
          uncertain = true;
        } else if (isFinite(exp)) {
          price = exp;
          uncertain = !/^\d+(\.\d{1,2})?$/.test(cm[4]) && !/^\d+(\.\d{1,2})?$/.test(cm[3]) ? true : false;
        } else if (isFinite(amt)) {
          price = amt;
          uncertain = true;
        }
        if (price !== null && price > 0 && qty > 0 && qty < 100) {
          // a cleanly-read rate that needed OCR fixing in the amount is still fairly safe
          items.push({ name, qty, price: r2(price), ...(uncertain ? { uncertain } : {}) });
          continue;
        }
      }
    }

    if (/\b(particulars|description|item\s*name)\b/i.test(line) || /\bqty\b.*\b(rate|price|amount|amt)\b/i.test(line)) {
      seenHeader = true;
      continue;
    }
    if (columnBill && !inFooter && (seenHeader || items.length || /^[A-Za-z][A-Za-z .]+\s{2,}\S*\d/.test(line)) && !/[:=]/.test(line)) {
      const om = line.match(/^([A-Za-z][A-Za-z.&'-]*(?:\s[A-Za-z][A-Za-z.&'-]*)*?)(?=\s{2,}|\s+\S*\d|$)/);
      const oname = om ? cleanName(om[1]) : "";
      if (oname.length >= 3 && /[A-Za-z]{3}/.test(oname) && looksLikeWords(oname) && !SKIP.test(oname) && !PAYMENT.test(oname) && !classify(oname) && !/\b(prices?|taxes|thank|visit|total)\b/i.test(oname))
        orphans.push({ name: oname, at: items.length, line: raw });
    }

    const bad = columnBill && !inFooter ? line.match(COLS_BAD_AMT) : null;
    if (bad && !/^\d+(\.\d+)?$/.test(bad[4])) {
      const name = cleanName(bad[1]);
      const qty = parseInt(bad[2]);
      const rate = parseFloat(bad[3]);
      if (name.length >= 2 && looksLikeWords(name) && !SKIP.test(name) && !classify(name) && !ADDRESS.test(name) && qty > 0) {
        if (orphans.at(-1)?.line === raw) orphans.pop();
        items.push({ name, qty, price: r2(qty * rate), uncertain: true });
        continue;
      }
    }

    const m = line.match(AMOUNT_AT_END);
    if (!m || m.index === undefined) continue;
    let label = line.slice(0, m.index).trim();
    const amount = toNumber(m[1]);
    if (!isFinite(amount)) continue;

    // "18% =$30.06" style lines have no real label
    if (!/[a-z]{2,}/i.test(label.replace(/@|%|=/g, ""))) continue;

    if (PAYMENT.test(label)) continue;
    const kind = classify(label);
    if (kind === "subtotal") {
      // first subtotal wins (some bills print it twice)
      if (printedSubtotal === null && amount > 0) printedSubtotal = amount;
      inFooter = true;
      continue;
    }
    if (kind === "total") {
      // "Total" then "Grand Total" (after service / tip) -> keep the biggest non-zero one
      if (amount > 0 && (printedTotal === null || amount > printedTotal)) printedTotal = amount;
      inFooter = true;
      continue;
    }
    if (kind) {
      if (amount === 0 && kind !== "roundoff") continue;
      if (decimalBill && kind !== "roundoff" && !/\.\d{2}\)?$/.test(m[1].trim()) && !/,\d{2}$/.test(m[1])) continue;
      const rm = label.match(/(\d+(?:\.\d+)?)\s*%/);
      let rate = rm ? parseFloat(rm[1]) : undefined;
      // OCR reads "@2.5%" as "82.5%": no GST/VAT/service rate is above 40%
      if (rate !== undefined && rate > 40) rate = parseFloat(String(rm![1]).slice(1)) || undefined;
      // Indian GST lines are always one of a few slabs; snap OCR slips like "2.3%" -> 2.5%
      if (rate !== undefined && kind === "gst") {
        const slab = GST_SLABS.find((g) => Math.abs(g - rate!) <= 0.3);
        if (slab !== undefined) rate = slab;
      }
      // discounts are always money off, whatever sign the bill prints
      const amt = kind === "discount" ? -Math.abs(amount) : amount;
      const beforeSubtotal = printedSubtotal === null && !inFooter && kind === "discount";
      // a "tax" line before any item is header noise
      if (!items.length && printedSubtotal === null && kind !== "discount") continue;
      const included = (kind === "gst" || kind === "vat") && (taxInclusive || /\bincl|includ/i.test(label));
      let nice = cleanName(label.replace(/^.*?\b(?=(c|s|i|ut)?\s*gst\b|vat\b)/i, "")) || cleanName(label) || kind;
      if (rate !== undefined) nice = nice.replace(/[@\d.]*\s*%/, `@${rate}%`).replace(/\s+rs\.?$/i, "");
      charges.push({ kind, label: nice, amount: r2(amt), rate, beforeSubtotal, ...(included ? { included } : {}) });
      if (!beforeSubtotal) inFooter = true;
      continue;
    }
    if (inFooter || SKIP.test(label)) continue;
    if (amount <= 0) continue;
    if (decimalBill && !/\.\d{2}\)?$/.test(m[1].trim())) continue;
    if (/\d{5,}/.test(label) || /\(\d{3}\)/.test(label)) continue; // phone / zip / card numbers
    if (/^[1-9]\d{5}$/.test(m[1].trim()) && /,|road|rd\b|street|nagar|marg|lane|bengaluru|mumbai|delhi|pune|chennai|hyderabad|kolkata/i.test(label)) continue; // Indian PIN code
    if (columnBill) continue;
    if (/^\W*#?\d+\s*,/.test(label)) continue; // "#183, Kattigenahalli": an address

    // quantity: "(2 @5.00)" | "2 x Burger" | "2 Burger" | "Paneer Tikka 2 280.00 560.00"
    let qty = 1;
    const at = label.match(/\(?\s*(\d+)\s*@\s*\$?[\d.]+\s*\)?/);
    if (at) {
      qty = parseInt(at[1]);
      label = label.replace(at[0], "");
    }
    const xq = label.match(/\s[xX]\s?(\d{1,2})\s*$/); // "Butter Naan x3"
    if (xq) {
      qty = parseInt(xq[1]);
      label = label.slice(0, xq.index);
    }
    const cols = label.match(/\s(\d{1,3})\s+(\d+(?:\.\d{1,2})?)\s*$/); // qty rate (amount already removed)
    if (cols && Math.abs(parseInt(cols[1]) * parseFloat(cols[2]) - amount) < 0.6) {
      qty = parseInt(cols[1]);
      label = label.slice(0, cols.index);
    } else {
      const lead = label.match(/^(\d{1,2})\s*[xX]?\s+(?=\D)/);
      if (lead) {
        qty = parseInt(lead[1]);
        label = label.slice(lead[0].length);
      }
    }
    let name = cleanName(label);
    if (/^\d{4,}$/.test(name)) name = `Item #${name}`; // product code, no name printed
    else if (name.length < 2 || !looksLikeWords(name)) continue;
    items.push({ name, qty, price: r2(amount) });
  }

  // a ₹3 line on a bill where everything else costs ₹70+ is a misread, not a bargain
  const sortedPrices = items.map((i) => i.price).sort((a, b) => a - b);
  const median = sortedPrices[Math.floor(sortedPrices.length / 2)] ?? 0;
  if (items.length >= 4) for (const it of items) if (it.price < median / 8) it.uncertain = true;

  // "Rs 1145 includes CGST @2.5% Rs 27.26": the bill total is right there even if the Total line got mangled
  const inclTotals = Array.from(text.matchAll(/\brs\.?\s*(\d{2,6}(?:\.\d{1,2})?)\s+includ/gi)).map((x) => parseFloat(x[1]));
  if (printedTotal === null && inclTotals.length) printedTotal = mode(inclTotals);
  // "12/12   Total : 1145"
  const cnt = text.match(/(?:^|\s)(\d{1,3})\s*\/\s*(\d{1,3})\s+(?:total|net|grand)/im);
  const printedCount = cnt ? { lines: parseInt(cnt[1]), qty: parseInt(cnt[2]) } : null;

  // the wording says prices include tax ("Rs 1145 includes CGST", "prices incl. of taxes"):
  // believe it unless adding the tax on top lands exactly on the printed total
  const explicitIncl = inclTotals.length > 0 || /\bincl(?:\.|usive|udes?|uded)?\s*(?:of\s*)?(?:all\s*)?(?:taxes|gst)/i.test(text);
  const sum = (cs: ({ amount: number } | { price: number })[]) => cs.reduce((a, c) => a + ('amount' in c ? c.amount : c.price), 0);
  if (charges.some((c) => c.included) && printedTotal !== null) {
    const baseNow = printedSubtotal ?? sum(items);
    const withIncluded = baseNow + sum(charges.filter((c) => !c.included));
    const allAdded = baseNow + sum(charges);
    const addFits = Math.abs(allAdded - printedTotal) < 1.01;
    if (explicitIncl ? addFits && Math.abs(withIncluded - printedTotal) >= 1.01 : Math.abs(allAdded - printedTotal) < Math.abs(withIncluded - printedTotal))
      for (const c of charges) delete c.included;
  }

  // one item line was unreadable and the bill is short by exactly that line: put it back with the missing amount
  if (printedTotal !== null && orphans.length === 1 && printedSubtotal === null) {
    const short = r2(printedTotal - sum(items) - sum(charges.filter((c) => !c.included)));
    const avg = sum(items) / Math.max(1, items.length);
    // only trust "the leftover is this line" when every other price checked out (qty x rate = amount);
    // otherwise show the line at ₹0 so it's visible and the user types the price
    const sure = !items.some((i) => i.uncertain);
    if (short > 0 && short < Math.max(avg * 4, 50)) items.splice(orphans[0].at, 0, { name: orphans[0].name, qty: 1, price: sure ? short : 0, uncertain: true, guessed: true });
  }
  const itemsTotal = r2(sum(items));
  const added = charges.filter((c) => !c.included);
  const pre = added.filter((c) => c.beforeSubtotal).reduce((a, c) => a + c.amount, 0);
  const post = added.filter((c) => !c.beforeSubtotal).reduce((a, c) => a + c.amount, 0);
  const base = printedSubtotal ?? itemsTotal + pre;
  const computedTotal = r2(base + post);

  return {
    merchant,
    items,
    charges,
    itemsTotal,
    printedSubtotal,
    printedTotal,
    taxInclusive: charges.some((c) => c.included),
    printedCount,
    computedTotal,
    checks: {
      itemsMatchSubtotal: printedSubtotal === null ? null : Math.abs(itemsTotal + pre - printedSubtotal) < 0.05,
      matchesTotal: printedTotal === null ? null : Math.abs(computedTotal - printedTotal) < 1.01, // ₹1 slack for round-off
    },
  };
}
