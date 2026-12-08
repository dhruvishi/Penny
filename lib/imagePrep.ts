/**
 * Photo -> clean receipt image for OCR. Pure functions on greyscale pixels (no DOM),
 * so they can be tested anywhere.
 *
 * 1. find the receipt: the biggest bright blob (paper) in the photo, crop away table/wallet/hands
 * 2. stretch contrast (ignore the darkest/brightest 1% so one shadow doesn't ruin it)
 * 3. optional: adaptive threshold (Bradley), which handles uneven light and shadows across the paper
 */

export interface Gray {
  data: Uint8ClampedArray; // one byte per pixel
  width: number;
  height: number;
}
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Gray {
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; j < data.length; i += 4, j++) data[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000;
  return { data, width, height };
}

function otsu(g: Uint8ClampedArray) {
  const hist = new Array(256).fill(0);
  for (const v of g) hist[v]++;
  const total = g.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0, wB = 0, best = 0, t = 128;
  for (let i = 0; i < 256; i++) {
    wB += hist[i];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += i * hist[i];
    const mB = sumB / wB, mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) {
      best = between;
      t = i;
    }
  }
  return t;
}

/** Where is the receipt? Returns null if the photo is already just the receipt. */
export function findReceipt(g: Gray): Box | null {
  // work on a small copy (~320px wide) for speed
  const s = Math.min(1, 320 / g.width);
  const w = Math.max(1, Math.round(g.width * s)), h = Math.max(1, Math.round(g.height * s));
  const small = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) small[y * w + x] = g.data[Math.min(g.height - 1, Math.floor(y / s)) * g.width + Math.min(g.width - 1, Math.floor(x / s))];

  const t = Math.max(otsu(small), 130);
  const seen = new Uint8Array(w * h);
  let best: { area: number; box: Box } | null = null;
  const stack: number[] = [];
  for (let start = 0; start < w * h; start++) {
    if (seen[start] || small[start] <= t) continue;
    let area = 0, x0 = w, y0 = h, x1 = 0, y1 = 0;
    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w, y = (p / w) | 0;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      const nb = [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1];
      for (const q of nb) if (q >= 0 && !seen[q] && small[q] > t) {
        seen[q] = 1;
        stack.push(q);
      }
    }
    if (!best || area > best.area) best = { area, box: { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
  }
  if (!best) return null;
  const { box, area } = best;
  // too small to be the receipt, or the photo is already all receipt
  if (area < w * h * 0.06) return null;
  if (box.w > w * 0.93 && box.h > h * 0.93) return null;
  const pad = 0.02;
  const x = Math.max(0, (box.x - w * pad) / s), y = Math.max(0, (box.y - h * pad) / s);
  return {
    x: Math.round(x),
    y: Math.round(y),
    w: Math.round(Math.min(g.width - x, (box.w + 2 * w * pad) / s)),
    h: Math.round(Math.min(g.height - y, (box.h + 2 * h * pad) / s)),
  };
}

/** contrast stretch using the 1st..99th percentile */
export function stretch(g: Gray): Gray {
  const hist = new Array(256).fill(0);
  for (const v of g.data) hist[v]++;
  const n = g.data.length;
  let lo = 0, hi = 255, acc = 0;
  for (let i = 0; i < 256; i++) if ((acc += hist[i]) > n * 0.01) { lo = i; break; }
  acc = 0;
  for (let i = 255; i >= 0; i--) if ((acc += hist[i]) > n * 0.01) { hi = i; break; }
  const range = Math.max(1, hi - lo);
  const out = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) out[i] = ((g.data[i] - lo) / range) * 255;
  return { ...g, data: out };
}

/** Bradley adaptive threshold: black text, white paper, even with shadows */
export function binarize(g: Gray, windowFrac = 1 / 14, t = 0.13): Gray {
  const { width: w, height: h, data } = g;
  const integral = new Float64Array((w + 1) * (h + 1));
  for (let y = 1; y <= h; y++) {
    let row = 0;
    for (let x = 1; x <= w; x++) {
      row += data[(y - 1) * w + (x - 1)];
      integral[y * (w + 1) + x] = integral[(y - 1) * (w + 1) + x] + row;
    }
  }
  const r = Math.max(4, Math.round((w * windowFrac) / 2));
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) {
    const ya = Math.max(0, y - r), yb = Math.min(h - 1, y + r);
    for (let x = 0; x < w; x++) {
      const xa = Math.max(0, x - r), xb = Math.min(w - 1, x + r);
      const count = (xb - xa + 1) * (yb - ya + 1);
      const sum = integral[(yb + 1) * (w + 1) + xb + 1] - integral[ya * (w + 1) + xb + 1] - integral[(yb + 1) * (w + 1) + xa] + integral[ya * (w + 1) + xa];
      out[y * w + x] = data[y * w + x] * count < sum * (1 - t) ? 0 : 255;
    }
  }
  return { ...g, data: out };
}

/**
 * How many degrees is the receipt tilted? Text lines make dark rows; when the image is
 * straight, projecting dark pixels onto the y axis gives the sharpest peaks.
 */
export function estimateSkew(g: Gray): number {
  // small copy, black & white
  const s = Math.min(1, 500 / g.width);
  const w = Math.max(1, Math.round(g.width * s)), h = Math.max(1, Math.round(g.height * s));
  const small = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) small[y * w + x] = g.data[Math.min(g.height - 1, Math.floor(y / s)) * g.width + Math.min(g.width - 1, Math.floor(x / s))];
  const bw = binarize({ data: small, width: w, height: h }, 1 / 10, 0.15).data;
  const pts: number[] = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!bw[y * w + x]) pts.push(x - w / 2, y - h / 2);
  if (pts.length < 200) return 0;
  const diag = Math.ceil(Math.hypot(w, h));
  const score = (deg: number) => {
    const a = (deg * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
    const bins = new Float64Array(diag * 2);
    for (let i = 0; i < pts.length; i += 2) bins[Math.round(pts[i + 1] * cos - pts[i] * sin) + diag]++;
    let sc = 0;
    for (let i = 1; i < bins.length; i++) sc += (bins[i] - bins[i - 1]) ** 2; // sharp line edges
    return sc;
  };
  let best = 0, bestScore = score(0);
  for (let d = -10; d <= 10; d += 0.5) {
    const sc = score(d);
    if (sc > bestScore * 1.0001) [best, bestScore] = [d, sc];
  }
  for (let d = best - 0.4; d <= best + 0.4; d += 0.1) {
    const sc = score(d);
    if (sc > bestScore) [best, bestScore] = [d, sc];
  }
  return Math.round(best * 10) / 10;
}

/** rotate so a skew of `deg` (from estimateSkew) becomes 0; paper-white fill, bilinear */
export function deskew(g: Gray, deg: number): Gray {
  if (Math.abs(deg) < 0.3) return g;
  const a = (deg * Math.PI) / 180, sin = Math.sin(a), cos = Math.cos(a);
  const { width: w, height: h, data } = g;
  const cx = w / 2, cy = h / 2;
  const out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // source pixel for this output pixel
      const dx = x - cx, dy = y - cy;
      const sx = dx * cos - dy * sin + cx, sy = dx * sin + dy * cos + cy;
      const x0 = Math.floor(sx), y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) {
        out[y * w + x] = 255;
        continue;
      }
      const fx = sx - x0, fy = sy - y0, i = y0 * w + x0;
      out[y * w + x] = data[i] * (1 - fx) * (1 - fy) + data[i + 1] * fx * (1 - fy) + data[i + w] * (1 - fx) * fy + data[i + w + 1] * fx * fy;
    }
  return { data: out, width: w, height: h };
}
