"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useHydrated, Splash } from "@/components/AppShell";
import Penny from "@/components/Penny";
import { CountUp, Ring, Sticker } from "@/components/ui";
import { IconClose, IconShare } from "@/components/icons";
import { useNow, useStore } from "@/lib/store";
import { computeWrapped, conversions, type WrappedData } from "@/lib/wrapped";
import { CATEGORIES, TAGS } from "@/lib/categories";
import { monthKey, monthName, rupees } from "@/lib/format";
import type { Tag } from "@/lib/types";

const SLIDE_MS = 6500;

const pop = {
  hidden: { opacity: 0, y: 24, scale: 0.96 },
  show: (i: number) => ({ opacity: 1, y: 0, scale: 1, transition: { delay: 0.15 + i * 0.18, type: "spring" as const, damping: 18, stiffness: 180 } }),
};
const P = ({ i = 0, children, className = "" }: { i?: number; children: ReactNode; className?: string }) => (
  <motion.div custom={i} variants={pop} initial="hidden" animate="show" className={className}>
    {children}
  </motion.div>
);

type Slide = { bg: string; dark?: boolean; render: () => ReactNode };

function buildSlides(w: WrappedData, name: string): Slide[] {
  const month = monthName(w.key);
  const over = w.total - w.budget;
  const slides: Slide[] = [];

  slides.push({
    bg: "#141414",
    dark: true,
    render: () => (
      <div className="flex h-full flex-col justify-between">
        <P>
          <Sticker color="var(--color-lime)" className="text-ink">penny wrapped</Sticker>
        </P>
        <div>
          <P i={1}>
            <div className="display leading-[0.85] text-lime" style={{ fontSize: Math.min(84, Math.floor(340 / (month.length * 0.7))) }}>{month.toLowerCase()}</div>
          </P>
          <P i={2}>
            <div className="display mt-3 text-[40px] leading-[0.95]">
              was a
              <span className="ml-2 inline-block -rotate-3 rounded-xl border-[3px] border-cream bg-pink px-2 text-ink">month</span>
            </div>
          </P>
          <P i={3}>
            <p className="mt-5 text-lg font-semibold opacity-80">{name ? `${name.toLowerCase()}, ` : ""}let&apos;s talk about what your money got up to 👀</p>
          </P>
        </div>
        <P i={4} className="flex justify-end">
          <Penny mood="party" size={190} followPointer={false} />
        </P>
      </div>
    ),
  });

  slides.push({
    bg: "var(--color-lime)",
    render: () => (
      <div className="flex h-full flex-col justify-center">
        <P><div className="text-xl font-bold">in {month.toLowerCase()} you spent</div></P>
        <P i={1}>
          <div className="display my-3 text-[68px]">
            <CountUp value={w.total} format={rupees} duration={1.8} />
          </div>
        </P>
        <P i={2}>
          <div className="brut bg-paper p-4 text-lg font-bold">
            {over > 0 ? (
              <>that&apos;s <span className="rounded-md bg-cherry px-1">{rupees(over)} over</span> your {rupees(w.budget)} budget. we&apos;ll get &apos;em next month 🫡</>
            ) : (
              <>that&apos;s <span className="rounded-md bg-lime px-1">{rupees(-over)} under</span> budget. who ARE you?? 🫶</>
            )}
          </div>
        </P>
        {w.prevTotal !== null && (
          <P i={3}>
            <div className="mt-4 text-lg font-semibold">
              {w.total > w.prevTotal ? "📈" : "📉"} {Math.abs(Math.round(((w.total - w.prevTotal) / w.prevTotal) * 100))}% {w.total > w.prevTotal ? "more" : "less"} than last month · {w.count} spends
            </div>
          </P>
        )}
        <P i={4} className="mt-auto flex justify-end">
          <Penny mood={over > 0 ? "shook" : "happy"} size={150} followPointer={false} />
        </P>
      </div>
    ),
  });

  const top = w.byCategory.slice(0, 5);
  slides.push({
    bg: "var(--color-butter)",
    render: () => (
      <div className="flex h-full flex-col">
        <P><div className="text-xl font-bold">where it all went</div></P>
        <P i={1}>
          <div className="display mt-2 text-[44px]">
            {CATEGORIES[top[0].id].emoji} {CATEGORIES[top[0].id].label.toLowerCase()} ate {Math.round((top[0].total / w.total) * 100)}%
          </div>
        </P>
        <div className="mt-8 space-y-3">
          {top.map((c, i) => (
            <P key={c.id} i={i + 2}>
              <div className="mb-1 flex justify-between font-extrabold">
                <span>{CATEGORIES[c.id].emoji} {CATEGORIES[c.id].label}</span>
                <span>{rupees(c.total)}</span>
              </div>
              <div className="brut-sm h-7 overflow-hidden bg-paper" style={{ borderRadius: 10 }}>
                <motion.div
                  className="h-full border-r-2 border-ink"
                  style={{ background: CATEGORIES[c.id].color }}
                  initial={{ width: 0 }}
                  animate={{ width: `${(c.total / top[0].total) * 100}%` }}
                  transition={{ delay: 0.5 + i * 0.15, type: "spring", damping: 20 }}
                />
              </div>
            </P>
          ))}
        </div>
      </div>
    ),
  });

  if (w.topMerchant)
    slides.push({
      bg: "var(--color-pink)",
      render: () => (
        <div className="flex h-full flex-col justify-center">
          <P><div className="text-xl font-bold">your most committed relationship</div></P>
          <P i={1}>
            <div className="brut my-5 -rotate-2 bg-paper p-5 text-center">
              <div className="display text-[54px]">{w.topMerchant!.name}</div>
              <div className="mt-2 text-lg font-bold">{w.topMerchant!.count} times · {rupees(w.topMerchant!.total)}</div>
            </div>
          </P>
          <P i={2}>
            <div className="text-lg font-semibold">
              {w.topMerchant!.count >= 8 ? "honestly they should name something after you at this point." : "consistent. loyal. we respect it."}
            </div>
          </P>
          <P i={3} className="mt-auto flex justify-end">
            <Penny mood="happy" size={140} followPointer={false} />
          </P>
        </div>
      ),
    });

  const tagOrder: Tag[] = ["need", "want", "vibes"];
  slides.push({
    bg: "var(--color-sky)",
    render: () => (
      <div className="flex h-full flex-col">
        <P><div className="text-xl font-bold">needs vs wants vs pure vibes</div></P>
        <P i={1}>
          <div className="display mt-2 text-[40px]">
            {Math.round((w.tags.vibes / w.total) * 100)}% was just ✨vibes✨
          </div>
        </P>
        <div className="mt-auto flex h-[52%] items-end gap-3">
          {tagOrder.map((t, i) => {
            const pct = w.tags[t] / w.total;
            return (
              <div key={t} className="flex h-full flex-1 flex-col justify-end">
                <P i={i + 2}><div className="display mb-1 text-center text-2xl">{Math.round(pct * 100)}%</div></P>
                <motion.div
                  className="brut flex items-start justify-center pt-2 text-2xl"
                  style={{ background: TAGS[t].color, borderRadius: 14 }}
                  initial={{ height: 0 }}
                  animate={{ height: `${Math.max(12, pct * 100)}%` }}
                  transition={{ delay: 0.5 + i * 0.2, type: "spring", damping: 16 }}
                >
                  {TAGS[t].emoji}
                </motion.div>
                <div className="mt-2 text-center text-sm font-extrabold">{TAGS[t].label}</div>
              </div>
            );
          })}
        </div>
      </div>
    ),
  });

  if (w.biggest)
    slides.push({
      bg: "var(--color-tangerine)",
      render: () => (
        <div className="flex h-full flex-col justify-center">
          <P><Sticker color="var(--color-paper)" rotate={3}>the plot twist</Sticker></P>
          <P i={1}><div className="mt-5 text-xl font-bold">your biggest single spend</div></P>
          <P i={2}>
            <div className="display mt-2 text-[72px]">{rupees(w.biggest!.amount)}</div>
          </P>
          <P i={3}>
            <div className="text-2xl font-extrabold">
              {CATEGORIES[w.biggest!.category].emoji} {w.biggest!.merchant}
            </div>
            <div className="mt-1 text-lg font-semibold opacity-80">
              {new Date(w.biggest!.date).toLocaleString("en-IN", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }).toLowerCase()}
            </div>
          </P>
          <P i={4} className="mt-auto flex justify-end">
            <Penny mood="shook" size={140} followPointer={false} />
          </P>
        </div>
      ),
    });

  slides.push({
    bg: "#2a1f4a",
    dark: true,
    render: () => (
      <div className="flex h-full flex-col justify-center">
        <P><div className="text-xl font-bold">after dark report 🌙</div></P>
        <P i={1}>
          <div className="display mt-3 text-[64px] text-lilac">{Math.round(w.nightShare * 100)}%</div>
        </P>
        <P i={2}>
          <div className="text-xl font-semibold">of your money moved after 9pm.</div>
        </P>
        <P i={3}>
          <div className="mt-6 grid grid-cols-2 gap-3 text-ink">
            <div className="brut bg-lilac p-3">
              <div className="label">late night orders</div>
              <div className="display text-3xl">{w.lateNight.count}</div>
            </div>
            <div className="brut bg-butter p-3">
              <div className="label">weekend share</div>
              <div className="display text-3xl">{Math.round(w.weekendShare * 100)}%</div>
            </div>
          </div>
        </P>
        <P i={4}>
          <div className="mt-5 text-lg font-semibold opacity-80">
            {w.nightShare > 0.25 ? "nothing good happens after 9pm. especially to your bank balance." : "early bird energy. your 2am self is proud."}
          </div>
        </P>
      </div>
    ),
  });

  const conv = conversions(w.delivery.total).slice(0, 3);
  if (w.delivery.count > 0 && conv.length)
    slides.push({
      bg: "var(--color-lime)",
      render: () => (
        <div className="flex h-full flex-col">
          <P><div className="text-xl font-bold">delivery apps got</div></P>
          <P i={1}><div className="display mt-2 text-[60px]">{rupees(w.delivery.total)}</div></P>
          <P i={2}><div className="text-lg font-semibold">across {w.delivery.count} orders. in other words that&apos;s…</div></P>
          <div className="mt-6 space-y-3">
            {conv.map((c, i) => (
              <P key={c.label} i={i + 3}>
                <div className="brut flex items-center gap-4 bg-paper p-3" style={{ transform: `rotate(${i % 2 ? 1.5 : -1.5}deg)` }}>
                  <span className="text-4xl">{c.emoji}</span>
                  <span className="display text-3xl">{c.n}</span>
                  <span className="text-lg font-bold">{c.label}</span>
                </div>
              </P>
            ))}
          </div>
        </div>
      ),
    });

  if (w.splitsCount > 0)
    slides.push({
      bg: "var(--color-pink)",
      render: () => (
        <div className="flex h-full flex-col justify-center">
          <P><div className="text-xl font-bold">squad report 🫂</div></P>
          <P i={1}><div className="display mt-3 text-[48px]">{w.splitsCount} bill{w.splitsCount > 1 ? "s" : ""} split</div></P>
          {w.covered > 0 && (
            <P i={2}>
              <div className="brut mt-5 bg-paper p-4 text-xl font-bold">
                you fronted <span className="display">{rupees(w.covered)}</span> for your friends. hope they paid you back 👀
              </div>
            </P>
          )}
          <P i={3} className="mt-auto flex justify-end"><Penny mood="happy" size={140} followPointer={false} /></P>
        </div>
      ),
    });

  if (w.quests.length)
    slides.push({
      bg: "var(--color-sky)",
      render: () => (
        <div className="flex h-full flex-col">
          <P><div className="text-xl font-bold">side quest check-in</div></P>
          <P i={1}><div className="display mt-2 text-[44px]">{w.quests.filter((q) => q.saved >= q.target).length} done, {w.quests.filter((q) => q.saved < q.target).length} loading…</div></P>
          <div className="mt-6 grid grid-cols-2 gap-3">
            {w.quests.map((q, i) => (
              <P key={q.id} i={i + 2}>
                <div className="brut flex flex-col items-center bg-paper p-3 text-center">
                  <Ring value={q.saved / q.target} color={q.color} size={76}>
                    <span className="text-3xl">{q.emoji}</span>
                  </Ring>
                  <div className="mt-2 text-sm font-extrabold leading-tight">{q.name}</div>
                  <div className="text-xs font-bold opacity-60">{Math.round((q.saved / q.target) * 100)}%</div>
                </div>
              </P>
            ))}
          </div>
        </div>
      ),
    });

  return slides;
}

function PersonaCard({ w, cardRef }: { w: WrappedData; cardRef: React.RefObject<HTMLDivElement | null> }) {
  const p = w.persona;
  return (
    <div ref={cardRef} className="relative overflow-hidden text-ink rounded-[26px] border-[3px] border-ink p-5 shadow-[6px_6px_0_#141414]" style={{ background: p.color }}>
      <div className="dots absolute inset-0 opacity-70" />
      <div className="relative">
        <div className="flex items-center justify-between">
          <span className="display text-lg">penny wrapped</span>
          <span className="label">{monthName(w.key).toLowerCase()} {w.key.slice(0, 4)}</span>
        </div>
        <div className="mt-4 text-sm font-bold">my money personality is</div>
        <div className="display mt-1 text-[40px] leading-[0.92]">{p.title}</div>
        <div className="mt-3 flex items-end gap-2">
          <div className="brut-sm flex-1 bg-paper p-2.5 text-[15px] font-semibold leading-snug">{p.blurb}</div>
          <Penny mood={p.mood} size={96} followPointer={false} className="-mb-2 shrink-0" />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["spent", rupees(w.total)],
            ["top", `${CATEGORIES[w.byCategory[0].id].emoji} ${CATEGORIES[w.byCategory[0].id].label.split(" ")[0].toLowerCase()}`],
            ["vibes", `${Math.round((w.tags.vibes / w.total) * 100)}%`],
          ].map(([k, v]) => (
            <div key={k} className="brut-sm bg-paper px-2 py-2 text-center">
              <div className="label opacity-60">{k}</div>
              <div className="text-[15px] font-extrabold">{v}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Wrapped() {
  const params = useSearchParams();
  const router = useRouter();
  const now = useNow();
  const { spends, splits, quests, profile } = useStore();
  const key = params.get("m") ?? monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const w = useMemo(() => computeWrapped(spends, splits, quests, profile.budget, key), [spends, splits, quests, profile.budget, key]);
  const slides = useMemo(() => (w.count ? buildSlides(w, profile.name) : []), [w, profile.name]);
  const total = slides.length + 1; // + persona finale
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [saving, setSaving] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const isFinal = i === total - 1;

  const next = useCallback(() => setI((x) => Math.min(total - 1, x + 1)), [total]);
  const prev = () => setI((x) => Math.max(0, x - 1));

  useEffect(() => {
    if (paused || isFinal) return;
    const t = setTimeout(next, SLIDE_MS);
    return () => clearTimeout(t);
  }, [i, paused, isFinal, next]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "Escape") router.push("/");
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [next, router]);

  const share = async () => {
    if (!cardRef.current) return;
    setSaving(true);
    try {
      const { toPng } = await import("html-to-image");
      const url = await toPng(cardRef.current, { pixelRatio: 3, cacheBust: true });
      const blob = await (await fetch(url)).blob();
      const file = new File([blob], `penny-wrapped-${key}.png`, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "my penny wrapped", text: `my money personality: ${w.persona.title} ${w.persona.emoji}` });
      } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = file.name;
        a.click();
      }
    } catch {
      /* user cancelled share */
    } finally {
      setSaving(false);
    }
  };

  if (!w.count)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-cream p-8 text-center">
        <Penny mood="thinking" size={150} />
        <div className="display text-3xl">no spends in {monthName(key).toLowerCase()} yet</div>
        <Link href="/" className="brut press bg-lime px-5 py-3 font-bold">back home</Link>
      </div>
    );

  const slide = slides[i];
  const bg = isFinal ? "#141414" : slide.bg;
  const dark = isFinal || slide.dark;

  return (
    <div className="flex min-h-dvh items-center justify-center bg-ink">
      <div className="relative h-dvh w-full max-w-[440px] overflow-hidden transition-colors duration-500 sm:h-[min(860px,100dvh)] sm:rounded-[28px] sm:border-[3px] sm:border-cream" style={{ background: bg, color: dark ? "var(--color-cream)" : "var(--color-ink)" }}>
        {/* progress */}
        <div className="absolute inset-x-3 top-3 z-30 flex gap-1">
          {Array.from({ length: total }).map((_, k) => (
            <div key={k} className="h-1.5 flex-1 overflow-hidden rounded-full" style={{ background: dark ? "rgba(255,246,228,.25)" : "rgba(20,20,20,.2)" }}>
              <div
                key={`${k}-${i}`}
                className="h-full rounded-full"
                style={{
                  background: dark ? "var(--color-cream)" : "var(--color-ink)",
                  width: k < i ? "100%" : k > i ? "0%" : isFinal ? "100%" : undefined,
                  animation: k === i && !isFinal ? `wrapped-fill ${SLIDE_MS}ms linear forwards` : undefined,
                  animationPlayState: paused ? "paused" : "running",
                }}
              />
            </div>
          ))}
        </div>
        <Link href="/" aria-label="Close" className="absolute right-3 top-7 z-30 rounded-full p-1.5">
          <IconClose />
        </Link>

        <AnimatePresence mode="wait">
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 1.03 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25 }}
            className="absolute inset-0 px-6 pb-8 pt-16"
          >
            {isFinal ? (
              <div className="flex h-full flex-col">
                <P><div className="text-xl font-bold">and finally…</div></P>
                <P i={1} className="mt-5">
                  <PersonaCard w={w} cardRef={cardRef} />
                </P>
                <P i={2} className="relative z-30 mt-auto grid grid-cols-2 gap-3">
                  <button onClick={() => setI(0)} className="brut press h-14 bg-paper font-bold text-ink">↺ replay</button>
                  <button onClick={share} disabled={saving} className="brut press flex h-14 items-center justify-center gap-2 bg-lime font-bold text-ink">
                    <IconShare /> {saving ? "saving…" : "share it"}
                  </button>
                </P>
              </div>
            ) : (
              slide.render()
            )}
          </motion.div>
        </AnimatePresence>

        {/* tap zones */}
        {!isFinal && (
          <div className="absolute inset-0 top-12 z-20 flex" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
            <button aria-label="Previous" className="h-full w-1/3" onClick={prev} />
            <button aria-label="Next" className="h-full w-2/3" onClick={next} />
          </div>
        )}
        {isFinal && <button aria-label="Previous" className="absolute left-0 top-12 z-20 h-1/2 w-1/4" onClick={prev} />}
      </div>
      <style>{`@keyframes wrapped-fill { from { width: 0% } to { width: 100% } }`}</style>
    </div>
  );
}

export default function WrappedPage() {
  const hydrated = useHydrated();
  const onboarded = useStore((s) => s.onboarded);
  const router = useRouter();
  useEffect(() => {
    if (hydrated && !onboarded) router.replace("/");
  }, [hydrated, onboarded, router]);
  if (!hydrated || !onboarded) return <Splash />;
  return (
    <Suspense fallback={<Splash />}>
      <Wrapped />
    </Suspense>
  );
}
