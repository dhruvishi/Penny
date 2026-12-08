/**
 * Import spends from a CSV: your bank/UPI statement export, or the Kaggle
 * "UPI Transactions 2024" file. Columns are detected by name, so most exports work.
 */
import type { CategoryId, Spend } from "./types";
import { parseSpend } from "./parseSpend";
import { localIso, uid } from "./format";

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

const KAGGLE_CAT: Record<string, [CategoryId, string]> = {
  Food: ["food", "Food (UPI)"], Grocery: ["groceries", "Groceries (UPI)"], Shopping: ["shopping", "Shopping (UPI)"],
  Fuel: ["rides", "Fuel (UPI)"], Transport: ["rides", "Transport (UPI)"], Entertainment: ["going-out", "Entertainment (UPI)"],
  Utilities: ["bills", "Utilities (UPI)"], Healthcare: ["health", "Healthcare (UPI)"], Education: ["study", "Education (UPI)"], Other: ["other", "Other (UPI)"],
};

function toDate(v: string): Date | null {
  const s = v.trim();
  // dd/mm/yyyy or dd-mm-yyyy (Indian bank statements)
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:[ T](\d{1,2}):(\d{2}))?/);
  if (dmy) {
    const y = Number(dmy[3].length === 2 ? "20" + dmy[3] : dmy[3]);
    return new Date(y, Number(dmy[2]) - 1, Number(dmy[1]), Number(dmy[4] ?? 12), Number(dmy[5] ?? 0));
  }
  const d = new Date(s.replace(" ", "T"));
  return isNaN(d.getTime()) ? null : d;
}

export function importCsv(text: string, max = 1500): { spends: Spend[]; skipped: number; format: string } {
  const rows = parseCsv(text);
  if (rows.length < 2) return { spends: [], skipped: 0, format: "empty" };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: RegExp[]) => head.findIndex((h) => names.some((n) => n.test(h)));

  const iDate = col(/^timestamp$/, /date/, /^time$/);
  const iAmt = col(/^amount/, /debit/, /withdrawal/, /^amt/, /spent/);
  const iDesc = col(/description|narration|remarks|merchant$|particulars|details|note/);
  const iCat = col(/merchant_category|^category/);
  const iType = col(/transaction type|^type$/);
  const iStatus = col(/status/);
  const iAge = col(/sender_age_group/);
  const kaggle = iCat >= 0 && head.includes("amount (inr)");
  if (iDate < 0 || iAmt < 0) return { spends: [], skipped: rows.length - 1, format: "unknown (need a date and amount column)" };

  const out: Spend[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    if (iStatus >= 0 && !/success|completed|^$/i.test(r[iStatus] ?? "")) { skipped++; continue; }
    if (kaggle && iType >= 0 && r[iType] === "P2P") { skipped++; continue; }
    if (kaggle && iAge >= 0 && r[iAge] !== "18-25") { skipped++; continue; }
    const amount = Math.abs(parseFloat((r[iAmt] ?? "").replace(/[^\d.-]/g, "")));
    const d = toDate(r[iDate] ?? "");
    if (!amount || !d) { skipped++; continue; }
    let category: CategoryId, merchant: string, tag: Spend["tag"];
    if (kaggle) {
      [category, merchant] = KAGGLE_CAT[r[iCat]] ?? ["other", r[iCat] || "UPI"];
      tag = ["groceries", "rides", "bills", "health", "study"].includes(category) ? "need" : category === "going-out" || category === "shopping" ? "vibes" : "want";
    } else {
      const p = parseSpend(r[iDesc] ?? "");
      category = p.category;
      tag = p.tag;
      merchant = (r[iDesc] ?? "Imported").slice(0, 40) || "Imported";
      if (p.merchant && p.category !== "other") merchant = p.merchant;
    }
    out.push({ id: uid(), date: localIso(d), amount, merchant, category, tag, note: "imported", people: [], upiType: kaggle ? r[iType] : undefined });
  }
  // keep the most recent `max` rows so localStorage stays small
  out.sort((a, b) => b.date.localeCompare(a.date));
  return { spends: out.slice(0, max), skipped: skipped + Math.max(0, out.length - max), format: kaggle ? "Kaggle UPI Transactions 2024" : "bank / UPI statement" };
}
