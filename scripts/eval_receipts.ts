/**
 * Scores the receipt parser on the labelled receipt dataset (data/raw/receipts/Labels/*.txt).
 * The labels are the exact text on each receipt, so this measures the parser on its own
 * (no OCR errors). Run:  node scripts/eval_receipts.ts [labelsDir]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseReceiptText } from "../lib/receipt.ts";

const dir = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "data/raw/receipts/Labels";
const files = readdirSync(dir).filter((f) => f.endsWith(".txt"));

let withSub = 0, subOk = 0, withTotal = 0, totalOk = 0, noItems = 0;
const misses: string[] = [];
for (const f of files) {
  const r = parseReceiptText(readFileSync(join(dir, f), "utf8"));
  if (!r.items.length) noItems++;
  if (r.checks.itemsMatchSubtotal !== null) {
    withSub++;
    if (r.checks.itemsMatchSubtotal) subOk++;
    else misses.push(`${f}  items ${r.itemsTotal} vs subtotal ${r.printedSubtotal}`);
  }
  if (r.checks.matchesTotal !== null) {
    withTotal++;
    if (r.checks.matchesTotal) totalOk++;
    else misses.push(`${f}  computed ${r.computedTotal} vs total ${r.printedTotal}`);
  }
}
const pct = (a: number, b: number) => `${a}/${b} (${b ? Math.round((a / b) * 100) : 0}%)`;
console.log(`receipts:                 ${files.length}`);
console.log(`items add up to subtotal: ${pct(subOk, withSub)}`);
console.log(`items+charges = total:    ${pct(totalOk, withTotal)}`);
console.log(`no items found:           ${noItems}`);
if (process.argv.includes("--misses")) console.log("\n" + misses.join("\n"));
