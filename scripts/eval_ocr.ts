/**
 * End-to-end check: real OCR (Tesseract, same engine the app uses) on receipt photos,
 * then our parser. Compares the parsed total with the total in the hand-written label.
 * Run: node scripts/eval_ocr.ts [n=25] [psm=4]
 */
import { readdirSync, readFileSync } from "node:fs";
import { createWorker } from "tesseract.js";
import { parseReceiptText } from "../lib/receipt.ts";

const dir = process.env.RECEIPTS_DIR ?? "data/raw/receipts";
const n = Number(process.argv[2] ?? 25);
const psm = process.argv[3] ?? "4";
const imgs = readdirSync(dir).filter((f) => f.endsWith(".jpg")).sort().slice(0, n);
const worker = await createWorker("eng", 1, { langPath: "node_modules/@tesseract.js-data/eng/4.0.0", gzip: true });
await worker.setParameters({ tessedit_pageseg_mode: psm as never, preserve_interword_spaces: "1" });

let ok = 0, found = 0, consistent = 0;
for (const f of imgs) {
  const label = parseReceiptText(readFileSync(`${dir}/Labels/${f.replace(".jpg", ".txt")}`, "utf8"));
  const { data } = await worker.recognize(`${dir}/${f}`);
  const r = parseReceiptText(data.text);
  if (r.printedTotal !== null) found++;
  const hit = r.printedTotal !== null && label.printedTotal !== null && Math.abs(r.printedTotal - label.printedTotal) < 0.01;
  if (hit) ok++;
  if (r.checks.matchesTotal) consistent++;
  console.log(`${hit ? "✅" : "❌"} ${f}  ocr total ${r.printedTotal}  label total ${label.printedTotal}  items ${r.items.length}${r.checks.matchesTotal ? "  (adds up)" : ""}`);
}
await worker.terminate();
console.log(`\ntotal read correctly: ${ok}/${imgs.length} | total found: ${found} | items+charges add up: ${consistent}`);
