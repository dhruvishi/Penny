"use client";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import AppShell, { PageHeader } from "@/components/AppShell";
import Penny from "@/components/Penny";
import { Button, Card, Chip, Ring, Sheet, SpeechBubble } from "@/components/ui";
import { useNow, useStore } from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { rupees, monthKey } from "@/lib/format";
import type { Quest } from "@/lib/types";

const EMOJIS = ["🗾", "🎧", "🎟️", "💻", "👟", "✈️", "📱", "🎸", "🏝️", "🚗", "🎓", "🐶", "💍", "🎮", "📷", "🛟"];
const COLORS = ["#FF90E8", "#B8F25B", "#8FD3FF", "#C9A7FF", "#FFE066", "#FF9F5A"];

function Celebrate({ quest, onDone }: { quest: Quest | null; onDone: () => void }) {
  return (
    <AnimatePresence>
      {quest && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onDone} className="fixed inset-0 z-[70] flex flex-col items-center justify-center bg-ink/80 p-8 text-center">
          {Array.from({ length: 26 }).map((_, i) => (
            <motion.span
              key={i}
              className="absolute top-0 h-3 w-2 rounded-sm border border-ink"
              style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length] }}
              initial={{ y: -20, rotate: 0 }}
              animate={{ y: "105vh", rotate: 360 + i * 30 }}
              transition={{ duration: 1.6 + (i % 5) * 0.3, delay: (i % 7) * 0.08, ease: "easeIn" }}
            />
          ))}
          <motion.div initial={{ scale: 0.6, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", damping: 10 }} className="brut bg-lime p-6">
            <Penny mood="party" size={170} followPointer={false} />
            <div className="display mt-2 text-4xl">quest complete!</div>
            <div className="mt-2 text-xl font-bold">
              {quest.emoji} {quest.name}
            </div>
            <div className="mt-1 font-semibold opacity-70">{rupees(quest.target)} saved. you actually did it.</div>
          </motion.div>
          <div className="mt-6 text-sm font-bold text-cream opacity-70">tap anywhere</div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export default function QuestsPage() {
  const { quests, addQuest, stash, removeQuest, spends } = useStore();
  const toast = useUI((s) => s.toast);
  const now = useNow();
  const [stashing, setStashing] = useState<Quest | null>(null);
  const [custom, setCustom] = useState("");
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ emoji: "🗾", name: "", target: 0, color: COLORS[0] });
  const [party, setParty] = useState<Quest | null>(null);

  const open = quests.filter((q) => q.saved < q.target);
  const done = quests.filter((q) => q.saved >= q.target);

  // Penny's tip: what skipping 2 delivery orders a week would do
  const tip = useMemo(() => {
    const last = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const orders = spends.filter((s) => s.date.startsWith(last) && /swiggy|zomato|dominos/i.test(s.merchant));
    if (orders.length < 3 || !open.length) return null;
    const avg = orders.reduce((a, s) => a + s.amount, 0) / orders.length;
    const perMonth = avg * 2 * 4.3;
    const q = open[0];
    const months = Math.ceil((q.target - q.saved) / perMonth);
    return { avg, perMonth, q, months };
  }, [spends, open, now]);

  const doStash = (amount: number) => {
    if (!stashing || amount <= 0) return;
    const before = stashing;
    stash(before.id, amount);
    setStashing(null);
    setCustom("");
    if (before.saved + amount >= before.target) setParty({ ...before, saved: before.target });
    else toast(`+${rupees(amount)} to ${before.emoji} ${before.name}. ${Math.round(((before.saved + amount) / before.target) * 100)}% there!`, "party");
  };

  return (
    <AppShell>
      <PageHeader title={<>side quests 🏁</>} sub="max 5. make them count" />

      {tip && (
        <div className="mx-4 mb-5 flex items-end gap-1">
          <Penny mood="thinking" size={84} className="-ml-2 shrink-0" />
          <SpeechBubble className="mb-8 flex-1">
            skip 2 delivery orders a week (~{rupees(tip.avg)} each) and that&apos;s <b>{rupees(tip.perMonth)}/month</b> for {tip.q.emoji} {tip.q.name}. done in ~{tip.months} month{tip.months > 1 ? "s" : ""} 👀
          </SpeechBubble>
        </div>
      )}

      <div className="space-y-4 px-4">
        {open.map((q, i) => (
          <motion.div key={q.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}>
            <Card className="overflow-hidden">
              <div className="flex items-center gap-4 p-4" style={{ background: `${q.color}55` }}>
                <Ring value={q.saved / q.target} color={q.color} size={84} stroke={11}>
                  <span className="text-4xl">{q.emoji}</span>
                </Ring>
                <div className="min-w-0 flex-1">
                  <div className="text-xl font-extrabold leading-tight">{q.name}</div>
                  <div className="display mt-1 text-2xl">
                    {rupees(q.saved)} <span className="text-base opacity-50">/ {rupees(q.target)}</span>
                  </div>
                  <div className="text-sm font-bold opacity-60">{rupees(q.target - q.saved)} to go · {Math.round((q.saved / q.target) * 100)}%</div>
                </div>
              </div>
              <div className="flex border-t-[2.5px] border-ink">
                <button onClick={() => setStashing(q)} className="flex-1 bg-lime py-3 font-extrabold active:brightness-95">
                  + stash money
                </button>
                <button onClick={() => removeQuest(q.id)} className="border-l-[2.5px] border-ink bg-paper px-4 text-sm font-bold opacity-60">
                  drop
                </button>
              </div>
            </Card>
          </motion.div>
        ))}

        {quests.length < 5 ? (
          <button onClick={() => setAdding(true)} className="brut press flex w-full items-center justify-center gap-2 border-dashed bg-transparent py-6 text-lg font-extrabold" style={{ boxShadow: "none" }}>
            + new side quest <span className="opacity-50">({quests.length}/5)</span>
          </button>
        ) : (
          <div className="text-center text-sm font-bold opacity-60">5/5 quests. finish one to start another 💪</div>
        )}

        {done.length > 0 && (
          <section className="pt-3">
            <h2 className="display mb-3 text-2xl">completed 🏆</h2>
            <div className="grid grid-cols-2 gap-3">
              {done.map((q) => (
                <Card key={q.id} className="relative p-3 text-center" onClick={() => removeQuest(q.id)}>
                  <span className="absolute -right-2 -top-3 rotate-12 rounded-md border-2 border-ink bg-lime px-1.5 text-xs font-black">DONE</span>
                  <div className="text-4xl">{q.emoji}</div>
                  <div className="mt-1 font-extrabold leading-tight">{q.name}</div>
                  <div className="text-sm font-bold opacity-60">{rupees(q.target)}</div>
                </Card>
              ))}
            </div>
            <div className="mt-2 text-center text-xs font-semibold opacity-50">tap a completed quest to clear it</div>
          </section>
        )}
      </div>

      <Sheet open={!!stashing} onClose={() => setStashing(null)} title={stashing ? `stash for ${stashing.emoji} ${stashing.name}` : ""}>
        <div className="grid grid-cols-3 gap-2">
          {[100, 500, 1000, 2000, 5000].map((a) => (
            <Button key={a} tone="paper" onClick={() => doStash(a)}>
              +{rupees(a)}
            </Button>
          ))}
          <Button tone="lime" onClick={() => stashing && doStash(stashing.target - stashing.saved)}>
            finish it
          </Button>
        </div>
        <div className="brut mt-3 flex items-center bg-paper pl-4">
          <span className="display text-xl">₹</span>
          <input inputMode="numeric" value={custom} onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))} placeholder="custom" className="h-14 flex-1 bg-transparent px-2 text-xl font-bold outline-none" />
          <button onClick={() => doStash(Number(custom))} className="h-14 border-l-[2.5px] border-ink bg-ink px-5 font-bold text-cream" style={{ borderRadius: "0 14px 14px 0" }}>
            stash
          </button>
        </div>
      </Sheet>

      <Sheet open={adding} onClose={() => setAdding(false)} title="new side quest">
        <div className="space-y-4">
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
            {EMOJIS.map((e) => (
              <button key={e} onClick={() => setDraft({ ...draft, emoji: e })} className={`brut-sm h-12 w-12 shrink-0 text-2xl ${draft.emoji === e ? "bg-lime" : "bg-paper"}`}>
                {e}
              </button>
            ))}
          </div>
          <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="saving for…" className="brut h-14 w-full bg-paper px-4 text-lg font-bold outline-none" />
          <div className="brut flex items-center bg-paper pl-4">
            <span className="display text-xl">₹</span>
            <input
              inputMode="numeric"
              value={draft.target ? draft.target.toLocaleString("en-IN") : ""}
              onChange={(e) => setDraft({ ...draft, target: Number(e.target.value.replace(/\D/g, "")) || 0 })}
              placeholder="target"
              className="h-14 flex-1 bg-transparent px-2 text-lg font-bold outline-none"
            />
          </div>
          <div className="flex gap-2">
            {COLORS.map((c) => (
              <Chip key={c} active={draft.color === c} color={c} onClick={() => setDraft({ ...draft, color: c })}>
                <span className="block h-4 w-4 rounded-full border-2 border-ink" style={{ background: c }} />
              </Chip>
            ))}
          </div>
          <Button
            tone="ink"
            size="lg"
            className="w-full"
            disabled={!draft.name.trim() || draft.target < 100}
            onClick={() => {
              addQuest({ emoji: draft.emoji, name: draft.name.trim(), target: draft.target, color: draft.color });
              setAdding(false);
              setDraft({ emoji: "🗾", name: "", target: 0, color: COLORS[0] });
              toast("new side quest unlocked 🏁 let's get it", "party");
            }}
          >
            start quest
          </Button>
        </div>
      </Sheet>

      <Celebrate quest={party} onDone={() => setParty(null)} />
    </AppShell>
  );
}
