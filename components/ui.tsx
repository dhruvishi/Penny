"use client";
import { AnimatePresence, motion, animate, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

type Tone = "ink" | "lime" | "pink" | "paper" | "butter" | "sky" | "lilac" | "tangerine";
const TONE: Record<Tone, string> = {
  ink: "bg-ink text-cream",
  lime: "bg-lime text-ink",
  pink: "bg-pink text-ink",
  paper: "bg-paper text-ink",
  butter: "bg-butter text-ink",
  sky: "bg-sky text-ink",
  lilac: "bg-lilac text-ink",
  tangerine: "bg-tangerine text-ink",
};

export function Button({
  tone = "ink",
  size = "md",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: "sm" | "md" | "lg" }) {
  const sz = size === "lg" ? "h-14 px-6 text-lg" : size === "sm" ? "h-9 px-3 text-sm" : "h-12 px-5 text-base";
  return (
    <button
      {...rest}
      className={`brut press inline-flex items-center justify-center gap-2 font-bold disabled:opacity-40 disabled:pointer-events-none ${TONE[tone]} ${sz} ${className}`}
      style={{ borderRadius: 14, ...rest.style }}
    >
      {children}
    </button>
  );
}

export function Card({ className = "", children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={`brut bg-paper ${onClick ? "press cursor-pointer" : ""} ${className}`}>
      {children}
    </div>
  );
}

export function Chip({ children, active, onClick, color, className = "" }: { children: ReactNode; active?: boolean; onClick?: () => void; color?: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`brut-sm press inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-1.5 text-sm font-semibold ${active ? "" : "bg-paper"} ${className}`}
      style={{ background: active ? color ?? "var(--color-lime)" : undefined, borderRadius: 999 }}
    >
      {children}
    </button>
  );
}

/** chunky sticker label, slightly rotated */
export function Sticker({ children, color = "var(--color-pink)", rotate = -4, className = "" }: { children: ReactNode; color?: string; rotate?: number; className?: string }) {
  return (
    <span
      className={`brut-sm inline-block px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide ${className}`}
      style={{ background: color, transform: `rotate(${rotate}deg)`, borderRadius: 8 }}
    >
      {children}
    </span>
  );
}

const AVATAR_COLORS = ["#FF90E8", "#B8F25B", "#8FD3FF", "#C9A7FF", "#FFE066", "#FF9F5A", "#7EE0B5"];
export function avatarColor(name: string) {
  if (name === "You") return "#FFD43B";
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
export function Avatar({ name, size = 34, ring, className = "" }: { name: string; size?: number; ring?: boolean; className?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 border-ink font-extrabold ${ring ? "ring-2 ring-ink ring-offset-2 ring-offset-cream" : ""} ${className}`}
      style={{ width: size, height: size, background: avatarColor(name), fontSize: size * 0.42 }}
      title={name}
    >
      {name === "You" ? "me" : name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function Sheet({ open, onClose, children, title }: { open: boolean; onClose: () => void; children: ReactNode; title?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div className="absolute inset-0 bg-ink/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            className="relative max-h-[92dvh] w-full max-w-[440px] overflow-y-auto rounded-t-[28px] border-[2.5px] border-b-0 border-ink bg-cream px-5 pb-8 pt-3"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, i) => i.offset.y > 120 && onClose()}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-ink/25" />
            {title && <div className="display mb-4 text-2xl">{title}</div>}
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function CountUp({ value, format, duration = 1.1, className }: { value: number; format: (n: number) => string; duration?: number; className?: string }) {
  const mv = useMotionValue(0);
  const text = useTransform(mv, (v) => format(v));
  const [, force] = useState(0);
  useEffect(() => {
    const c = animate(mv, value, { duration, ease: [0.16, 1, 0.3, 1] });
    return c.stop;
  }, [value, duration, mv]);
  useEffect(() => text.on("change", () => force((x) => x + 1)), [text]);
  return <span className={className}>{text.get()}</span>;
}

/** chunky progress bar; `marker` draws a "you should be here" tick (0..1) */
export function Meter({ value, color = "var(--color-lime)", marker, height = 26 }: { value: number; color?: string; marker?: number; height?: number }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="brut-sm relative overflow-hidden bg-paper" style={{ height, borderRadius: 999 }}>
      <motion.div
        className="absolute inset-y-0 left-0 border-r-2 border-ink"
        style={{ background: color, borderRadius: 999 }}
        initial={{ width: 0 }}
        animate={{ width: `${v * 100}%` }}
        transition={{ type: "spring", damping: 20, stiffness: 90 }}
      />
      <div className="stripes absolute inset-0 opacity-[0.07]" />
      {marker !== undefined && (
        <div className="absolute inset-y-[-2px] w-[3px] bg-ink" style={{ left: `calc(${Math.min(1, marker) * 100}% - 1.5px)` }}>
          <div className="absolute -top-0 left-1/2 h-0 w-0 -translate-x-1/2 border-x-[5px] border-t-[6px] border-x-transparent border-t-ink" />
        </div>
      )}
    </div>
  );
}

export function Ring({ value, size = 64, stroke = 9, color = "var(--color-lime)", children }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth={stroke + 4} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#efe6d2" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ type: "spring", damping: 22, stiffness: 70 }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function SpeechBubble({ children, className = "", tail = "left" }: { children: ReactNode; className?: string; tail?: "left" | "bottom" }) {
  return (
    <div className={`relative ${className}`}>
      <div className="brut-sm relative z-10 bg-paper px-3.5 py-2.5 text-[15px] font-semibold leading-snug" style={{ borderRadius: 16 }}>
        {children}
      </div>
      {tail === "left" ? (
        <svg className="absolute -left-[13px] bottom-4 z-20" width="16" height="18" viewBox="0 0 16 18">
          <path d="M16 1 L 2 9 L 16 15" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg className="absolute -bottom-[13px] left-8 z-20" width="18" height="16" viewBox="0 0 18 16">
          <path d="M1 0 L 9 14 L 15 0" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}
