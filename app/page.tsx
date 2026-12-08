"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import AppShell from "@/components/AppShell";
import Penny from "@/components/Penny";
import { Avatar, Card, CountUp, Meter, Ring, Sheet, SpeechBubble, Sticker, Button } from "@/components/ui";
import { useNow, useStore } from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { MOOD_COPY, monthStats, moodFor } from "@/lib/budget";
import { CATEGORIES, TAGS } from "@/lib/categories";
import { monthKey, monthName, relativeDay, rupees } from "@/lib/format";
import { computeSplit } from "@/lib/split";
import type { Mood, Spend } from "@/lib/types";

const MOOD_BG: Record<Mood, string> = {
  happy: "var(--color-lime)",
  chill: "var(--color-sky)",
  nervous: "var(--color-butter)",
  shook: "var(--color-tangerine)",
  broke: "var(--color-pink)",
  party: "var(--color-lime)",
  thinking: "var(--color-lilac)",
};

function Hero() {
  const { profile, spends } = useStore();
  const now = useNow();
  const boing = useUI((s) => s.boing);
  const st = monthStats(spends, profile.budget, now);
  const mood = moodFor(st.ratio, st.pace);
  const [line, setLine] = useState(0);
  const copy = MOOD_COPY[mood];

  return (
    <div className="brut relative mx-4 overflow-hidden p-4 pb-5" style={{ background: MOOD_BG[mood] }}>
      <div className="dots absolute inset-0 opacity-60" />
      <div className="relative flex items-end gap-1">
        <Penny mood={mood} size={128} bounce={boing} className="-mb-1 -ml-3 shrink-0" onClick={() => setLine((l) => l + 1)} />
        <AnimatePresence mode="wait">
          <motion.div key={line + mood} initial={{ opacity: 0, scale: 0.9, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0 }} className="mb-12 flex-1">
            <SpeechBubble>{copy[line % copy.length]}</SpeechBubble>
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="relative mt-2">
        <div className="label opacity-70">left for {monthName(st.key).toLowerCase()}</div>
        <div className="display mt-1 text-[52px]">
          {st.left < 0 ? "-" : ""}
          <CountUp value={Math.abs(st.left)} format={rupees} />
        </div>
        <div className="mt-3">
          <Meter value={st.ratio} marker={st.monthProgress} color={st.ratio > st.monthProgress * 1.08 ? "var(--color-cherry)" : "var(--color-ink)"} />
          <div className="mt-1.5 flex justify-between text-xs font-bold">
            <span>{rupees(st.spent)} spent</span>
            <span className="opacity-70">▲ = where you should be today</span>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <div className="brut-sm bg-paper px-3 py-2">
            <div className="label opacity-60">safe per day</div>
            <div className="display text-xl">{rupees(st.perDay)}</div>
          </div>
          <div className="brut-sm bg-paper px-3 py-2">
            <div className="label opacity-60">spent today</div>
            <div className="display text-xl">{rupees(st.todaySpent)}</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function WrappedBanner() {
  const now = useNow();
  const spends = useStore((s) => s.spends);
  const prev = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  if (!spends.some((s) => s.date.startsWith(prev))) return null;
  return (
    <Link href={`/wrapped?m=${prev}`} className="brut press relative mx-4 mt-5 flex items-center gap-3 overflow-hidden bg-ink p-4 text-cream">
      <div className="absolute -right-6 -top-6 h-24 w-24 rounded-full bg-pink" />
      <div className="absolute -bottom-8 right-14 h-16 w-16 rounded-full bg-lime" />
      <div className="relative flex-1">
        <Sticker color="var(--color-lime)" rotate={-3} className="text-ink">
          new drop
        </Sticker>
        <div className="display mt-2 text-[26px]">
          your {monthName(prev).toLowerCase()}
          <br />
          wrapped is here
        </div>
        <div className="mt-1 text-sm font-semibold opacity-70">tap to see your money personality →</div>
      </div>
      <Penny mood="party" size={86} followPointer={false} className="relative" />
    </Link>
  );
}

function OwedCard() {
  const splits = useStore((s) => s.splits);
  const owed = useMemo(() => {
    const m = new Map<string, number>();
    for (const sp of splits) {
      if (sp.payer !== "You") continue;
      const { shares } = computeSplit(sp);
      for (const sh of shares) if (sh.name !== "You" && !sp.settled.includes(sh.name)) m.set(sh.name, (m.get(sh.name) ?? 0) + sh.total);
    }
    return [...m.entries()];
  }, [splits]);
  const total = owed.reduce((a, [, v]) => a + v, 0);
  if (!total) return null;
  return (
    <Link href="/split" className="brut press mx-4 mt-5 flex items-center gap-3 bg-pink p-4">
      <div className="flex-1">
        <div className="label opacity-70">your friends owe you</div>
        <div className="display mt-1 text-3xl">{rupees(total)}</div>
      </div>
      <div className="flex -space-x-2">
        {owed.slice(0, 4).map(([n]) => (
          <Avatar key={n} name={n} size={38} />
        ))}
      </div>
    </Link>
  );
}

function QuestPeek() {
  const quests = useStore((s) => s.quests);
  const q = quests.filter((x) => x.saved < x.target).sort((a, b) => b.saved / b.target - a.saved / a.target)[0];
  if (!q) return null;
  return (
    <Link href="/quests" className="brut press mx-4 mt-5 flex items-center gap-4 bg-paper p-4">
      <Ring value={q.saved / q.target} color={q.color} size={62}>
        <span className="text-2xl">{q.emoji}</span>
      </Ring>
      <div className="flex-1">
        <div className="label opacity-60">closest side quest</div>
        <div className="text-lg font-extrabold leading-tight">{q.name}</div>
        <div className="text-sm font-semibold opacity-70">
          {rupees(q.target - q.saved)} to go · {Math.round((q.saved / q.target) * 100)}%
        </div>
      </div>
    </Link>
  );
}

function SpendRow({ s, onClick }: { s: Spend; onClick: () => void }) {
  const c = CATEGORIES[s.category];
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 py-2.5 text-left">
      <div className="brut-sm flex h-11 w-11 shrink-0 items-center justify-center text-xl" style={{ background: c.color }}>
        {c.emoji}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate font-extrabold">{s.merchant}</div>
        <div className="flex items-center gap-1.5 text-xs font-semibold opacity-70">
          <span className="rounded-full border-[1.5px] border-ink px-1.5 py-px" style={{ background: TAGS[s.tag].color }}>
            {TAGS[s.tag].label.toLowerCase()}
          </span>
          {s.note && <span className="truncate">{s.note}</span>}
          {s.people.length > 0 && <span>w/ {s.people.join(", ")}</span>}
        </div>
      </div>
      <div className="font-extrabold tabular-nums">-{rupees(s.amount)}</div>
    </button>
  );
}

function Recent() {
  const spends = useStore((s) => s.spends);
  const remove = useStore((s) => s.removeSpend);
  const now = useNow();
  const [open, setOpen] = useState<Spend | null>(null);
  const [limit, setLimit] = useState(12);
  const list = useMemo(() => [...spends].reverse().filter((s) => new Date(s.date) <= now).slice(0, limit), [spends, now, limit]);
  const groups = useMemo(() => {
    const g: { day: string; items: Spend[] }[] = [];
    for (const s of list) {
      const day = relativeDay(s.date, now);
      if (g.at(-1)?.day === day) g.at(-1)!.items.push(s);
      else g.push({ day, items: [s] });
    }
    return g;
  }, [list, now]);

  return (
    <section className="mx-4 mt-7">
      <div className="mb-2 flex items-end justify-between">
        <h2 className="display text-2xl">recent spends</h2>
      </div>
      {!list.length && (
        <Card className="p-5 text-center font-semibold">
          nothing yet. tap the <span className="rounded-md border-2 border-ink bg-lime px-1.5">+</span> to drop your first spend
        </Card>
      )}
      {groups.map((g) => (
        <div key={g.day} className="mb-3">
          <div className="label mb-1 opacity-50">{g.day}</div>
          <Card className="divide-y-2 divide-dashed divide-ink/15 px-3">
            {g.items.map((s) => (
              <SpendRow key={s.id} s={s} onClick={() => setOpen(s)} />
            ))}
          </Card>
        </div>
      ))}
      {spends.length > limit && (
        <Button tone="paper" className="w-full" onClick={() => setLimit((l) => l + 20)}>
          show more
        </Button>
      )}
      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && (
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="brut flex h-16 w-16 items-center justify-center text-3xl" style={{ background: CATEGORIES[open.category].color }}>
                {CATEGORIES[open.category].emoji}
              </div>
              <div>
                <div className="display text-2xl">{open.merchant}</div>
                <div className="text-sm font-semibold opacity-70">
                  {new Date(open.date).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                </div>
              </div>
            </div>
            <div className="display text-5xl">{rupees(open.amount)}</div>
            <div className="flex flex-wrap gap-2 text-sm font-bold">
              <Sticker color={TAGS[open.tag].color} rotate={-2}>{TAGS[open.tag].emoji} {TAGS[open.tag].label}</Sticker>
              <Sticker color={CATEGORIES[open.category].color} rotate={2}>{CATEGORIES[open.category].label}</Sticker>
              {open.upiType && <Sticker color="var(--color-paper)" rotate={-1}>UPI · {open.upiType}</Sticker>}
            </div>
            {open.note && <div className="font-semibold">“{open.note}”</div>}
            <Button
              tone="paper"
              className="w-full"
              onClick={() => {
                remove(open.id);
                setOpen(null);
              }}
            >
              🗑 delete this spend
            </Button>
          </div>
        )}
      </Sheet>
    </section>
  );
}

function Header() {
  const name = useStore((s) => s.profile.name);
  const demo = useStore((s) => s.demo);
  const now = useNow();
  return (
    <header className="flex items-center justify-between px-5 pb-4 pt-6">
      <div>
        <div className="label opacity-60">{now.toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long" }).toLowerCase()}</div>
        <h1 className="display text-[30px]">hey {name.toLowerCase() || "bestie"} 👋</h1>
      </div>
      <Link href="/me" aria-label="Settings" className="relative">
        <Avatar name={name || "You"} size={44} className="press shadow-[2px_2px_0_#141414]" />
        {demo && <span className="absolute -bottom-2 -right-2 rotate-6 rounded-md border-2 border-ink bg-butter px-1 text-[9px] font-black uppercase">demo</span>}
      </Link>
    </header>
  );
}

export default function Home() {
  return (
    <AppShell>
      <Header />
      <Hero />
      <WrappedBanner />
      <OwedCard />
      <QuestPeek />
      <Recent />
    </AppShell>
  );
}
