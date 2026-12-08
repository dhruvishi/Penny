/**
 * Multi-pass scan test: real OCR output from several photos of one bill
 * (straight, tilted, small, cropped tight, 12MP, half-size). Each folder holds the
 * passes the app made. Checks the merged result:
 *   - never claims "adds up" with wrong prices (a false ✅ is worse than an honest gap)
 *   - gets every price right on most photos
 * Run: node scripts/test_scan.ts
 */
import { readdirSync, readFileSync } from "node:fs";
import { parseReceiptText, type ParsedReceipt } from "../lib/receipt.ts";
import { mergeReads } from "../lib/mergeReads.ts";

const dir = "scripts/fixtures/ocr-multipass";
const truth = [35, 70, 80, 95, 80, 100, 115, 115, 115, 125, 90, 125]; // Panchami Garden, ₹1,145
const score = (r: ParsedReceipt) => {
  let s = r.items.length * 2 - r.items.filter((i) => i.uncertain).length * 1.5;
  if (r.checks.matchesTotal) s += r.items.some((i) => i.guessed) ? 40 : 100;
  else if (r.printedTotal) s -= Math.min(30, (Math.abs(r.computedTotal - r.printedTotal) / r.printedTotal) * 60);
  return s;
};

let right = 0, falseOk = 0, n = 0;
for (const photo of readdirSync(dir).sort()) {
  const reads = readdirSync(`${dir}/${photo}`).sort().map((f) => parseReceiptText(readFileSync(`${dir}/${photo}/${f}`, "utf8")));
  const best = reads.reduce((a, b) => (score(b) > score(a) ? b : a));
  const r = mergeReads(reads, best);
  const ok = JSON.stringify(r.items.map((i) => i.price)) === JSON.stringify(truth);
  n++;
  if (ok) right++;
  if (r.checks.matchesTotal && !ok) falseOk++;
  const tax = r.charges.filter((c) => c.included).length === 2 ? "GST incl" : "GST?";
  console.log(`${ok ? "✅" : r.checks.matchesTotal ? "🚨" : "➖"} ${photo.padEnd(18)} ${reads.length} passes · ${r.items.length} lines · ₹${r.computedTotal} · ${tax}`);
}
console.log(`\nall prices right: ${right}/${n} · false "adds up": ${falseOk}`);
process.exit(falseOk || right < 5 ? 1 : 0);
