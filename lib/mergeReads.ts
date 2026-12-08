/**
 * Several OCR passes over the same bill each get different lines wrong.
 * Line the items up across passes (in bill order), vote on every price, then pick the
 * combination that adds up to the printed total. Pure function, so it's testable in node.
 */
import type { ParsedItem, ParsedReceipt } from "./receipt.ts";

const r2 = (n: number) => Math.round(n * 100) / 100;
const key = (s: string) => s.toUpperCase().replace(/[^A-Z]/g, "");

function dist(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const similar = (a: string, b: string) => {
  const ka = key(a), kb = key(b);
  if (!ka || !kb) return 0;
  return 1 - dist(ka, kb) / Math.max(ka.length, kb.length);
};

interface Group {
  names: Map<string, number>;
  prices: Map<number, number>; // price -> votes (guessed lines don't vote)
  qty: Map<number, number>;
  reads: Set<number>;
  weight: number;
  guessed: number[]; // prices from "unreadable line" guesses, used only as a last resort
}

const top = <T,>(m: Map<T, number>) => Array.from(m).sort((a, b) => b[1] - a[1]);
const MATCH = 0.78;

/** order-preserving alignment of a read's items onto the groups so far */
function align(groups: Group[], items: ParsedItem[]) {
  const n = groups.length, m = items.length;
  const sim = groups.map((g) => items.map((it) => Math.max(...Array.from(g.names.keys()).map((nm) => similar(nm, it.name)))));
  const dp = Array.from({ length: n + 1 }, () => Array(m + 1).fill(0));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) {
      const s = sim[i - 1][j - 1];
      dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1], s >= MATCH ? dp[i - 1][j - 1] + s : -1);
    }
  const pairs = new Map<number, number>(); // item -> group
  for (let i = n, j = m; i > 0 && j > 0; ) {
    const s = sim[i - 1][j - 1];
    if (s >= MATCH && dp[i][j] === dp[i - 1][j - 1] + s) {
      pairs.set(j - 1, i - 1);
      i--;
      j--;
    } else if (dp[i][j] === dp[i - 1][j]) i--;
    else j--;
  }
  return pairs;
}

export function mergeReads(reads: ParsedReceipt[], best: ParsedReceipt): ParsedReceipt {
  if (reads.length < 2) return best;
  const totals = reads.map((r) => r.printedTotal).filter((t): t is number => t !== null);
  const printedTotal = totals.length ? top(totals.reduce((m, t) => m.set(t, (m.get(t) ?? 0) + 1), new Map<number, number>()))[0][0] : null;
  if (printedTotal === null) return best;

  // longest read first gives the best skeleton
  const order = reads.map((r, i) => ({ r, i })).sort((a, b) => b.r.items.length - a.r.items.length);
  let groups: Group[] = [];
  for (const { r, i: ri } of order) {
    const pairs = align(groups, r.items);
    const next: Group[] = [];
    let gi = 0;
    r.items.forEach((it, ii) => {
      let g: Group;
      if (pairs.has(ii)) {
        const target = pairs.get(ii)!;
        while (gi < target) next.push(groups[gi++]);
        g = groups[gi++];
      } else g = { names: new Map(), prices: new Map(), qty: new Map(), reads: new Set(), weight: 0, guessed: [] };
      next.push(g);
      // a line whose qty x rate = amount checked out is strong evidence; a patched-up one much less
      const w = it.guessed ? 0.3 : it.uncertain ? 0.25 : 1;
      g.names.set(it.name, (g.names.get(it.name) ?? 0) + w);
      if (it.guessed) g.guessed.push(it.price);
      else g.prices.set(it.price, (g.prices.get(it.price) ?? 0) + w);
      g.qty.set(it.qty, (g.qty.get(it.qty) ?? 0) + 1);
      g.reads.add(ri);
      g.weight += w;
    });
    while (gi < groups.length) next.push(groups[gi++]);
    groups = next;
  }

  // charges: CGST on one read, SGST on another -> keep every charge at least two reads (or the best one) saw
  const chargeKey = (label: string) => label.toUpperCase().replace(/@.*$|[^A-Z]/g, "").replace(/^(C|S|I|UT)?G[S5]T.*/, (m) => m.slice(0, m.indexOf("G") + 3));
  const cgroups = new Map<string, { seen: Set<number>; amounts: Map<number, number>; incl: number; sample: ParsedReceipt["charges"][number] }>();
  reads.forEach((r, ri) =>
    r.charges.forEach((c) => {
      const k = `${c.kind}:${chargeKey(c.label)}`;
      const g = cgroups.get(k) ?? { seen: new Set(), amounts: new Map(), incl: 0, sample: c };
      g.seen.add(ri);
      g.amounts.set(c.amount, (g.amounts.get(c.amount) ?? 0) + 1);
      if (c.included) g.incl++;
      if (r === best) g.sample = c;
      cgroups.set(k, g);
    }),
  );
  const charges = Array.from(cgroups.values())
    .filter((g) => g.seen.size >= 2 || best.charges.includes(g.sample))
    .map((g) => {
      const { included: _i, ...rest } = g.sample;
      return { ...rest, amount: top(g.amounts)[0][0], ...(g.incl * 2 >= g.seen.size ? { included: true } : {}) };
    });
  const notIncl = charges.filter((c) => !c.included);
  const pre = notIncl.filter((c) => c.beforeSubtotal).reduce((a, c) => a + c.amount, 0);
  const post = notIncl.filter((c) => !c.beforeSubtotal).reduce((a, c) => a + c.amount, 0);
  const itemsTarget = r2(best.printedSubtotal !== null ? best.printedSubtotal - pre : printedTotal - pre - post);

  const allPrices = groups.flatMap((g) => (g.prices.size ? [top(g.prices)[0][0]] : [])).sort((a, b) => a - b);
  const medianPrice = allPrices[Math.floor(allPrices.length / 2)] ?? 0;
  const options = groups.map((g) => {
    const voted = top(g.prices).slice(0, 3);
    const total = voted.reduce((a, p) => a + p[1], 0) || 1;
    // alternatives need real support: one clean read, or two shaky ones agreeing
    const prices = voted.filter(([, v], i) => i === 0 || v >= 0.5).map(([p, v]) => ({ p, cost: 1 - v / total, slip: false }));
    // seen once and way pricier than everything else: an address / phone number, not food
    const outlier = g.reads.size < 2 && voted.length > 0 && voted[0][0] > medianPrice * 6;
    return { g, prices, optional: (g.reads.size < 2 && g.weight < 0.5) || outlier, outlier, guessOnly: !voted.length };
  });

  // search: cheapest choice of prices (most-voted, keeping lines) that adds up
  let pick: (number | null)[] | null = null;
  let pickCost = Infinity;
  const choice: (number | null)[] = [];
  let budget = 80000;
  const dfs = (i: number, sum: number, cost: number, slips: number) => {
    if (--budget < 0 || cost >= pickCost) return;
    if (i === options.length) {
      if (Math.abs(sum - itemsTarget) < 1.01) {
        pick = [...choice];
        pickCost = cost;
      }
      return;
    }
    const o = options[i];
    for (const { p, cost: c, slip } of o.prices) {
      if (slip && slips >= 2) continue;
      choice[i] = p;
      dfs(i + 1, sum + p, cost + c, slips + (slip ? 1 : 0));
    }
    if (o.optional || o.guessOnly || !o.prices.length) {
      choice[i] = null;
      dfs(i + 1, sum, cost + (o.guessOnly ? 0.4 : 0.8), slips);
    }
    choice.length = i;
  };
  dfs(0, 0, 0, 0);

  // nothing adds up: take the most-voted price for each line seen at least twice,
  // then an unreadable line can absorb what's missing
  let fromVotes = false;
  if (!pick) {
    fromVotes = true;
    pick = options.map((o) => (o.prices.length && !o.optional ? o.prices[0].p : null));
  }
  const chosen = pick as (number | null)[];
  const shortBy = r2(itemsTarget - chosen.reduce<number>((a, p) => a + (p ?? 0), 0));
  // lines we couldn't price: unreadable ones, or ones only one shaky read saw
  const holes = options.map((o, i) => (chosen[i] === null && !o.outlier ? i : -1)).filter((i) => i >= 0);
  const maxPrice = Math.max(0, ...allPrices.filter((p) => p <= medianPrice * 6));
  // the leftover only goes to the unreadable line if everything else is solid:
  // every price confirmed, and no line with a readable price got dropped
  const allSure = options.every((o, i) => chosen[i] === null || (o.g.prices.get(chosen[i]!) ?? 0) >= 0.5);
  // and the amount has to fit what was read on that line, if anything: "3" can be ₹35 (lost a digit), "95" can't be ₹130
  const fits = (o: (typeof options)[number]) => !o.g.prices.size || Array.from(o.g.prices.keys()).some((p) => p > 0 && String(shortBy).includes(String(p)));
  if (holes.length === 1) chosen[holes[0]] = shortBy > 0 && shortBy <= maxPrice * 1.2 && allSure && fits(options[holes[0]]) ? shortBy : 0;

  const items: ParsedItem[] = [];
  options.forEach((o, i) => {
    const price = chosen[i];
    if (price === null || price === undefined) return;
    const votes = o.g.prices.get(price) ?? 0;
    const allVotes = Array.from(o.g.prices.values()).reduce((a, b) => a + b, 0);
    const shaky = !votes || votes / allVotes < 0.5 || (fromVotes && votes < 1) || (allVotes < 1 && o.g.reads.size < 2);
    items.push({ name: top(o.g.names)[0][0], qty: top(o.g.qty)[0][0], price, ...(shaky ? { uncertain: true } : {}) });
  });

  const itemsTotal = r2(items.reduce((a, i) => a + i.price, 0));
  const computedTotal = r2((best.printedSubtotal ?? itemsTotal + pre) + post);
  // restaurant name: the version most reads roughly agree on, preferring clean letters
  const itemKeys = new Set(items.map((i) => key(i.name)));
  const names = reads.map((r) => r.merchant).filter((n) => n && !itemKeys.has(key(n)) && !groups.some((g) => Array.from(g.names.keys()).some((x) => key(x) === key(n))));
  const merchant =
    names
      .map((n) => ({
        n,
        // agreement with other reads, real-looking words, few stray symbols
        s:
          names.reduce((acc, m) => acc + similar(m, n), 0) -
          n.length * 0.01 +
          (n.match(/\b[A-Za-z]{4,}\b/g)?.length ?? 0) * 0.4 -
          (n.match(/[^A-Za-z &'.-]/g)?.length ?? 0) * 0.5 -
          (n.match(/\b[A-Za-z]{1,2}\b/g)?.length ?? 0) * 0.3,
      }))
      .sort((a, b) => b.s - a.s)[0]?.n ?? best.merchant;
  const merged: ParsedReceipt = {
    ...best,
    merchant,
    items,
    charges,
    taxInclusive: charges.some((c) => c.included),
    itemsTotal,
    printedTotal,
    computedTotal,
    checks: {
      itemsMatchSubtotal: best.printedSubtotal === null ? null : Math.abs(itemsTotal + pre - best.printedSubtotal) < 0.05,
      matchesTotal: Math.abs(computedTotal - printedTotal) < 1.01,
    },
  };
  // never return something worse than the best single read
  if (!merged.checks.matchesTotal && best.checks.matchesTotal && !best.items.some((i) => i.guessed)) return best;
  return merged;
}
