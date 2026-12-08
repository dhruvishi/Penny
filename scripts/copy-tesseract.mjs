// Copies Tesseract (OCR) worker, WASM core and English language data into public/
// so receipt scanning works offline and never calls a CDN. Runs on `npm install`.
import { cpSync, mkdirSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";

const out = "public/tesseract";
mkdirSync(join(out, "core"), { recursive: true });
mkdirSync(join(out, "lang"), { recursive: true });
cpSync("node_modules/tesseract.js/dist/worker.min.js", join(out, "worker.min.js"));
for (const f of readdirSync("node_modules/tesseract.js-core")) {
  if (/^tesseract-core.*\.(wasm\.js|wasm|js)$/.test(f)) cpSync(join("node_modules/tesseract.js-core", f), join(out, "core", f));
}
const lang = "node_modules/@tesseract.js-data/eng/4.0.0/eng.traineddata.gz";
if (existsSync(lang)) cpSync(lang, join(out, "lang", "eng.traineddata.gz"));
console.log("tesseract assets ->", out);
