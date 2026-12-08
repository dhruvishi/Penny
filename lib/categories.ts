import type { CategoryId, Tag } from "./types";

export const CATEGORIES: Record<CategoryId, { label: string; emoji: string; color: string }> = {
  food: { label: "Food & Drinks", emoji: "🍜", color: "#FF9F5A" },
  groceries: { label: "Groceries", emoji: "🥦", color: "#B8F25B" },
  shopping: { label: "Shopping", emoji: "🛍️", color: "#FF90E8" },
  rides: { label: "Rides", emoji: "🛺", color: "#8FD3FF" },
  "going-out": { label: "Going Out", emoji: "🪩", color: "#C9A7FF" },
  bills: { label: "Bills", emoji: "🧾", color: "#FFE066" },
  subscriptions: { label: "Subscriptions", emoji: "📺", color: "#FF7B7B" },
  health: { label: "Health", emoji: "💊", color: "#7EE0B5" },
  study: { label: "Study", emoji: "📚", color: "#A0C4FF" },
  other: { label: "Other", emoji: "🌀", color: "#E8E1D3" },
};

export const TAGS: Record<Tag, { label: string; emoji: string; color: string; blurb: string }> = {
  need: { label: "Need", emoji: "✅", color: "#B8F25B", blurb: "rent, rides, real food" },
  want: { label: "Want", emoji: "👀", color: "#FFE066", blurb: "nice to have, fair enough" },
  vibes: { label: "Pure Vibes", emoji: "✨", color: "#FF90E8", blurb: "did not need. loved it." },
};
