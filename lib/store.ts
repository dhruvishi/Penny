"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import demoSpends from "@/data/demo-transactions.json";
import type { Quest, Spend, Split } from "./types";
import { uid } from "./format";

/** In demo mode the app's "today" is pinned to the last day of the demo data. */
export const DEMO_NOW = new Date(2026, 11, 8, 19, 30);

export interface Profile {
  name: string;
  budget: number;
  upiId: string;
}

interface State {
  onboarded: boolean;
  demo: boolean;
  profile: Profile;
  spends: Spend[];
  quests: Quest[];
  splits: Split[];
  friends: string[];

  finishOnboarding: (p: Profile, demo: boolean) => void;
  setProfile: (p: Partial<Profile>) => void;
  addSpend: (s: Omit<Spend, "id">) => Spend;
  removeSpend: (id: string) => void;
  importSpends: (s: Spend[]) => void;

  addQuest: (q: Omit<Quest, "id" | "createdAt" | "saved">) => void;
  stash: (id: string, amount: number) => void;
  removeQuest: (id: string) => void;

  saveSplit: (s: Split) => void;
  toggleSettled: (splitId: string, person: string) => void;
  removeSplit: (id: string) => void;

  reset: () => void;
}

const DEMO_QUESTS: Quest[] = [
  { id: "q1", emoji: "🗾", name: "Japan trip w/ the girls", target: 120000, saved: 38500, color: "#FF90E8", createdAt: "2026-06-01T00:00:00" },
  { id: "q2", emoji: "🎧", name: "AirPods Pro", target: 24900, saved: 17200, color: "#8FD3FF", createdAt: "2026-09-01T00:00:00" },
  { id: "q3", emoji: "🎟️", name: "Lolla tickets", target: 9000, saved: 9000, color: "#B8F25B", createdAt: "2026-08-12T00:00:00" },
];

const DEMO_SPLITS: Split[] = [
  {
    id: "s1",
    title: "Sunday brunch @ Chai & Chaos",
    date: "2026-11-22T13:10:00",
    people: ["You", "Riya", "Kabir", "Aanya"],
    items: [
      { id: "a", name: "Truffle Fries", price: 380, sharedBy: ["You", "Riya", "Kabir", "Aanya"] },
      { id: "b", name: "Pesto Pasta", price: 520, sharedBy: ["You"] },
      { id: "c", name: "Margherita Pizza", price: 610, sharedBy: ["Riya", "Kabir"] },
      { id: "d", name: "Iced Matcha", price: 290, sharedBy: ["Aanya"] },
      { id: "e", name: "Cold Coffee x2", price: 440, sharedBy: ["You", "Kabir"] },
    ],
    charges: [
      { id: "c1", kind: "gst", label: "CGST @2.5%", rate: 2.5, amount: 61.6, mode: "proportional" },
      { id: "c2", kind: "gst", label: "SGST @2.5%", rate: 2.5, amount: 61.6, mode: "proportional" },
      { id: "c3", kind: "service", label: "Service Charge @10%", rate: 10, amount: 224.0, mode: "proportional" },
      { id: "c4", kind: "roundoff", label: "Round Off", amount: -0.2, mode: "proportional" },
    ],
    payer: "You",
    settled: ["Aanya"],
  },
];

const fresh = {
  onboarded: false,
  demo: false,
  profile: { name: "", budget: 25000, upiId: "" },
  spends: [] as Spend[],
  quests: [] as Quest[],
  splits: [] as Split[],
  friends: [] as string[],
};

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      ...fresh,

      finishOnboarding: (profile, demo) =>
        set({
          onboarded: true,
          demo,
          profile,
          spends: demo ? (demoSpends as Spend[]) : [],
          quests: demo ? DEMO_QUESTS : [],
          splits: demo ? DEMO_SPLITS : [],
          friends: demo ? ["Riya", "Kabir", "Aanya", "Vihaan"] : [],
        }),
      setProfile: (p) => set({ profile: { ...get().profile, ...p } }),

      addSpend: (s) => {
        const spend = { ...s, id: uid() };
        const friends = Array.from(new Set([...get().friends, ...s.people]));
        set({ spends: [...get().spends, spend].sort((a, b) => a.date.localeCompare(b.date)), friends });
        return spend;
      },
      removeSpend: (id) => set({ spends: get().spends.filter((s) => s.id !== id) }),
      importSpends: (s) =>
        set({ spends: [...get().spends, ...s].sort((a, b) => a.date.localeCompare(b.date)) }),

      addQuest: (q) =>
        set({ quests: [...get().quests, { ...q, id: uid(), saved: 0, createdAt: new Date().toISOString() }].slice(0, 5) }),
      stash: (id, amount) =>
        set({
          quests: get().quests.map((q) => (q.id === id ? { ...q, saved: Math.max(0, Math.min(q.target, q.saved + amount)) } : q)),
        }),
      removeQuest: (id) => set({ quests: get().quests.filter((q) => q.id !== id) }),

      saveSplit: (s) => {
        const others = get().splits.filter((x) => x.id !== s.id);
        const friends = Array.from(new Set([...get().friends, ...s.people.filter((p) => p !== "You")]));
        set({ splits: [s, ...others], friends });
      },
      toggleSettled: (splitId, person) =>
        set({
          splits: get().splits.map((s) =>
            s.id !== splitId
              ? s
              : { ...s, settled: s.settled.includes(person) ? s.settled.filter((p) => p !== person) : [...s.settled, person] },
          ),
        }),
      removeSplit: (id) => set({ splits: get().splits.filter((s) => s.id !== id) }),

      reset: () => set(fresh),
    }),
    { name: "penny-v1" },
  ),
);

/** "Today" for the app: pinned in demo mode so the demo data always looks current. */
export function useNow() {
  const demo = useStore((s) => s.demo);
  return demo ? DEMO_NOW : new Date();
}
