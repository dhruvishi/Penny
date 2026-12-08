"use client";
import { parseReceiptText, type ParsedReceipt } from "./receipt";
import { mergeReads } from "./mergeReads";
import { binarize, deskew, estimateSkew, findReceipt, stretch, toGray, type Gray } from "./imagePrep";

/** Photo -> greyscale receipt: cropped to the paper, straightened, contrast stretched. */
async function prepare(file: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(file);
  // find the receipt on a small copy (fast even for 12MP photos)
  const probeScale = Math.min(1, 900 / Math.max(bmp.width, bmp.height));
  const probe = document.createElement("canvas");
  probe.width = Math.round(bmp.width * probeScale);
  probe.height = Math.round(bmp.height * probeScale);
  const pctx = probe.getContext("2d", { willReadFrequently: true })!;
  pctx.drawImage(bmp, 0, 0, probe.width, probe.height);
  const small = toGray(pctx.getImageData(0, 0, probe.width, probe.height).data, probe.width, probe.height);
  const b = findReceipt(small) ?? { x: 0, y: 0, w: probe.width, h: probe.height };
  const box = { x: b.x / probeScale, y: b.y / probeScale, w: b.w / probeScale, h: b.h / probeScale };

  // crop + scale to ~1600px wide (up or down: huge phone photos read worse, not better)
  const scale = Math.min(3, 1600 / box.w);
  const c = document.createElement("canvas");
  c.width = Math.round(box.w * scale);
  c.height = Math.round(box.h * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  let gray = stretch(toGray(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height));
  gray = deskew(gray, estimateSkew(gray));
  return toCanvas(gray);
}

function toCanvas(g: Gray) {
  const c = document.createElement("canvas");
  c.width = g.width;
  c.height = g.height;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(g.width, g.height);
  for (let i = 0, j = 0; i < g.data.length; i++, j += 4) {
    img.data[j] = img.data[j + 1] = img.data[j + 2] = g.data[i];
    img.data[j + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function grayOf(c: HTMLCanvasElement): Gray {
  return toGray(c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
}

function resized(c: HTMLCanvasElement, width: number) {
  const o = document.createElement("canvas");
  o.width = width;
  o.height = Math.round((c.height * width) / c.width);
  const ctx = o.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(c, 0, 0, o.width, o.height);
  return o;
}

/** how good is a read? adds up >> more lines >> fewer shaky lines; guessed lines don't count as adding up */
function score(r: ParsedReceipt) {
  let s = r.items.length * 2 - r.items.filter((i) => i.uncertain).length * 1.5;
  const guessed = r.items.some((i) => i.guessed);
  if (r.checks.matchesTotal) s += guessed ? 40 : 100;
  else if (r.printedTotal) s -= Math.min(30, (Math.abs(r.computedTotal - r.printedTotal) / r.printedTotal) * 60);
  if (r.checks.itemsMatchSubtotal) s += 20;
  return s;
}

/** good enough to stop reading: adds up and every line checked out on its own */
const solid = (r: ParsedReceipt) => !!r.checks.matchesTotal && !r.items.some((i) => i.guessed || i.uncertain);

type Pass = { name: string; make: (base: HTMLCanvasElement) => HTMLCanvasElement };
const PASSES: Pass[] = [
  { name: "gray", make: (c) => c },
  { name: "bw", make: (c) => toCanvas(binarize(grayOf(c))) },
  { name: "gray-small", make: (c) => resized(c, 1150) },
  { name: "bw-large", make: (c) => toCanvas(binarize(grayOf(resized(c, 2100)))) },
];
const STAGES = ["reading your bill", "taking a closer look", "squinting a bit harder", "one last look"];

/**
 * Runs entirely in the browser (Tesseract WASM served from /public/tesseract). No API key, nothing uploaded.
 * Reads the bill up to 4 ways (different contrast and sizes), stops as soon as a read adds up,
 * otherwise lines up all reads and votes on each line.
 */
export async function readReceipt(
  file: Blob,
  onProgress?: (p: number, stage?: string) => void,
): Promise<{ text: string; parsed: ParsedReceipt }> {
  const { createWorker, PSM } = await import("tesseract.js");
  let pass = 0;
  const worker = await createWorker("eng", 1, {
    workerPath: "/tesseract/worker.min.js",
    corePath: "/tesseract/core",
    langPath: "/tesseract/lang",
    logger: (m: { status: string; progress: number }) => {
      if (m.status === "recognizing text") onProgress?.((pass + m.progress) / PASSES.length);
    },
  });
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
    const base = await prepare(file);
    const attempts: { text: string; parsed: ParsedReceipt }[] = [];
    let result: ParsedReceipt | null = null;
    for (pass = 0; pass < PASSES.length; pass++) {
      if (pass) onProgress?.(pass / PASSES.length, STAGES[pass]);
      const { data } = await worker.recognize(PASSES[pass].make(base));
      attempts.push({ text: data.text, parsed: parseReceiptText(data.text) });
      const best = attempts.reduce((a, b) => (score(b.parsed) > score(a.parsed) ? b : a)).parsed;
      result = solid(best) ? best : mergeReads(attempts.map((a) => a.parsed), best);
      if (typeof window !== "undefined") Object.assign(window, { __pennyOcr: attempts, __pennyResult: result });
      if (solid(result)) break;
    }
    onProgress?.(1);
    return { text: attempts.map((a) => a.text).join("\n\n"), parsed: result! };
  } finally {
    await worker.terminate();
  }
}
