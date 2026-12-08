import type { Mood, Spend, Quest } from "./types";
import { monthKey } from "./format";

export function spendsInMonth(spends: Spend[], key: string) {
  return spends.filter((s) => s.date.startsWith(key));
}

export function monthStats(spends: Spend[], budget: number, now: Date) {
  const key = monthKey(now);
  const list = spendsInMonth(spends, key);
  const spent = list.reduce((a, s) => a + s.amount, 0);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const day = now.getDate();
  const monthProgress = day / daysInMonth;
  const ratio = budget > 0 ? spent / budget : 0;
  const pace = monthProgress > 0 ? ratio / monthProgress : 0;
  const left = budget - spent;
  const daysLeft = daysInMonth - day + 1;
  const perDay = Math.max(0, left / daysLeft);
  const today = list.filter((s) => s.date.startsWith(key + "-" + String(day).padStart(2, "0")));
  return { key, list, spent, ratio, pace, left, daysLeft, perDay, monthProgress, todaySpent: today.reduce((a, s) => a + s.amount, 0) };
}

export function moodFor(ratio: number, pace: number): Mood {
  if (ratio >= 1) return "broke";
  if (pace > 1.3) return "shook";
  if (pace > 1.08) return "nervous";
  if (pace < 0.8) return "happy";
  return "chill";
}

export const MOOD_COPY: Record<Mood, string[]> = {
  happy: ["we're so back. budget is THRIVING", "main character energy, financially", "you're literally glowing rn"],
  chill: ["right on track bestie, keep it cute", "balanced. as all things should be", "no notes. carry on"],
  nervous: ["okay slightly faster than planned…", "lil spicy this month, ease up?", "the budget is sweating a bit"],
  shook: ["bestie WHAT. slow down", "the math is not mathing", "we need to talk about the swiggy situation"],
  broke: ["it's giving broke. budget's gone", "i'm on the floor. literally", "we ran out. it's over (till next month)"],
  party: ["LET'S GOOO", "big W"],
  thinking: ["hmm let me cook", "thinking…"],
};

export function questImpact(amount: number, quests: Quest[]) {
  const open = quests.filter((q) => q.saved < q.target);
  if (!open.length) return null;
  const q = open.reduce((a, b) => (b.target - b.saved > a.target - a.saved ? b : a));
  return { quest: q, pct: (amount / q.target) * 100 };
}
