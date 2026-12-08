/** Sanity tests for the split engine. Run: node scripts/test_split.ts */
import { applyInstructions, computeSplit } from "../lib/split.ts";
import type { BillItem, Charge } from "../lib/types.ts";

let fails = 0;
const eq = (name: string, a: unknown, b: unknown) => {
  const ok = JSON.stringify(a) === JSON.stringify(b);
  if (!ok) fails++;
  console.log(`${ok ? "✅" : "❌"} ${name}${ok ? "" : `\n   got ${JSON.stringify(a)}\n   want ${JSON.stringify(b)}`}`);
};

const people = ["You", "Riya", "Kabir", "Aanya"];
const items: BillItem[] = [
  { id: "a", name: "Truffle Fries", price: 380, sharedBy: [] },
  { id: "b", name: "Pesto Pasta", price: 520, sharedBy: [] },
  { id: "c", name: "Margherita Pizza", price: 610, sharedBy: [] },
  { id: "d", name: "Iced Matcha", price: 290, sharedBy: [] },
  { id: "e", name: "Cold Coffee", price: 440, sharedBy: [] },
];
const charges: Charge[] = [
  { id: "1", kind: "service", label: "Service Charge @10%", amount: 224, rate: 10, mode: "proportional" },
  { id: "2", kind: "gst", label: "CGST @2.5%", amount: 61.6, rate: 2.5, mode: "proportional" },
  { id: "3", kind: "gst", label: "SGST @2.5%", amount: 61.6, rate: 2.5, mode: "proportional" },
  { id: "4", kind: "roundoff", label: "Round Off", amount: -0.2, mode: "proportional" },
];

const r = applyInstructions(
  "I had the pasta, Riya and Kabir shared the pizza, Aanya got the matcha, coffee for me and kabir, fries between everyone. Kabir paid",
  people, items, charges,
);
const who = Object.fromEntries(r.items.map((i) => [i.name, i.sharedBy.sort()]));
eq("pasta -> You", who["Pesto Pasta"], ["You"]);
eq("pizza -> Kabir+Riya", who["Margherita Pizza"], ["Kabir", "Riya"]);
eq("matcha -> Aanya", who["Iced Matcha"], ["Aanya"]);
eq("coffee -> Kabir+You", who["Cold Coffee"], ["Kabir", "You"]);
eq("fries -> everyone", who["Truffle Fries"].length, 4);
eq("payer -> Kabir", r.payer, "Kabir");

const s = computeSplit({ people, items: r.items, charges: r.charges, payer: "Kabir" });
const total = Math.round(s.shares.reduce((a, x) => a + x.total, 0) * 100) / 100;
eq("shares add up to bill (2587)", total, 2587);
eq("bill total", s.billTotal, 2587);
// You: pasta 520 + fries 95 + coffee 220 = 835; charges proportional = 835/2240 * 347 = 129.35
eq("your items", s.shares[0].itemsTotal, 835);
eq("your total", s.shares[0].total, 964.35);

const r2 = applyInstructions("tax evenly, everyone except aanya shared everything", people, items, charges);
eq("except aanya", r2.items[0].sharedBy.sort(), ["Kabir", "Riya", "You"]);
eq("tax -> equal", r2.charges.filter((c) => c.kind === "gst").map((c) => c.mode), ["equal", "equal"]);
eq("service stays proportional", r2.charges[0].mode, "proportional");

const r3 = applyInstructions("remove service charge, drinks between riya and me, rest split evenly", people, items, charges);
eq("service removed", r3.charges.some((c) => c.kind === "service"), false);
eq("drinks -> Riya+You", r3.items.find((i) => i.id === "d")!.sharedBy.sort(), ["Riya", "You"]);
eq("rest -> everyone", r3.items.find((i) => i.id === "c")!.sharedBy.length, 4);

const r4 = applyInstructions("kabir didn't have the fries", people, items, charges);
eq("kabir didn't have fries", r4.items[0].sharedBy.sort(), ["Aanya", "Riya", "You"]);

// VAT on liquor only lands on drinkers; "(Food)" GST only on food
import { inferAppliesTo } from "../lib/split.ts";
const barItems: BillItem[] = [
  { id: "f", name: "Peri Peri Fries", price: 260, sharedBy: ["You"] },
  { id: "t", name: "Chicken Tikka", price: 420, sharedBy: ["You", "Kabir", "Riya"] },
  { id: "p", name: "Kingfisher Pint x3", price: 750, sharedBy: ["Kabir", "Riya"] },
  { id: "l", name: "LIIT", price: 550, sharedBy: ["You"] },
];
const barCharges: Charge[] = [
  { id: "v", kind: "vat", label: "VAT 20% (Liquor)", amount: 260, mode: "proportional" },
  { id: "g", kind: "gst", label: "CGST 2.5% (Food)", amount: 17, mode: "proportional" },
].map((c) => ({ ...c, appliesTo: inferAppliesTo(c.kind as Charge["kind"], c.label) })) as Charge[];
const bar = computeSplit({ people: ["You", "Kabir", "Riya", "Aanya"], items: barItems, charges: barCharges });
const vat = (n: string) => bar.shares.find((x) => x.name === n)!.charges.find((c) => c.label.startsWith("VAT"))?.share ?? 0;
eq("VAT: you (LIIT 550/1300)", vat("You"), 110);
eq("VAT: kabir (pints 375/1300)", vat("Kabir"), 75);
eq("VAT: aanya didn't drink", vat("Aanya"), 0);
const gst = (n: string) => bar.shares.find((x) => x.name === n)!.charges.find((c) => c.label.startsWith("CGST"))?.share ?? 0;
eq("food GST: you (fries 260 + tikka 140 of 680)", gst("You"), 10);

// Real bill (Panchami Garden, Bengaluru) + the way people actually type
const pg = ["TEA:35", "PANI PURI:70", "DAHI PURI:80", "MASALA DOSA:95", "COLD COFFEE:80", "BUTTER FRUIT MILKSHAKE:100", "BUTTER MASALA DOSA:115", "RAVA MASALA DOSA:115", "RAVA ONION DOSA:115", "RAVA ONION MASALA DOSA:125", "OREO MILKSHAKE:90", "GHEE PUDI MASALA DOSA:125"].map((x, i) => {
  const [name, price] = x.split(":");
  return { id: `p${i}`, name, price: Number(price), sharedBy: [] } as BillItem;
});
const squad = ["You", "Riya", "Kabir", "Aanya", "Vihaan", "Manav"];
const pr = applyInstructions(
  "i had rava onion masala dosa and oreo milkshake, riya has rava onion dosa and tea, kabir had butter fruit milkshake and ghee pudi masala dosa, ananya has rava masala dosa and cold coffee, vihaan had butter masala dosa and dahi puri, manav had masala dosa and pani puri",
  squad, pg, [],
);
const pw = Object.fromEntries(pr.items.map((i) => [i.name, i.sharedBy.join("+")]));
eq("typed 'ananya' -> Aanya gets cold coffee", pw["COLD COFFEE"], "Aanya");
eq("'rava onion dosa' is only RAVA ONION DOSA", pw["RAVA ONION DOSA"], "Riya");
eq("'rava onion masala dosa' -> You", pw["RAVA ONION MASALA DOSA"], "You");
eq("'masala dosa' -> only MASALA DOSA (Manav)", pw["MASALA DOSA"], "Manav");
eq("ghee pudi masala dosa -> Kabir", pw["GHEE PUDI MASALA DOSA"], "Kabir");
eq("no 'wasn't sure' note", pr.notes.length, 0);
const ps = computeSplit({ people: squad, items: pr.items, charges: [] });
eq("shares add to the bill (1145)", Math.round(ps.shares.reduce((a, x) => a + x.total, 0)), 1145);
eq("you: 125 + 90", ps.shares.find((x) => x.name === "You")!.total, 215);
eq("'the dosa' (vague) still means every dosa", applyInstructions("riya had the dosa", squad, pg, []).items.filter((i) => i.sharedBy.join() === "Riya").length, 6);

console.log(fails ? `\n${fails} failed` : "\nall good 🪙");
process.exit(fails ? 1 : 0);
