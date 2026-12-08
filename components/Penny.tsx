"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Mood } from "@/lib/types";

/**
 * Penny — a hand-built rubber-hose ₹ coin. Every part is its own vector so it can move:
 * eyes follow the pointer, lids blink, brows/mouth/arms change per mood, squash on tap.
 * Pure SVG + CSS (keyframes live in app/globals.css under "Penny").
 */

const INK = "#141414";
const GOLD = "#FFD43B";
const GOLD_DARK = "#E9A100";
const PINK = "#FF90E8";
const LIME = "#B8F25B";
const MOUTH = "#5A1717";

type Pose = { l: number; r: number; anim?: string; body?: number };
const POSES: Record<Mood, Pose> = {
  happy: { l: 12, r: -150, anim: "wave" },
  chill: { l: 6, r: -6, anim: "sway" },
  nervous: { l: -18, r: 18, anim: "fidget" },
  shook: { l: 150, r: -150, anim: "panic" },
  broke: { l: -4, r: 4, body: 9 },
  party: { l: 145, r: -145, anim: "party" },
  thinking: { l: 8, r: 62 },
};

const EYE = { l: { cx: 96, cy: 108 }, r: { cx: 144, cy: 108 }, rx: 18, ry: 22 };

export default function Penny({
  mood = "chill",
  size = 200,
  bounce = 0,
  className = "",
  style,
  onClick,
  followPointer = true,
}: {
  mood?: Mood;
  size?: number;
  /** change this number to make Penny do a little boing */
  bounce?: number;
  className?: string;
  style?: CSSProperties;
  onClick?: () => void;
  followPointer?: boolean;
}) {
  const ref = useRef<SVGSVGElement>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [blink, setBlink] = useState(false);
  const [boing, setBoing] = useState(0);

  // eyes follow the pointer
  useEffect(() => {
    if (!followPointer) return;
    const move = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const b = el.getBoundingClientRect();
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height * 0.4;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const d = Math.max(1, Math.hypot(dx, dy));
      const k = Math.min(1, d / 220);
      setGaze({ x: (dx / d) * 7 * k, y: (dy / d) * 7 * k });
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [followPointer]);

  // blink every few seconds (sometimes a double blink)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        setBlink(true);
        setTimeout(() => setBlink(false), 130);
        if (Math.random() < 0.25) setTimeout(() => { setBlink(true); setTimeout(() => setBlink(false), 120); }, 260);
        loop();
      }, 2200 + Math.random() * 2600);
    };
    loop();
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (bounce) setBoing((b) => b + 1);
  }, [bounce]);

  const pose = POSES[mood];
  const openEyes = mood !== "happy" && mood !== "party" && mood !== "broke";
  // how far the eyelid comes down (0 open .. 46 closed)
  const lid = blink ? 46 : mood === "nervous" ? 14 : mood === "chill" ? 6 : mood === "thinking" ? 10 : 0;
  const g = mood === "thinking" ? { x: 5, y: -7 } : mood === "broke" ? { x: 0, y: 0 } : gaze;
  const pupilR = mood === "shook" ? 5.5 : 8.5;
  const eyeScale = mood === "shook" ? 1.12 : 1;

  const handle = () => {
    setBoing((b) => b + 1);
    onClick?.();
  };

  const arm = (side: "l" | "r") => {
    const s = side === "l" ? { x: 46, y: 130 } : { x: 194, y: 130 };
    const dir = side === "l" ? -1 : 1;
    const deg = side === "l" ? pose.l : pose.r;
    return (
      <g style={{ transformBox: "view-box", transformOrigin: `${s.x}px ${s.y}px`, transform: `rotate(${deg}deg)`, transition: "transform .45s cubic-bezier(.34,1.56,.64,1)" }}>
        <g className={pose.anim ? `penny-arm-${pose.anim}-${side}` : ""} style={{ transformBox: "view-box", transformOrigin: `${s.x}px ${s.y}px` }}>
          <path d={`M${s.x} ${s.y} C ${s.x + dir * 10} ${s.y + 18}, ${s.x + dir * 16} ${s.y + 34}, ${s.x + dir * 10} ${s.y + 52}`} stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round" />
          {/* glove */}
          <g transform={`translate(${s.x + dir * 10} ${s.y + 62}) scale(1.25)`}>
            <path d="M-11 -6 C -13 4, -7 13, 1 13 C 9 13, 13 5, 11 -4 C 9 -11, -8 -12, -11 -6 Z" fill="#fff" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
            <path d={`M${dir * 4} 2 L ${dir * 4} 8 M ${dir * -2} 3 L ${dir * -2} 9`} stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
            <rect x={-9} y={-12} width={18} height={6} rx={3} fill="#fff" stroke={INK} strokeWidth={3} />
          </g>
        </g>
      </g>
    );
  };

  const eyeBlock = (side: "l" | "r") => {
    const e = EYE[side];
    const id = `penny-eye-${side}-${size}`;
    return (
      <g style={{ transformBox: "fill-box", transformOrigin: "center", transform: `scale(${eyeScale})`, transition: "transform .25s" }}>
        <clipPath id={id}>
          <ellipse cx={e.cx} cy={e.cy} rx={EYE.rx} ry={EYE.ry} />
        </clipPath>
        <ellipse cx={e.cx} cy={e.cy} rx={EYE.rx} ry={EYE.ry} fill="#fff" />
        <g clipPath={`url(#${id})`}>
          <g style={{ transform: `translate(${g.x}px, ${g.y}px)`, transition: "transform .12s ease-out" }}>
            <circle cx={e.cx} cy={e.cy + 3} r={pupilR} fill={INK} />
            <circle cx={e.cx - 3} cy={e.cy - 1} r={mood === "shook" ? 1.8 : 3} fill="#fff" />
          </g>
          {/* eyelid slides down from above */}
          <g style={{ transform: `translateY(${lid}px)`, transition: blink ? "transform .06s" : "transform .3s ease" }}>
            <rect x={e.cx - 22} y={e.cy - 72} width={44} height={50} fill={GOLD} />
            <line x1={e.cx - 22} x2={e.cx + 22} y1={e.cy - 22} y2={e.cy - 22} stroke={INK} strokeWidth={4} />
          </g>
        </g>
        <ellipse cx={e.cx} cy={e.cy} rx={EYE.rx} ry={EYE.ry} fill="none" stroke={INK} strokeWidth={4} />
      </g>
    );
  };

  const brows = () => {
    const tilt = { happy: [-6, 6, -4], chill: [0, 0, 0], nervous: [14, -14, -2], shook: [-4, 4, -10], broke: [10, -10, 2], party: [-8, 8, -6], thinking: [6, -14, -4] }[mood];
    return (
      <>
        <path d="M80 80 Q 94 72 108 78" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round"
          style={{ transformBox: "fill-box", transformOrigin: "center", transform: `translateY(${tilt[2]}px) rotate(${tilt[0]}deg)`, transition: "transform .3s" }} />
        <path d="M132 78 Q 146 72 160 80" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round"
          style={{ transformBox: "fill-box", transformOrigin: "center", transform: `translateY(${mood === "thinking" ? -10 : tilt[2]}px) rotate(${tilt[1]}deg)`, transition: "transform .3s" }} />
      </>
    );
  };

  const mouth = () => {
    switch (mood) {
      case "happy":
      case "party":
        return (
          <g>
            <clipPath id={`penny-mouth-${size}`}>
              <path d="M90 140 Q 120 186 150 140 Q 120 150 90 140 Z" />
            </clipPath>
            <path d="M90 140 Q 120 186 150 140 Q 120 150 90 140 Z" fill={MOUTH} />
            <g clipPath={`url(#penny-mouth-${size})`}>
              <ellipse cx={120} cy={170} rx={16} ry={9} fill="#FF6B8B" />
              <path d="M88 138 Q 120 150 152 138 L 152 150 Q 120 160 88 150 Z" fill="#fff" />
              <path d="M110 146 L110 156 M120 147 L120 158 M130 146 L130 156" stroke={INK} strokeWidth={1.8} />
            </g>
            <path d="M90 140 Q 120 186 150 140 Q 120 150 90 140 Z" fill="none" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
          </g>
        );
      case "chill":
        return (
          <g>
            <path d="M100 146 Q 120 164 142 144" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
            <path d="M139 141 Q 144 144 146 140" stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
          </g>
        );
      case "nervous":
        return <path d="M100 154 q5 -6 10 0 t10 0 t10 0 t10 0" stroke={INK} strokeWidth={4.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />;
      case "shook":
        return <ellipse cx={120} cy={156} rx={10} ry={13} fill={MOUTH} stroke={INK} strokeWidth={4} className="penny-gasp" />;
      case "broke":
        return (
          <g>
            <path d="M102 150 L 138 150" stroke={INK} strokeWidth={5} strokeLinecap="round" />
            <path d="M120 150 L 120 162 Q 126 172 132 162 L 132 150" fill="#FF6B8B" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
          </g>
        );
      case "thinking":
        return <path d="M110 154 Q 122 148 134 155" stroke={INK} strokeWidth={4.5} fill="none" strokeLinecap="round" />;
    }
  };

  const tilt = pose.body ?? 0;

  return (
    <svg
      ref={ref}
      viewBox="0 -24 240 304"
      width={size}
      height={(size * 304) / 240}
      className={`penny select-none ${onClick ? "cursor-pointer" : ""} ${className}`}
      style={style}
      onClick={handle}
      role="img"
      aria-label={`Penny the coin, feeling ${mood}`}
    >
      {/* ground shadow */}
      <ellipse cx={120} cy={266} rx={50} ry={7} fill={INK} opacity={0.14} className={mood === "broke" ? "" : "penny-shadow"} />

      <g key={boing} className="penny-boing" style={{ transformBox: "view-box", transformOrigin: "120px 260px" }}>
        <g className={mood === "broke" ? "" : mood === "party" ? "penny-hop" : mood === "shook" ? "penny-shake" : "penny-bob"} style={{ transformBox: "view-box", transformOrigin: "120px 260px" }}>
          <g style={{ transformBox: "view-box", transformOrigin: "120px 250px", transform: `rotate(${tilt}deg)`, transition: "transform .6s cubic-bezier(.34,1.56,.64,1)" }}>
            {/* legs */}
            <path d="M101 186 C 98 210, 92 226, 94 247" stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round" />
            <path d="M139 186 C 142 210, 148 226, 146 247" stroke={INK} strokeWidth={7} fill="none" strokeLinecap="round" />
            {/* sneakers */}
            {[1, -1].map((m) => (
              <g key={m} transform={m === -1 ? "translate(240 0) scale(-1 1)" : undefined}>
                <path d="M104 246 C 104 238, 92 236, 84 240 C 70 244, 66 254, 72 258 L 106 258 C 108 254, 106 249, 104 246 Z" fill={PINK} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
                <path d="M70 258 L 107 258 L 107 264 Q 88 266 70 263 Z" fill="#fff" stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
                <path d="M88 242 L 94 248 M 82 245 L 88 251" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
              </g>
            ))}

            {arm("l")}
            {mood !== "thinking" && arm("r")}

            {/* sprout */}
            <g style={{ transformBox: "view-box", transformOrigin: "120px 46px", transform: `rotate(${mood === "broke" ? 64 : 0}deg)`, transition: "transform .8s cubic-bezier(.34,1.56,.64,1)" }}>
              <g className="penny-sprout" style={{ transformBox: "view-box", transformOrigin: "120px 46px" }}>
                <path d="M120 46 C 120 36, 122 29, 126 22" stroke={INK} strokeWidth={4} fill="none" strokeLinecap="round" />
                <path d="M124 27 C 110 12, 93 15, 95 26 C 100 35, 116 34, 124 27 Z" fill={LIME} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
                <path d="M126 22 C 137 5, 157 7, 155 19 C 150 30, 135 31, 126 22 Z" fill={LIME} stroke={INK} strokeWidth={3.5} strokeLinejoin="round" />
                <path d="M100 25 Q 110 25 120 28 M 132 19 Q 141 16 150 16" stroke={INK} strokeWidth={1.8} fill="none" strokeLinecap="round" opacity={0.55} />
              </g>
            </g>

            {/* coin: edge (thickness) then face */}
            <circle cx={127} cy={123} r={78} fill={GOLD_DARK} stroke={INK} strokeWidth={5} />
            <circle cx={120} cy={120} r={78} fill={GOLD} stroke={INK} strokeWidth={5} />
            <circle cx={120} cy={120} r={65} fill="none" stroke={GOLD_DARK} strokeWidth={3.5} strokeDasharray="1 7.4" strokeLinecap="round" />
            {/* shine */}
            <path d="M66 92 A 60 60 0 0 1 92 62" stroke="#fff" strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.85} />
            <circle cx={60} cy={108} r={3.6} fill="#fff" opacity={0.85} />
            {/* ₹ stamp */}
            <text x={176} y={176} fontSize={22} fontWeight={900} fill={GOLD_DARK} textAnchor="middle" style={{ fontFamily: "Archivo Black, sans-serif" }}>₹</text>

            {/* cheeks */}
            <ellipse cx={76} cy={140} rx={11} ry={6.5} fill={PINK} opacity={mood === "broke" ? 0.3 : 0.85} />
            <ellipse cx={164} cy={140} rx={11} ry={6.5} fill={PINK} opacity={mood === "broke" ? 0.3 : 0.85} />

            {/* eyes */}
            {openEyes ? (
              <>
                {eyeBlock("l")}
                {eyeBlock("r")}
              </>
            ) : mood === "broke" ? (
              <g stroke={INK} strokeWidth={5.5} strokeLinecap="round">
                <path d="M84 98 L 106 120 M 106 98 L 84 120" />
                <path d="M134 98 L 156 120 M 156 98 L 134 120" />
              </g>
            ) : (
              <g stroke={INK} strokeWidth={5.5} fill="none" strokeLinecap="round">
                <path d="M80 114 Q 96 92 112 114" />
                <path d="M128 114 Q 144 92 160 114" />
              </g>
            )}
            {mood !== "broke" && brows()}
            {mouth()}

            {/* sweat drop */}
            {(mood === "nervous" || mood === "shook") && (
              <path className="penny-sweat" d="M172 78 C 168 86, 164 92, 168 97 C 172 101, 179 98, 178 92 C 178 87, 175 83, 172 78 Z" fill="#8FD3FF" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
            )}
            {mood === "thinking" && arm("r")}
          </g>
        </g>
      </g>
      {mood === "party" && (
        <g className="penny-confetti">
          <rect x={20} y={40} width={10} height={6} rx={2} fill={PINK} stroke={INK} strokeWidth={2} />
          <rect x={206} y={56} width={10} height={6} rx={2} fill={LIME} stroke={INK} strokeWidth={2} />
          <circle cx={30} cy={120} r={5} fill="#8FD3FF" stroke={INK} strokeWidth={2} />
          <circle cx={214} cy={130} r={5} fill="#C9A7FF" stroke={INK} strokeWidth={2} />
          <path d="M200 20 l4 8 8 1 -6 6 2 8 -8 -4 -8 4 2 -8 -6 -6 8 -1 Z" fill={GOLD} stroke={INK} strokeWidth={2} />
        </g>
      )}
    </svg>
  );
}
