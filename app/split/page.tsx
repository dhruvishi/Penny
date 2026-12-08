"use client";
import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import AppShell, { PageHeader } from "@/components/AppShell";
import Penny from "@/components/Penny";
import { Avatar, Button, Card, Chip, Sheet, SpeechBubble, Sticker } from "@/components/ui";
import { IconBack, IconCamera } from "@/components/icons";
import { useNow, useStore } from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { applyInstructions, computeSplit, inferAppliesTo, nudgeText, upiLink } from "@/lib/split";
import { parseReceiptText, type ParsedReceipt } from "@/lib/receipt";
import { SAMPLE_BILLS } from "@/lib/sampleBills";
import { localIso, relativeDay, rupees, rupeesExact, uid } from "@/lib/format";
import type { BillItem, Charge, ChargeKind, Split } from "@/lib/types";

type DraftItem = BillItem & { check?: boolean };
type Draft = Omit<Split, "items"> & {
  items: DraftItem[];
  printedTotal: number | null;
  /** taxes the bill says are already inside the item prices (shown, never added again) */
  includedTax: { label: string; amount: number }[];
  instructions: string;
  notes: string[];
};

const KIND_STYLE: Record<ChargeKind, { color: string; tag: string }> = {
  gst: { color: "var(--color-sky)", tag: "GST" },
  service: { color: "var(--color-pink)", tag: "service" },
  vat: { color: "var(--color-lilac)", tag: "VAT" },
  packing: { color: "var(--color-butter)", tag: "packing" },
  discount: { color: "var(--color-lime)", tag: "discount" },
  roundoff: { color: "var(--color-paper)", tag: "round off" },
  tip: { color: "var(--color-tangerine)", tag: "tip" },
  other: { color: "var(--color-paper)", tag: "extra" },
};

const r2 = (n: number) => Math.round(n * 100) / 100;

function draftFromReceipt(r: ParsedReceipt, title: string): Draft {
  return {
    id: uid(),
    title: title || r.merchant || "new bill",
    date: "",
    people: ["You"],
    items: r.items.map((i) => ({ id: uid(), name: i.qty > 1 ? `${i.name} ×${i.qty}` : i.name, price: i.price, sharedBy: [], check: i.uncertain || undefined })),
    charges: r.charges.filter((c) => !c.included).map((c) => ({ id: uid(), kind: c.kind, label: c.label, amount: c.amount, rate: c.rate, mode: c.kind === "tip" ? "equal" : "proportional", appliesTo: inferAppliesTo(c.kind, c.label) })),
    payer: "You",
    settled: [],
    printedTotal: r.printedTotal,
    includedTax: r.charges.filter((c) => c.included).map((c) => ({ label: c.label, amount: c.amount })),
    instructions: "",
    notes: [],
  };
}

// ---------------------------------------------------------------------------
// Step 1: the bill
// ---------------------------------------------------------------------------
function BillStep({ d, set }: { d: Draft; set: (d: Draft) => void }) {
  const itemsTotal = r2(d.items.reduce((a, i) => a + i.price, 0));
  const billTotal = r2(itemsTotal + d.charges.reduce((a, c) => a + c.amount, 0));
  const diff = d.printedTotal !== null ? r2(d.printedTotal - billTotal) : null;

  // editing a line means you've checked it
  const upd = (id: string, p: Partial<DraftItem>) => set({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...p, check: false } : i)) });
  const toCheck = d.items.filter((i) => i.check).length;
  const included = r2(d.includedTax.reduce((a, t) => a + t.amount, 0));
  const updC = (id: string, p: Partial<Charge>) => set({ ...d, charges: d.charges.map((c) => (c.id === id ? { ...c, ...p } : c)) });

  const addCharge = (kind: ChargeKind) => {
    const service = d.charges.filter((c) => c.kind === "service").reduce((a, c) => a + c.amount, 0);
    const disc = d.charges.filter((c) => c.kind === "discount").reduce((a, c) => a + c.amount, 0);
    const pack = d.charges.filter((c) => c.kind === "packing").reduce((a, c) => a + c.amount, 0);
    const base = itemsTotal + disc;
    let add: Charge[] = [];
    if (kind === "gst") {
      // restaurant GST: 5% split as CGST 2.5% + SGST 2.5%, charged on food + service + packing
      const g = r2((base + service + pack) * 0.025);
      add = [
        { id: uid(), kind: "gst", label: "CGST @2.5%", rate: 2.5, amount: g, mode: "proportional" },
        { id: uid(), kind: "gst", label: "SGST @2.5%", rate: 2.5, amount: g, mode: "proportional" },
      ];
    } else if (kind === "service") add = [{ id: uid(), kind, label: "Service Charge @10%", rate: 10, amount: r2(base * 0.1), mode: "proportional" }];
    else if (kind === "packing") add = [{ id: uid(), kind, label: "Packing Charges", amount: 40, mode: "proportional" }];
    else if (kind === "discount") add = [{ id: uid(), kind, label: "Discount", amount: -100, mode: "proportional" }];
    else if (kind === "tip") add = [{ id: uid(), kind, label: "Tip", amount: 100, mode: "equal" }];
    set({ ...d, charges: [...d.charges, ...add] });
  };

  return (
    <div className="space-y-5">
      <input
        value={d.title}
        onChange={(e) => set({ ...d, title: e.target.value })}
        className="display w-full bg-transparent text-3xl outline-none"
        placeholder="name this bill"
      />

      {diff !== null && (
        <div className={`brut-sm flex items-center gap-2 px-3 py-2 text-sm font-bold ${Math.abs(diff) < 1.01 ? "bg-lime" : "bg-butter"}`}>
          {Math.abs(diff) < 1.01 ? (
            <>✅ adds up to the printed total ({rupeesExact(d.printedTotal!)})</>
          ) : (
            <>
              🧐 the bill says {rupeesExact(d.printedTotal!)} but these lines add to {rupeesExact(billTotal)} ({diff! > 0 ? `${rupeesExact(diff!)} missing` : `${rupeesExact(-diff!)} extra`}). a line was probably misread or skipped. check the prices or add the missing item
            </>
          )}
        </div>
      )}

      {diff === null && d.items.length > 0 && (
        <label className="brut-sm block bg-butter px-3 py-2 text-sm font-bold">
          🧐 couldn&apos;t spot the total on the bill. what does it say at the bottom? Penny will check everything adds up
          <span className="mt-2 flex items-center gap-1 rounded-lg border-2 border-ink bg-paper px-2">
            <span className="opacity-50">₹</span>
            <input
              inputMode="decimal"
              placeholder="grand total"
              onBlur={(e) => {
                const v = Number(e.target.value.replace(/[^\d.]/g, ""));
                if (v > 0) set({ ...d, printedTotal: v });
              }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              className="h-10 w-full bg-transparent font-extrabold outline-none placeholder:font-semibold placeholder:text-ink/35"
            />
          </span>
        </label>
      )}

      {included > 0 && (
        <div className="brut-sm bg-sky px-3 py-2 text-sm font-bold">
          🧾 prices already include {d.includedTax.map((t) => t.label.replace(/\s*@.*$/, "")).join(" + ")} ({rupeesExact(included)}), so nothing extra gets added
        </div>
      )}

      {toCheck > 0 && (
        <div className="brut-sm bg-pink px-3 py-2 text-sm font-bold">
          👀 {toCheck} {toCheck === 1 ? "line was" : "lines were"} hard to read (smudged print, tilted photo). give the pink {toCheck === 1 ? "one" : "ones"} a quick look{d.items.some((i) => i.check && !i.price) ? " and type in any missing prices" : ""}
        </div>
      )}

      <section>
        <div className="label mb-2 opacity-60">items · {rupeesExact(itemsTotal)}</div>
        <Card className="divide-y-2 divide-dashed divide-ink/15 px-3">
          {d.items.map((it) => (
            <div key={it.id} className={`-mx-3 flex items-center gap-2 px-3 py-2 ${it.check ? "bg-pink/40" : ""}`}>
              {it.check && (
                <button aria-label="looks right" title="looks right" onClick={() => upd(it.id, {})} className="shrink-0 rounded-md border-[1.5px] border-ink bg-paper px-1 text-[11px] font-black uppercase">
                  check
                </button>
              )}
              <input value={it.name} onChange={(e) => upd(it.id, { name: e.target.value })} className="min-w-0 flex-1 bg-transparent font-bold outline-none" />
              <span className="font-bold opacity-50">₹</span>
              <input
                inputMode="decimal"
                value={it.price || ""}
                placeholder={it.check ? "?" : "0"}
                onChange={(e) => upd(it.id, { price: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })}
                className="w-20 bg-transparent text-right font-extrabold tabular-nums outline-none"
              />
              <button aria-label="remove item" onClick={() => set({ ...d, items: d.items.filter((x) => x.id !== it.id) })} className="px-1 text-lg font-black opacity-40">
                ×
              </button>
            </div>
          ))}
          <button onClick={() => set({ ...d, items: [...d.items, { id: uid(), name: "new item", price: 0, sharedBy: [] }] })} className="w-full py-2.5 text-left font-bold opacity-60">
            + add item
          </button>
        </Card>
      </section>

      <section>
        <div className="label mb-2 opacity-60">taxes & charges</div>
        <Card className="divide-y-2 divide-dashed divide-ink/15 px-3">
          {d.charges.map((c) => (
            <div key={c.id} className="py-2">
              <div className="flex items-center gap-2">
                <span className="rounded-md border-[1.5px] border-ink px-1.5 text-[11px] font-black uppercase" style={{ background: KIND_STYLE[c.kind].color }}>
                  {KIND_STYLE[c.kind].tag}
                </span>
                <input value={c.label} onChange={(e) => updC(c.id, { label: e.target.value })} className="min-w-0 flex-1 bg-transparent font-semibold outline-none" />
                <input
                  inputMode="decimal"
                  value={c.amount}
                  onChange={(e) => updC(c.id, { amount: Number(e.target.value.replace(/[^\d.-]/g, "")) || 0 })}
                  className="w-20 bg-transparent text-right font-extrabold tabular-nums outline-none"
                />
                <button aria-label="remove charge" onClick={() => set({ ...d, charges: d.charges.filter((x) => x.id !== c.id) })} className="px-1 text-lg font-black opacity-40">
                  ×
                </button>
              </div>
              {c.kind === "service" && (
                <div className="mt-1 text-xs font-semibold opacity-70">
                  💅 psst: service charge is optional in India (CCPA guidelines, 2022). you can ask them to take it off.
                </div>
              )}
            </div>
          ))}
          {!d.charges.length && (
            <div className="py-3 text-sm font-semibold opacity-50">{included > 0 ? "nothing on top: tax is already in the prices ✨" : "no taxes found. add some below if the bill had them"}</div>
          )}
        </Card>
        <div className="no-scrollbar -mx-5 mt-2 flex gap-2 overflow-x-auto px-5 pb-1">
          <Chip onClick={() => addCharge("gst")}>+ GST 5%</Chip>
          <Chip onClick={() => addCharge("service")}>+ service 10%</Chip>
          <Chip onClick={() => addCharge("packing")}>+ packing</Chip>
          <Chip onClick={() => addCharge("discount")}>+ discount</Chip>
          <Chip onClick={() => addCharge("tip")}>+ tip</Chip>
        </div>
      </section>

      <div className="brut flex items-center justify-between bg-ink px-4 py-3 text-cream">
        <span className="font-bold">bill total</span>
        <span className="display text-2xl">{rupeesExact(billTotal)}</span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 2: squad + describe
// ---------------------------------------------------------------------------
function SquadStep({ d, set }: { d: Draft; set: (d: Draft) => void }) {
  const friends = useStore((s) => s.friends);
  const [name, setName] = useState("");
  const toggle = (p: string) => set({ ...d, people: d.people.includes(p) ? d.people.filter((x) => x !== p) : [...d.people, p] });
  const add = () => {
    const n = name.trim().replace(/^\w/, (c) => c.toUpperCase());
    if (n && !d.people.includes(n) && n.toLowerCase() !== "you") set({ ...d, people: [...d.people, n] });
    setName("");
  };
  const pool = Array.from(new Set([...friends, ...d.people.filter((p) => p !== "You")]));
  const examples = [
    `I had the ${d.items[1]?.name.toLowerCase().split(" ").slice(-1)[0] ?? "pasta"}, ${d.people[1] ?? "Riya"} and ${d.people[2] ?? "Kabir"} shared the ${d.items[2]?.name.toLowerCase().split(" ").slice(-1)[0] ?? "pizza"}, rest split evenly`,
    "drinks between everyone, tax evenly",
    "everyone except the last person, remove service charge",
  ];

  return (
    <div className="space-y-6">
      <section>
        <div className="display mb-3 text-2xl">who was there?</div>
        <div className="flex flex-wrap gap-2">
          <Chip active color="#FFD43B">
            <Avatar name="You" size={22} /> you
          </Chip>
          {pool.map((p) => (
            <Chip key={p} active={d.people.includes(p)} color="var(--color-lime)" onClick={() => toggle(p)}>
              <Avatar name={p} size={22} /> {p}
            </Chip>
          ))}
        </div>
        <div className="brut-sm mt-3 flex items-center bg-paper pl-3">
          <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} placeholder="add a friend" className="h-11 flex-1 bg-transparent font-semibold outline-none" />
          <button onClick={add} className="h-11 border-l-2 border-ink bg-lime px-4 font-bold" style={{ borderRadius: "0 10px 10px 0" }}>
            add
          </button>
        </div>
      </section>

      <section>
        <div className="display mb-1 text-2xl">how do we split it?</div>
        <div className="mb-3 text-sm font-semibold opacity-60">type it like you&apos;d text the group chat. or leave it empty to split everything evenly</div>
        <textarea
          value={d.instructions}
          onChange={(e) => set({ ...d, instructions: e.target.value })}
          rows={4}
          placeholder="I had the pasta, Riya and Kabir shared the pizza, drinks between everyone, tax evenly"
          className="brut w-full resize-none bg-paper p-4 text-[17px] font-semibold leading-snug outline-none placeholder:text-ink/30"
        />
        <div className="mt-2 flex flex-col items-start gap-2">
          {examples.map((e) => (
            <Chip key={e} onClick={() => set({ ...d, instructions: e })} className="max-w-full whitespace-normal text-left">
              {e}
            </Chip>
          ))}
        </div>
      </section>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Step 3 / saved: results
// ---------------------------------------------------------------------------
function Results({ d, set, saved, onFixBill }: { d: Draft | Split; set?: (d: Draft) => void; saved?: boolean; onFixBill?: () => void }) {
  const { profile, toggleSettled, setProfile } = useStore();
  const toast = useUI((s) => s.toast);
  const { shares, billTotal } = useMemo(() => computeSplit(d), [d]);
  const [open, setOpen] = useState<string | null>(null);
  const [upiOpen, setUpiOpen] = useState(false);
  const [upi, setUpi] = useState(profile.upiId);
  const editable = !!set;

  const toggleItem = (id: string, p: string) => {
    if (!set) return;
    set({
      ...(d as Draft),
      items: d.items.map((i) => {
        if (i.id !== id) return i;
        const cur = i.sharedBy.length ? i.sharedBy : d.people;
        const next = cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p];
        return { ...i, sharedBy: next.length ? next : cur };
      }),
    });
  };

  const request = (name: string, amount: number) => {
    if (!profile.upiId) {
      setUpiOpen(true);
      return;
    }
    const link = upiLink({ upiId: profile.upiId, payeeName: profile.name || "Penny user", amount, note: d.title });
    const msg = `${nudgeText(name, rupeesExact(amount), d.title)}\n\npay here: ${link}\nUPI ID: ${profile.upiId}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank");
  };

  const printed = "printedTotal" in d ? d.printedTotal : null;
  const gap = printed !== null ? r2(printed - billTotal) : 0;

  return (
    <div className="space-y-5">
      {Math.abs(gap) >= 1.01 && (
        <div className="brut-sm bg-tangerine px-3 py-2.5 text-sm font-bold">
          ⚠️ heads up: these shares add up to {rupeesExact(billTotal)} but the bill says {rupeesExact(printed!)}. {gap > 0 ? `${rupeesExact(gap)} isn't on anyone's card yet` : `that's ${rupeesExact(-gap)} too much`}.
          {onFixBill && (
            <button onClick={onFixBill} className="mt-2 block rounded-lg border-2 border-ink bg-paper px-3 py-1 font-extrabold">
              fix the bill →
            </button>
          )}
        </div>
      )}
      {"notes" in d && d.notes.length > 0 && (
        <div className="flex items-end gap-1">
          <Penny mood="thinking" size={70} followPointer={false} className="-ml-2 shrink-0" />
          <SpeechBubble className="mb-6 flex-1">{d.notes.join(" ")}</SpeechBubble>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        {shares.map((s, k) => {
          const paid = d.payer === s.name || d.settled.includes(s.name);
          return (
            <motion.div
              key={s.name}
              initial={{ opacity: 0, y: 14, rotate: k % 2 ? 2 : -2 }}
              animate={{ opacity: 1, y: 0, rotate: k % 2 ? 1 : -1 }}
              transition={{ delay: k * 0.07, type: "spring", damping: 16 }}
              className="brut relative cursor-pointer p-3"
              style={{ background: s.name === "You" ? "#FFD43B" : paid ? "var(--color-paper)" : "var(--color-lime)" }}
              onClick={() => setOpen(s.name)}
            >
              {paid && d.payer !== s.name && <span className="absolute -right-2 -top-3 rotate-12 rounded-md border-2 border-ink bg-paper px-1.5 text-xs font-black">PAID ✓</span>}
              {d.payer === s.name && <span className="absolute -right-2 -top-3 rotate-6 rounded-md border-2 border-ink bg-pink px-1.5 text-xs font-black">PAID THE BILL</span>}
              <div className="flex items-center gap-2">
                <Avatar name={s.name} size={30} />
                <span className="truncate font-extrabold">{s.name === "You" ? "you" : s.name}</span>
              </div>
              <div className="display mt-2 text-[26px]">{rupeesExact(s.total)}</div>
              <div className="text-xs font-semibold opacity-70">
                {rupeesExact(s.itemsTotal)} food + {rupeesExact(s.chargesTotal)} tax/charges
              </div>
            </motion.div>
          );
        })}
      </div>
      <div className="text-center text-sm font-bold opacity-60">total {rupeesExact(billTotal)} · tap a card for the breakdown</div>

      {/* who pays who */}
      <Card className="p-4">
        <div className="label mb-2 opacity-60">who paid the bill?</div>
        <div className="flex flex-wrap gap-2">
          {d.people.map((p) => (
            <Chip key={p} active={d.payer === p} color="var(--color-pink)" onClick={() => editable && set!({ ...(d as Draft), payer: p })}>
              <Avatar name={p} size={20} /> {p === "You" ? "me" : p}
            </Chip>
          ))}
        </div>
        <div className="mt-4 space-y-2">
          {shares
            .filter((s) => s.name !== d.payer)
            .map((s) => {
              const settled = d.settled.includes(s.name);
              return (
                <div key={s.name} className="flex items-center gap-2">
                  <Avatar name={s.name} size={28} />
                  <div className={`flex-1 text-sm font-bold ${settled ? "line-through opacity-40" : ""}`}>
                    {s.name === "You" ? "you owe" : `${s.name} owes`} {d.payer === "You" ? "you" : d.payer} {rupeesExact(s.total)}
                  </div>
                  {saved && d.payer === "You" && !settled && (
                    <Button tone="lime" size="sm" onClick={() => request(s.name, s.total)}>
                      nudge 💬
                    </Button>
                  )}
                  {saved && (
                    <Button tone={settled ? "paper" : "ink"} size="sm" onClick={() => toggleSettled(d.id, s.name)}>
                      {settled ? "undo" : "paid ✓"}
                    </Button>
                  )}
                </div>
              );
            })}
        </div>
      </Card>

      {/* item assignment (tap to fix) */}
      <section>
        <div className="label mb-2 opacity-60">{editable ? "who had what · tap faces to fix" : "who had what"}</div>
        <Card className="divide-y-2 divide-dashed divide-ink/15 px-3">
          {d.items.map((it) => {
            const by = it.sharedBy.length ? it.sharedBy : d.people;
            return (
              <div key={it.id} className="py-2.5">
                <div className="flex justify-between font-bold">
                  <span className="truncate">{it.name}</span>
                  <span className="tabular-nums">{rupeesExact(it.price)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {d.people.map((p) => (
                    <button key={p} disabled={!editable} onClick={() => toggleItem(it.id, p)} className={`transition ${by.includes(p) ? "" : "opacity-25 grayscale"}`}>
                      <Avatar name={p} size={28} />
                    </button>
                  ))}
                  {by.length > 1 && <span className="self-center text-xs font-bold opacity-50">÷{by.length}</span>}
                </div>
              </div>
            );
          })}
        </Card>
      </section>

      <section>
        <div className="label mb-2 opacity-60">taxes & charges · how they&apos;re shared</div>
        <Card className="divide-y-2 divide-dashed divide-ink/15 px-3">
          {d.charges.map((c) => (
            <div key={c.id} className="flex items-center gap-2 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{c.label}</span>
                {c.appliesTo === "alcohol" && c.mode !== "equal" && <span className="text-xs font-bold opacity-60">🍺 only on whoever drank</span>}
                {c.appliesTo === "food" && c.mode !== "equal" && <span className="text-xs font-bold opacity-60">🍽️ only on food</span>}
              </span>
              <span className="text-sm font-extrabold tabular-nums">{rupeesExact(c.amount)}</span>
              <button
                disabled={!editable}
                onClick={() => set!({ ...(d as Draft), charges: d.charges.map((x) => (x.id === c.id ? { ...x, mode: x.mode === "equal" ? "proportional" : "equal" } : x)) })}
                className="brut-sm press w-[92px] bg-paper py-1 text-xs font-bold"
                style={{ background: c.mode === "equal" ? "var(--color-butter)" : "var(--color-sky)" }}
              >
                {c.mode === "equal" ? "evenly" : "by order"}
              </button>
            </div>
          ))}
          {!d.charges.length && <div className="py-3 text-sm font-semibold opacity-50">no taxes on this one</div>}
        </Card>
        <div className="mt-1.5 text-xs font-semibold opacity-60">“by order” = GST & service follow what each person ordered. VAT (alcohol) only lands on whoever drank. fairest for % charges.</div>
      </section>

      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open &&
          (() => {
            const s = shares.find((x) => x.name === open)!;
            return (
              <div>
                <div className="flex items-center gap-3">
                  <Avatar name={s.name} size={48} />
                  <div>
                    <div className="display text-2xl">{s.name === "You" ? "your share" : `${s.name}'s share`}</div>
                    <div className="font-semibold opacity-60">{d.title}</div>
                  </div>
                </div>
                <div className="mt-4 space-y-1.5 font-semibold">
                  {s.items.map((i, k) => (
                    <div key={k} className="flex justify-between">
                      <span>
                        {i.name} {i.with > 1 && <span className="opacity-50">(÷{i.with})</span>}
                      </span>
                      <span className="tabular-nums">{rupeesExact(i.share)}</span>
                    </div>
                  ))}
                  <div className="my-2 border-t-2 border-dashed border-ink/20" />
                  {s.charges.map((c, k) => (
                    <div key={k} className="flex justify-between text-sm opacity-80">
                      <span>{c.label}</span>
                      <span className="tabular-nums">{rupeesExact(c.share)}</span>
                    </div>
                  ))}
                </div>
                <div className="brut mt-4 flex items-center justify-between bg-lime px-4 py-3">
                  <span className="font-bold">total</span>
                  <span className="display text-3xl">{rupeesExact(s.total)}</span>
                </div>
              </div>
            );
          })()}
      </Sheet>

      <Sheet open={upiOpen} onClose={() => setUpiOpen(false)} title="add your UPI ID">
        <p className="mb-3 font-semibold opacity-70">so friends can pay you straight from the message. stays on your phone.</p>
        <input value={upi} onChange={(e) => setUpi(e.target.value.trim())} placeholder="yourname@okaxis" className="brut h-14 w-full bg-paper px-4 text-lg font-bold outline-none" />
        <Button
          tone="ink"
          size="lg"
          className="mt-4 w-full"
          disabled={!/^[\w.-]{2,}@[a-z]{2,}$/i.test(upi)}
          onClick={() => {
            setProfile({ upiId: upi });
            setUpiOpen(false);
            toast("saved! now hit nudge again 💬", "happy");
          }}
        >
          save
        </Button>
      </Sheet>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
function SplitList({ onNew, onOpen }: { onNew: (d: Draft) => void; onOpen: (id: string) => void }) {
  const splits = useStore((s) => s.splits);
  const now = useNow();
  const fileRef = useRef<HTMLInputElement>(null);
  const [scan, setScan] = useState<number | null>(null);
  const [stage, setStage] = useState("reading your bill");
  const [samples, setSamples] = useState(false);
  const toast = useUI((s) => s.toast);

  const onFile = async (f?: File) => {
    if (!f) return;
    setScan(0);
    setStage("reading your bill");
    try {
      const { readReceipt } = await import("@/lib/ocr");
      const { parsed } = await readReceipt(f, (p, s) => {
        setScan(p);
        if (s) setStage(s);
      });
      if (!parsed.items.length) toast("couldn't make out the items 😵‍💫 add them by hand?", "nervous");
      onNew(draftFromReceipt(parsed, ""));
    } catch {
      toast("scanner had a moment. try again or type it in", "nervous");
    } finally {
      setScan(null);
    }
  };

  return (
    <>
      <PageHeader title={<>split it 🧾</>} sub="bills, minus the maths" />
      <div className="px-4">
        <div className="brut relative overflow-hidden bg-pink p-4">
          <div className="dots absolute inset-0 opacity-60" />
          <div className="relative flex items-end">
            <div className="flex-1">
              <div className="display text-[28px]">snap the bill.</div>
              <div className="display text-[28px]">say who had what.</div>
              <div className="mt-1 font-semibold">GST, service charge & round off sorted ✨</div>
            </div>
            <Penny mood="happy" size={92} className="-mb-2 -mr-1 shrink-0" />
          </div>
          <div className="relative mt-4 grid grid-cols-2 gap-2">
            <Button tone="ink" onClick={() => fileRef.current?.click()}>
              <IconCamera /> scan bill
            </Button>
            <Button tone="paper" onClick={() => onNew(draftFromReceipt(parseReceiptText(""), "new bill"))}>
              ✍️ type it
            </Button>
          </div>
          <button onClick={() => setSamples(true)} className="relative mt-3 text-sm font-bold underline decoration-2 underline-offset-4">
            no bill on you? try a sample →
          </button>
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
        </div>
      </div>

      <section className="mt-7 px-4">
        <h2 className="display mb-3 text-2xl">your splits</h2>
        {!splits.length && <Card className="p-5 text-center font-semibold">no splits yet. your first one&apos;s on the house 🪙</Card>}
        <div className="space-y-3">
          {splits.map((s) => {
            const { shares, billTotal } = computeSplit(s);
            const pending = shares.filter((x) => x.name !== s.payer && !s.settled.includes(x.name));
            const owedToYou = s.payer === "You" ? pending.reduce((a, x) => a + x.total, 0) : 0;
            return (
              <Card key={s.id} onClick={() => onOpen(s.id)} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="truncate text-lg font-extrabold">{s.title}</div>
                    <div className="text-sm font-semibold opacity-60">
                      {relativeDay(s.date, now)} · {rupees(billTotal)} · {s.people.length} people
                    </div>
                  </div>
                  {pending.length ? (
                    <Sticker color={owedToYou ? "var(--color-lime)" : "var(--color-butter)"} rotate={3}>
                      {owedToYou ? `+${rupees(owedToYou)} owed` : "pending"}
                    </Sticker>
                  ) : (
                    <Sticker color="var(--color-paper)" rotate={3}>settled ✓</Sticker>
                  )}
                </div>
                <div className="mt-3 flex -space-x-1.5">
                  {s.people.map((p) => (
                    <span key={p} className={s.payer === p || s.settled.includes(p) ? "" : "opacity-100"}>
                      <Avatar name={p} size={30} />
                    </span>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <Sheet open={samples} onClose={() => setSamples(false)} title="pick a sample bill">
        <div className="space-y-2">
          {SAMPLE_BILLS.map((b) => (
            <Card
              key={b.name}
              className="flex items-center gap-3 p-3"
              onClick={() => {
                setSamples(false);
                onNew(draftFromReceipt(parseReceiptText(b.text), ""));
              }}
            >
              <span className="text-3xl">{b.emoji}</span>
              <span className="font-extrabold">{b.name}</span>
            </Card>
          ))}
        </div>
      </Sheet>

      <AnimatePresence>
        {scan !== null && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-cream/95">
            <Penny mood="thinking" size={150} />
            <div className="display text-2xl">{stage}…</div>
            <div className="brut-sm h-5 w-56 overflow-hidden bg-paper" style={{ borderRadius: 99 }}>
              <div className="h-full bg-lime transition-all" style={{ width: `${Math.round(scan * 100)}%` }} />
            </div>
            <div className="text-sm font-semibold opacity-60">all on your phone. nothing gets uploaded</div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function SplitPage() {
  const [view, setView] = useState<{ kind: "list" } | { kind: "new"; step: 1 | 2 | 3 } | { kind: "detail"; id: string }>({ kind: "list" });
  const [draft, setDraft] = useState<Draft | null>(null);
  const { splits, saveSplit, removeSplit, addSpend } = useStore();
  const now = useNow();
  const toast = useUI((s) => s.toast);

  const startNew = (d: Draft) => {
    setDraft(d);
    setView({ kind: "new", step: 1 });
    window.scrollTo({ top: 0 });
  };

  const goSplit = () => {
    if (!draft) return;
    const r = applyInstructions(draft.instructions, draft.people, draft.items.map((i) => ({ ...i, sharedBy: [] })), draft.charges);
    setDraft({ ...draft, items: r.items, charges: r.charges, payer: r.payer ?? draft.payer, notes: r.notes });
    setView({ kind: "new", step: 3 });
    window.scrollTo({ top: 0 });
  };

  const save = () => {
    if (!draft) return;
    const { printedTotal: _p, includedTax: _t, instructions: _i, notes: _n, ...rest } = draft;
    const split: Split = { ...rest, items: rest.items.map(({ check: _c, ...i }) => i) };
    const s: Split = { ...split, date: localIso(new Date(now.getFullYear(), now.getMonth(), now.getDate(), new Date().getHours(), new Date().getMinutes())) };
    saveSplit(s);
    const mine = computeSplit(s).shares.find((x) => x.name === "You");
    if (mine && mine.total > 0)
      addSpend({ date: s.date, amount: Math.round(mine.total), merchant: s.title, category: "food", tag: "want", note: "split", people: s.people.filter((p) => p !== "You") });
    toast(s.payer === "You" ? "saved! nudge your friends when you're ready 💸" : `saved! you owe ${s.payer} ${rupeesExact(mine?.total ?? 0)}`, "party");
    setView({ kind: "detail", id: s.id });
    setDraft(null);
  };

  const back = () => {
    if (view.kind === "new" && view.step > 1) setView({ kind: "new", step: (view.step - 1) as 1 | 2 });
    else setView({ kind: "list" });
  };

  const detail = view.kind === "detail" ? splits.find((s) => s.id === view.id) : null;

  return (
    <AppShell nav={view.kind !== "new"}>
      {view.kind === "list" && <SplitList onNew={startNew} onOpen={(id) => setView({ kind: "detail", id })} />}

      {view.kind !== "list" && (
        <div className="px-5 pt-5">
          <div className="mb-4 flex items-center justify-between">
            <button onClick={back} className="brut-sm press flex h-10 w-10 items-center justify-center bg-paper" aria-label="Back">
              <IconBack />
            </button>
            {view.kind === "new" && (
              <div className="flex gap-1.5">
                {[1, 2, 3].map((k) => (
                  <span key={k} className="h-2.5 rounded-full border-2 border-ink transition-all" style={{ width: k === view.step ? 28 : 10, background: k <= view.step ? "var(--color-pink)" : "transparent" }} />
                ))}
              </div>
            )}
            {detail && (
              <button
                className="text-sm font-bold opacity-50"
                onClick={() => {
                  removeSplit(detail.id);
                  setView({ kind: "list" });
                }}
              >
                delete
              </button>
            )}
          </div>

          {view.kind === "new" && draft && (
            <>
              {view.step === 1 && <BillStep d={draft} set={setDraft} />}
              {view.step === 2 && <SquadStep d={draft} set={setDraft} />}
              {view.step === 3 && (
                <>
                  <div className="display mb-4 text-3xl">{draft.title}</div>
                  <Results d={draft} set={setDraft} onFixBill={() => setView({ kind: "new", step: 1 })} />
                </>
              )}
              <div className="sticky bottom-0 z-30 -mx-5 mt-6 bg-gradient-to-t from-cream via-cream to-transparent px-5 pb-5 pt-6">
                {view.step === 1 && (
                  <Button tone="ink" size="lg" className="w-full" disabled={!draft.items.length} onClick={() => setView({ kind: "new", step: 2 })}>
                    next: who was there →
                  </Button>
                )}
                {view.step === 2 && (
                  <Button tone="ink" size="lg" className="w-full" disabled={draft.people.length < 2} onClick={goSplit}>
                    split it ✨
                  </Button>
                )}
                {view.step === 3 && (
                  <Button tone="lime" size="lg" className="w-full" onClick={save}>
                    looks right, save it 💾
                  </Button>
                )}
              </div>
            </>
          )}

          {detail && (
            <>
              <div className="display mb-1 text-3xl">{detail.title}</div>
              <div className="mb-5 font-semibold opacity-60">{relativeDay(detail.date, now)}</div>
              <Results d={detail} saved />
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
