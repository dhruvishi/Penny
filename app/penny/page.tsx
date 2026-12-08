"use client";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import AppShell from "@/components/AppShell";
import Penny from "@/components/Penny";
import { Chip } from "@/components/ui";
import { useNow, useStore } from "@/lib/store";
import { answer, STARTERS, VIBE_QS, vibeVerdict, type Ctx } from "@/lib/pennyBrain";
import type { Mood } from "@/lib/types";

type Msg = { id: number; from: "me" | "penny"; text: string; chips?: string[]; yesNo?: boolean };
let mid = 0;

export default function AskPenny() {
  const { spends, splits, quests, profile } = useStore();
  const now = useNow();
  const ctx: Ctx = { spends, splits, quests, budget: profile.budget, name: profile.name, now };
  const [msgs, setMsgs] = useState<Msg[]>([
    { id: ++mid, from: "penny", text: `hey ${profile.name.toLowerCase() || "bestie"} 👋 i know every rupee you've logged. ask me stuff, or tempt me with a “should i buy this?”`, chips: STARTERS },
  ]);
  const [mood, setMood] = useState<Mood>("happy");
  const [typing, setTyping] = useState(false);
  const [input, setInput] = useState("");
  const [vibe, setVibe] = useState<{ step: number; yes: number; amount: number | null } | null>(null);
  const [boing, setBoing] = useState(0);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [msgs, typing]);

  const pennySays = (text: string, m: Mood, extra: Partial<Msg> = {}, delay = 650) => {
    setTyping(true);
    setMood("thinking");
    setTimeout(() => {
      setTyping(false);
      setMood(m);
      setBoing((b) => b + 1);
      setMsgs((x) => [...x, { id: ++mid, from: "penny", text, ...extra }]);
    }, delay + Math.min(900, text.length * 6));
  };

  const send = (text: string) => {
    const q = text.trim();
    if (!q || typing) return;
    setInput("");
    setMsgs((x) => [...x.map((m) => ({ ...m, chips: undefined, yesNo: undefined })), { id: ++mid, from: "me", text: q }]);

    if (vibe) {
      const yes = /^(y|yes|yeah|yep|ya|haan|ha|obviously|duh|true)/i.test(q) ? 1 : 0;
      const next = { ...vibe, step: vibe.step + 1, yes: vibe.yes + yes };
      if (next.step < VIBE_QS.length) {
        setVibe(next);
        pennySays(`${next.step + 1}/3 · ${VIBE_QS[next.step]}`, "thinking", { yesNo: true }, 300);
      } else {
        setVibe(null);
        const v = vibeVerdict(next.yes, next.amount, ctx);
        pennySays(v.text, v.mood, { chips: ["another vibe check", "can I afford it?"] });
      }
      return;
    }

    const r = answer(q === "another vibe check" ? "should i buy this" : q, ctx);
    if (r.vibeCheck) {
      setVibe({ step: 0, yes: 0, amount: r.vibeCheck.amount });
      pennySays(r.text, r.mood);
      setTimeout(() => pennySays(`1/3 · ${VIBE_QS[0]}`, "thinking", { yesNo: true }, 200), 1500);
      return;
    }
    pennySays(r.text, r.mood, { chips: r.chips });
  };

  return (
    <AppShell>
      <div className="sticky top-0 z-20 border-b-[2.5px] border-ink bg-lilac px-5 pb-3 pt-4">
        <div className="flex items-end gap-3">
          <Penny mood={mood} size={84} bounce={boing} onClick={() => setBoing((b) => b + 1)} className="-mb-2 shrink-0" />
          <div className="pb-2">
            <h1 className="display text-[30px]">ask penny</h1>
            <div className="text-sm font-bold opacity-70">{typing ? "typing…" : "your money bestie · knows your receipts"}</div>
          </div>
        </div>
      </div>

      <div className="space-y-3 px-4 pb-40 pt-4">
        <AnimatePresence initial={false}>
          {msgs.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} className={`flex flex-col ${m.from === "me" ? "items-end" : "items-start"}`}>
              <div
                className={`brut-sm max-w-[85%] whitespace-pre-line px-3.5 py-2.5 text-[15px] font-semibold leading-snug ${m.from === "me" ? "bg-ink text-cream" : "bg-paper"}`}
                style={{ borderRadius: m.from === "me" ? "18px 18px 4px 18px" : "18px 18px 18px 4px" }}
              >
                {m.text}
              </div>
              {m.yesNo && (
                <div className="mt-2 flex gap-2">
                  <Chip onClick={() => send("yes")} color="var(--color-lime)" active>
                    yes ✅
                  </Chip>
                  <Chip onClick={() => send("no")} color="var(--color-pink)" active>
                    no ❌
                  </Chip>
                </div>
              )}
              {m.chips && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.chips.map((c) => (
                    <Chip key={c} onClick={() => send(c)}>
                      {c}
                    </Chip>
                  ))}
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {typing && (
          <div className="brut-sm inline-flex gap-1 bg-paper px-4 py-3" style={{ borderRadius: "18px 18px 18px 4px" }}>
            {[0, 1, 2].map((i) => (
              <motion.span key={i} className="h-2 w-2 rounded-full bg-ink" animate={{ y: [0, -5, 0] }} transition={{ repeat: Infinity, duration: 0.6, delay: i * 0.12 }} />
            ))}
          </div>
        )}
        <div ref={end} style={{ scrollMarginBottom: 170 }} />
      </div>

      <div className="fixed inset-x-0 bottom-[92px] z-30 mx-auto w-full max-w-[440px] px-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="brut flex items-center bg-paper pl-4"
          style={{ borderRadius: 20 }}
        >
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={vibe ? "yes or no…" : "ask penny anything…"} className="h-12 flex-1 bg-transparent font-semibold outline-none placeholder:text-ink/35" />
          <button type="submit" className="m-1 h-10 rounded-[14px] border-2 border-ink bg-lime px-4 font-extrabold">
            send
          </button>
        </form>
      </div>
    </AppShell>
  );
}
