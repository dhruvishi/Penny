"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import Penny from "./Penny";
import { Button, Chip, SpeechBubble } from "./ui";
import { useStore } from "@/lib/store";
import { rupees } from "@/lib/format";

const BUDGETS = [10000, 15000, 25000, 40000];

export default function Onboarding() {
  const finish = useStore((s) => s.finishOnboarding);
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [budget, setBudget] = useState(25000);

  const lines = [
    <>hiii i&apos;m <b>Penny</b> 🪙 your money bestie. i track spends, split bills, and roast you (lovingly)</>,
    <>first things first. what do i call you?</>,
    <>how much do you wanna spend in a month, {name || "bestie"}? (rent not included, unless you want it to be)</>,
    <>last thing. start fresh, or try me with demo data first?</>,
  ];
  const mood = step === 0 ? "happy" : step === 2 ? "thinking" : step === 3 ? "party" : "chill";

  return (
    <div className="dots flex min-h-dvh items-stretch justify-center">
      <div className="relative flex min-h-dvh w-full max-w-[440px] flex-col bg-cream px-6 pb-10 pt-8 sm:border-x-[2.5px] sm:border-ink">
        <div className="flex items-center justify-between">
          <span className="display text-2xl">penny</span>
          <div className="flex gap-1.5">
            {lines.map((_, i) => (
              <span key={i} className="h-2.5 rounded-full border-2 border-ink transition-all" style={{ width: i === step ? 28 : 10, background: i <= step ? "var(--color-lime)" : "transparent" }} />
            ))}
          </div>
        </div>

        <div className="mt-8 flex flex-1 flex-col">
          <div className="flex items-end gap-1">
            <Penny mood={mood} size={150} className="-ml-4 shrink-0" />
            <AnimatePresence mode="wait">
              <motion.div key={step} initial={{ opacity: 0, x: 10, scale: 0.95 }} animate={{ opacity: 1, x: 0, scale: 1 }} exit={{ opacity: 0, x: -10 }} className="mb-14 flex-1">
                <SpeechBubble>{lines[step]}</SpeechBubble>
              </motion.div>
            </AnimatePresence>
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={step} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="mt-8 flex flex-1 flex-col">
              {step === 0 && (
                <div className="mt-auto space-y-5">
                  <h1 className="display text-[52px] leading-[0.9]">
                    money,
                    <br />
                    <span className="inline-block -rotate-2 rounded-xl border-[2.5px] border-ink bg-pink px-2 shadow-[4px_4px_0_#141414]">but fun.</span>
                  </h1>
                  <Button tone="ink" size="lg" className="w-full" onClick={() => setStep(1)}>
                    let&apos;s go →
                  </Button>
                </div>
              )}
              {step === 1 && (
                <div className="mt-auto space-y-4">
                  <input
                    autoFocus
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && name.trim() && setStep(2)}
                    placeholder="your name"
                    className="brut h-16 w-full bg-paper px-5 text-2xl font-bold outline-none placeholder:text-ink/30"
                  />
                  <Button tone="ink" size="lg" className="w-full" disabled={!name.trim()} onClick={() => setStep(2)}>
                    that&apos;s me →
                  </Button>
                </div>
              )}
              {step === 2 && (
                <div className="mt-auto space-y-4">
                  <div className="brut flex items-center bg-paper px-5">
                    <span className="display text-3xl">₹</span>
                    <input
                      inputMode="numeric"
                      value={budget ? budget.toLocaleString("en-IN") : ""}
                      onChange={(e) => setBudget(Number(e.target.value.replace(/\D/g, "")) || 0)}
                      className="display h-20 w-full bg-transparent pl-2 text-4xl outline-none"
                    />
                    <span className="text-sm font-bold opacity-50">/month</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {BUDGETS.map((b) => (
                      <Chip key={b} active={budget === b} onClick={() => setBudget(b)}>
                        {rupees(b)}
                      </Chip>
                    ))}
                  </div>
                  <Button tone="ink" size="lg" className="w-full" disabled={budget < 500} onClick={() => setStep(3)}>
                    lock it in →
                  </Button>
                </div>
              )}
              {step === 3 && (
                <div className="mt-auto space-y-3">
                  <button
                    onClick={() => finish({ name: name.trim(), budget, upiId: "" }, true)}
                    className="brut press w-full bg-lime p-4 text-left"
                  >
                    <div className="text-lg font-extrabold">try the demo ✨</div>
                    <div className="text-sm font-medium opacity-75">3 months of real UPI spends (Kaggle dataset), a bill split, and a Wrapped ready to open</div>
                  </button>
                  <button onClick={() => finish({ name: name.trim(), budget, upiId: "" }, false)} className="brut press w-full bg-paper p-4 text-left">
                    <div className="text-lg font-extrabold">start fresh</div>
                    <div className="text-sm font-medium opacity-75">empty slate. just you and your spends from today</div>
                  </button>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
