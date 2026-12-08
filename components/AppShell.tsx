"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "@/lib/store";
import { useUI } from "@/lib/ui-store";
import { IconChat, IconHome, IconPlus, IconQuest, IconSplit } from "./icons";
import DropSheet from "./DropSheet";
import Penny from "./Penny";
import Onboarding from "./Onboarding";

/** zustand-persist reads localStorage on the client only; wait for it so SSR and client match */
export function useHydrated() {
  const [h, setH] = useState(false);
  useEffect(() => {
    const done = () => setH(true);
    if (useStore.persist.hasHydrated()) done();
    return useStore.persist.onFinishHydration(done);
  }, []);
  return h;
}

const TABS = [
  { href: "/", label: "home", Icon: IconHome },
  { href: "/split", label: "split", Icon: IconSplit },
  { href: "#drop", label: "", Icon: IconPlus },
  { href: "/quests", label: "quests", Icon: IconQuest },
  { href: "/penny", label: "ask penny", Icon: IconChat },
];

function BottomNav() {
  const path = usePathname();
  const openDrop = useUI((s) => s.openDrop);
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[440px] px-3 pb-[max(10px,env(safe-area-inset-bottom))]">
      <div className="brut flex items-end justify-between bg-paper px-2 pb-1.5 pt-1.5" style={{ borderRadius: 24 }}>
        {TABS.map(({ href, label, Icon }) =>
          href === "#drop" ? (
            <button
              key={href}
              aria-label="Drop a spend"
              onClick={() => openDrop()}
              className="brut press -mt-7 flex h-16 w-16 items-center justify-center bg-lime"
              style={{ borderRadius: 22 }}
            >
              <IconPlus />
            </button>
          ) : (
            <Link key={href} href={href} className="flex w-16 flex-col items-center gap-0.5 py-1">
              <Icon filled={path === href} />
              <span className={`text-[11px] font-bold ${path === href ? "" : "opacity-50"}`}>{label}</span>
            </Link>
          ),
        )}
      </div>
    </nav>
  );
}

function Toasts() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismiss);
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-[60] mx-auto flex w-full max-w-[440px] flex-col gap-2 px-4">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            layout
            initial={{ y: -40, opacity: 0, rotate: -2 }}
            animate={{ y: 0, opacity: 1, rotate: 0 }}
            exit={{ y: -30, opacity: 0 }}
            onClick={() => dismiss(t.id)}
            className="brut pointer-events-auto flex items-center gap-2 bg-paper py-1.5 pl-1 pr-3"
          >
            <Penny mood={t.mood ?? "happy"} size={46} followPointer={false} />
            <div className="text-[15px] font-semibold leading-snug">{t.text}</div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function Splash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-cream">
      <Penny mood="chill" size={120} followPointer={false} />
    </div>
  );
}

export default function AppShell({ children, nav = true }: { children: ReactNode; nav?: boolean }) {
  const hydrated = useHydrated();
  const onboarded = useStore((s) => s.onboarded);
  if (!hydrated) return <Splash />;
  if (!onboarded) return <Onboarding />;
  return (
    <div className="dots min-h-dvh">
      <div className="relative mx-auto min-h-dvh w-full max-w-[440px] bg-cream pb-32 sm:border-x-[2.5px] sm:border-ink">
        {children}
      </div>
      {nav && <BottomNav />}
      <DropSheet />
      <Toasts />
    </div>
  );
}

export function PageHeader({ title, sub, right }: { title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 px-5 pb-4 pt-6">
      <div>
        {sub && <div className="label mb-1 opacity-60">{sub}</div>}
        <h1 className="display text-[34px]">{title}</h1>
      </div>
      {right}
    </header>
  );
}
