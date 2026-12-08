"use client";
import { create } from "zustand";
import type { Mood } from "./types";

export interface Toast {
  id: number;
  text: string;
  mood?: Mood;
}

interface UI {
  dropOpen: boolean;
  openDrop: (prefill?: string) => void;
  closeDrop: () => void;
  dropPrefill: string;
  toasts: Toast[];
  toast: (text: string, mood?: Mood) => void;
  dismiss: (id: number) => void;
  /** bump to make every Penny on screen boing */
  boing: number;
  poke: () => void;
}

let n = 0;
export const useUI = create<UI>((set, get) => ({
  dropOpen: false,
  dropPrefill: "",
  openDrop: (prefill = "") => set({ dropOpen: true, dropPrefill: prefill }),
  closeDrop: () => set({ dropOpen: false }),
  toasts: [],
  toast: (text, mood) => {
    const id = ++n;
    set({ toasts: [...get().toasts, { id, text, mood }] });
    setTimeout(() => get().dismiss(id), 4200);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
  boing: 0,
  poke: () => set({ boing: get().boing + 1 }),
}));
