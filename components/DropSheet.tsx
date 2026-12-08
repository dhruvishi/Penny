"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Button, Chip, Sheet, Avatar } from "./ui";
import { IconCamera } from "./icons";
import { useUI } from "@/lib/ui-store";
import { useNow, useStore } from "@/lib/store";
import { parseSpend } from "@/lib/parseSpend";
import { CATEGORIES, TAGS } from "@/lib/categories";
import { localIso, rupees } from "@/lib/format";
import { monthStats, moodFor, questImpact } from "@/lib/budget";
import type { CategoryId, Tag } from "@/lib/types";

const EXAMPLES = ["₹250 boba w/ riya", "180 rapido", "1299 myntra fit", "₹460 swiggy biryani", "349 jio recharge"];

export default function DropSheet() {
  const open = useUI((s) => s.dropOpen);
  const close = useUI((s) => s.closeDrop);
  const prefill = useUI((s) => s.dropPrefill);
  const toast = useUI((s) => s.toast);
  const poke = useUI((s) => s.poke);
  const addSpend = useStore((s) => s.addSpend);
  const now = useNow();

  const [text, setText] = useState("");
  const [cat, setCat] = useState<CategoryId | null>(null);
  const [tag, setTag] = useState<Tag | null>(null);
  const [amountOverride, setAmountOverride] = useState<number | null>(null);
  const [scan, setScan] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setText(prefill);
      setCat(null);
      setTag(null);
      setAmountOverride(null);
      setTimeout(() => inputRef.current?.focus(), 250);
    }
  }, [open, prefill]);

  const parsed = useMemo(() => parseSpend(text), [text]);
  const amount = amountOverride ?? parsed.amount;
  const category = cat ?? parsed.category;
  const finalTag = tag ?? parsed.tag;

  const save = () => {
    if (!amount || amount <= 0) return;
    const d = new Date(now);
    const real = new Date();
    d.setHours(real.getHours(), real.getMinutes());
    addSpend({ date: localIso(d), amount, merchant: parsed.merchant, category, tag: finalTag, note: parsed.note, people: parsed.people });

    const st = useStore.getState();
    const stats = monthStats(st.spends, st.profile.budget, now);
    const mood = moodFor(stats.ratio, stats.pace);
    const impact = questImpact(amount, st.quests);
    let msg: string;
    if (stats.ratio >= 1) msg = `logged. we are officially over budget. i'm lying down 🫠`;
    else if (finalTag === "vibes" && impact && impact.pct >= 0.5)
      msg = `${rupees(amount)} = ${impact.pct.toFixed(impact.pct < 10 ? 1 : 0)}% of your ${impact.quest.emoji} ${impact.quest.name}. worth it? (no judgement) (some judgement)`;
    else if (finalTag === "need") msg = `logged ${rupees(amount)}. responsible adult behaviour 🫡`;
    else msg = `logged ${rupees(amount)} on ${parsed.merchant.toLowerCase()}. ${rupees(stats.perDay)}/day left to stay on track`;
    toast(msg, finalTag === "need" ? "happy" : mood);
    poke();
    close();
  };

  const onScan = async (f: File | undefined) => {
    if (!f) return;
    setScan(0);
    try {
      const { readReceipt } = await import("@/lib/ocr");
      const { parsed: r } = await readReceipt(f, (p) => setScan(p));
      const total = r.printedTotal ?? r.computedTotal;
      if (total > 0) {
        setAmountOverride(Math.round(total));
        if (!text.trim()) setText(r.merchant ? r.merchant.toLowerCase().slice(0, 30) : "receipt");
        toast(`found ${rupees(total)} on that receipt ✨ check it looks right`, "happy");
      } else toast("couldn't read a total on that one 😵‍💫 type it in?", "nervous");
    } catch {
      toast("scanner had a moment. type it in instead?", "nervous");
    } finally {
      setScan(null);
    }
  };

  return (
    <Sheet open={open} onClose={close} title={<>drop a spend <span className="inline-block rotate-12">💸</span></>}>
      <div className="brut flex items-center gap-2 bg-paper px-4 py-1">
        <input
          ref={inputRef}
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setAmountOverride(null);
          }}
          onKeyDown={(e) => e.key === "Enter" && save()}
          placeholder="₹180 boba w/ riya"
          className="h-12 flex-1 bg-transparent text-lg font-semibold outline-none placeholder:text-ink/30"
          enterKeyHint="done"
        />
        <button onClick={() => fileRef.current?.click()} className="brut-sm press flex h-9 items-center gap-1 bg-butter px-2.5 text-xs font-bold" aria-label="Scan a receipt">
          <IconCamera /> scan
        </button>
        <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onScan(e.target.files?.[0])} />
      </div>
      {scan !== null && (
        <div className="mt-2 text-sm font-semibold">
          reading your receipt… {Math.round(scan * 100)}%
          <div className="brut-sm mt-1 h-3 overflow-hidden bg-paper" style={{ borderRadius: 99 }}>
            <div className="h-full bg-lime" style={{ width: `${scan * 100}%` }} />
          </div>
        </div>
      )}

      {!text && (
        <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
          {EXAMPLES.map((e) => (
            <Chip key={e} onClick={() => setText(e)}>
              {e}
            </Chip>
          ))}
        </div>
      )}

      {text && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-4 space-y-4">
          <div className="brut flex items-center gap-3 p-3" style={{ background: CATEGORIES[category].color }}>
            <div className="brut-sm flex h-14 w-14 items-center justify-center bg-paper text-3xl">{CATEGORIES[category].emoji}</div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-lg font-extrabold">{parsed.merchant}</div>
              <div className="flex items-center gap-1 text-sm font-semibold opacity-80">
                {parsed.note && <span className="truncate">{parsed.note}</span>}
                {parsed.people.map((p) => (
                  <Avatar key={p} name={p} size={20} />
                ))}
              </div>
            </div>
            <div className="display text-3xl">{amount ? rupees(amount) : "₹?"}</div>
          </div>

          <div>
            <div className="label mb-2 opacity-60">be honest. this was a…</div>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(TAGS) as Tag[]).map((t) => (
                <button
                  key={t}
                  onClick={() => setTag(t)}
                  className={`brut-sm press flex flex-col items-center gap-0.5 py-2.5 ${finalTag === t ? "" : "bg-paper"}`}
                  style={{ background: finalTag === t ? TAGS[t].color : undefined }}
                >
                  <span className="text-xl">{TAGS[t].emoji}</span>
                  <span className="text-sm font-extrabold">{TAGS[t].label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="label mb-2 opacity-60">category</div>
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
              {(Object.keys(CATEGORIES) as CategoryId[]).map((c) => (
                <Chip key={c} active={category === c} color={CATEGORIES[c].color} onClick={() => setCat(c)}>
                  {CATEGORIES[c].emoji} {CATEGORIES[c].label}
                </Chip>
              ))}
            </div>
          </div>

          <Button tone="ink" size="lg" className="w-full" disabled={!amount} onClick={save}>
            drop it {amount ? rupees(amount) : ""}
          </Button>
        </motion.div>
      )}
    </Sheet>
  );
}
