// Hand-drawn-ish nav icons (2.5px strokes to match the brutalist borders)
const base = { width: 26, height: 26, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

export const IconHome = ({ filled }: { filled?: boolean }) => (
  <svg {...base}><path d="M3.5 10.5 12 3.5l8.5 7V20a1 1 0 0 1-1 1h-5v-6h-5v6h-5a1 1 0 0 1-1-1z" fill={filled ? "var(--color-lime)" : "none"} /></svg>
);
export const IconSplit = ({ filled }: { filled?: boolean }) => (
  <svg {...base}><path d="M5 2.8h14v18.4l-2.4-1.6-2.3 1.6-2.3-1.6-2.3 1.6-2.3-1.6L5 21.2z" fill={filled ? "var(--color-pink)" : "none"} /><path d="M8.5 8h7M8.5 12h7M8.5 16h4" /></svg>
);
export const IconQuest = ({ filled }: { filled?: boolean }) => (
  <svg {...base}><path d="M5 21V4" /><path d="M5 4.5c4-2.5 7 2 14 0v9c-7 2-10-2.5-14 0z" fill={filled ? "var(--color-sky)" : "none"} /></svg>
);
export const IconChat = ({ filled }: { filled?: boolean }) => (
  <svg {...base}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-5 4.5V16a2.5 2.5 0 0 1-1-2z" fill={filled ? "var(--color-lilac)" : "none"} /><path d="M8.5 9.5h.01M12 9.5h.01M15.5 9.5h.01" strokeWidth={3.2} /></svg>
);
export const IconPlus = () => (
  <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round"><path d="M12 4.5v15M4.5 12h15" /></svg>
);
export const IconCamera = () => (
  <svg {...base} width={20} height={20}><path d="M4 8a2 2 0 0 1 2-2h1.5L9 3.8h6L16.5 6H18a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><circle cx="12" cy="12.5" r="3.6" /></svg>
);
export const IconBack = () => (
  <svg {...base} width={22} height={22}><path d="M15 5l-7 7 7 7" /></svg>
);
export const IconClose = () => (
  <svg {...base} width={22} height={22}><path d="M6 6l12 12M18 6 6 18" /></svg>
);
export const IconShare = () => (
  <svg {...base} width={20} height={20}><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
);
