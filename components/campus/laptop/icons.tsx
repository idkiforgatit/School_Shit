import type { ReactNode } from "react";
import { cx } from "@/utils/cx";

/** The laptop's own colours, from `.recess-os` in app/campus.css. Only for icons, wallpapers and pictures in the games. */
export const C = {
  ink: "var(--os-ink)", plum: "var(--os-plum)", berry: "var(--os-berry)", coral: "var(--os-coral)", peach: "var(--os-peach)",
  yellow: "var(--os-yellow)", butter: "var(--os-butter)", cream: "var(--os-cream)", mint: "var(--os-mint)", teal: "var(--os-teal)",
  sea: "var(--os-sea)", leaf: "var(--os-leaf)", green: "var(--os-green)", wood: "var(--os-wood)", sky: "var(--os-sky)",
  lilac: "var(--os-lilac)", stone: "var(--os-stone)", night: "var(--os-night)", deep: "var(--os-deep)",
};

export type AppId =
  | "notes" | "cards" | "homework" | "timer" | "calculator" | "graphs" | "elements"
  | "wikipedia" | "paint" | "sounds" | "2048" | "mines" | "snake" | "settings";

const line = { fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Each on a 64 × 64 tile. */
const ART: Record<AppId, { tile: string; art: ReactNode }> = {
  notes: {
    tile: C.yellow,
    art: (
      <>
        <g transform="rotate(-6 30 32)">
          <rect x={14} y={11} width={31} height={41} rx={5} fill={C.cream} />
          <path d="M21 21h17M21 29h17M21 37h9" {...line} stroke={C.plum} strokeWidth={3} opacity={0.35} />
        </g>
        <g transform="translate(43 35) rotate(38)">
          <path d="M-5 9 0 20 5 9z" fill={C.butter} />
          <path d="M-2.3 15 0 20l2.3-5z" fill={C.plum} />
          <path d="M-5-16H5V9H-5z" fill={C.coral} />
          <path d="M0-16h5V9H0z" fill={C.berry} opacity={0.45} />
          <path d="M-5-15v-3a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v3z" fill={C.plum} />
        </g>
      </>
    ),
  },
  cards: {
    tile: C.berry,
    art: (
      <>
        <rect x={16} y={13} width={27} height={37} rx={6} fill={C.peach} transform="rotate(-15 30 46)" />
        <g transform="rotate(9 34 46)">
          <rect x={22} y={13} width={27} height={37} rx={6} fill={C.cream} />
          <path d="m35.5 21.5 3.1 6.6 7.2.9-5.3 5 1.4 7.2-6.4-3.5-6.4 3.5 1.4-7.2-5.3-5 7.2-.9z" fill={C.yellow} />
        </g>
      </>
    ),
  },
  homework: {
    tile: C.teal,
    art: (
      <>
        <rect x={13} y={12} width={38} height={43} rx={7} fill={C.wood} />
        <rect x={18} y={17} width={28} height={33} rx={3} fill={C.cream} />
        <rect x={23} y={8} width={18} height={10} rx={4} fill={C.yellow} />
        <path d="m22 27 3 3 5-6M22 40l3 3 5-6" {...line} stroke={C.green} strokeWidth={3.5} />
        <path d="M35 28h6M35 41h6" {...line} stroke={C.plum} strokeWidth={3} opacity={0.35} />
      </>
    ),
  },
  timer: {
    tile: C.coral,
    art: (
      <>
        <path d="m20 47-5 7M44 47l5 7" {...line} stroke={C.plum} strokeWidth={5} />
        <circle cx={18} cy={17} r={7.5} fill={C.yellow} />
        <circle cx={46} cy={17} r={7.5} fill={C.yellow} />
        <circle cx={32} cy={33} r={20} fill={C.plum} />
        <circle cx={32} cy={33} r={15} fill={C.cream} />
        <path d="M32 24v9l6.5 4" {...line} stroke={C.berry} strokeWidth={4} />
      </>
    ),
  },
  calculator: {
    tile: C.night,
    art: (
      <>
        <rect x={14} y={8} width={36} height={48} rx={8} fill={C.cream} />
        <rect x={19} y={13} width={26} height={12} rx={3.5} fill={C.teal} />
        <path d="M36 19h5" {...line} stroke={C.mint} strokeWidth={3} />
        {[0, 1, 2].flatMap((row) =>
          [0, 1].map((col) => <rect key={`${row}${col}`} x={19 + col * 9.5} y={29 + row * 7.8} width={7} height={5.8} rx={2} fill={C.plum} opacity={0.35} />),
        )}
        <rect x={38} y={29} width={7} height={5.8} rx={2} fill={C.coral} />
        <rect x={38} y={36.8} width={7} height={13.6} rx={2.5} fill={C.yellow} />
      </>
    ),
  },
  graphs: {
    tile: C.cream,
    art: (
      <>
        <path d="M28 11v40M41 11v40M15 24h38M15 37h38" {...line} stroke={C.plum} strokeWidth={2} opacity={0.14} />
        <path d="M15 11v40h38" {...line} stroke={C.plum} strokeWidth={4.5} />
        <path d="M19 44c9 0 9-25 17-25s6 14 16 12" {...line} stroke={C.berry} strokeWidth={5.5} />
        <circle cx={36} cy={19} r={5.5} fill={C.yellow} stroke={C.cream} strokeWidth={2.5} />
      </>
    ),
  },
  elements: {
    tile: C.lilac,
    art: (
      <>
        <path d="M25 12h14v13l11 20.5A7 7 0 0 1 43.8 56H20.2A7 7 0 0 1 14 45.5L25 25z" fill={C.cream} />
        <path d="M21.3 36h21.4l4 7.8A5 5 0 0 1 42.3 52H21.7a5 5 0 0 1-4.4-8.2z" fill={C.teal} />
        <rect x={21} y={8} width={22} height={7} rx={3.5} fill={C.butter} />
        <circle cx={28} cy={45} r={3} fill={C.mint} />
        <circle cx={36} cy={41} r={2.2} fill={C.mint} />
        <circle cx={32} cy={29} r={2.6} fill={C.teal} />
      </>
    ),
  },
  wikipedia: {
    tile: C.sky,
    art: (
      <>
        <path d="M45 10a24 24 0 0 1-9 38.5M34 49v5M23 55h22" {...line} stroke={C.wood} strokeWidth={5} />
        <circle cx={29} cy={28} r={17.5} fill={C.teal} />
        <path d="M17 21c3-6 10-8 14-6s0 5-4 6-2 6-6 6-6-3-4-6zM33 26c4-3 10-1 10 2s-4 10-8 10-3-4-2-6-2-4 0-6zM18 35c2-2 6 0 6 2s-2 3-3.5 2-3.5-3-2.5-4z" fill={C.leaf} />
      </>
    ),
  },
  paint: {
    tile: C.mint,
    art: (
      <>
        <path d="M31 10C17 10 8 20 8 31.5S17 54 29 54c5 0 6.5-3.5 5.5-7s.5-7 6-7H46c5.5 0 9-4 9-9C55 19 45 10 31 10z" fill={C.wood} />
        <circle cx={19} cy={31} r={4.5} fill={C.coral} />
        <circle cx={26} cy={20} r={4.5} fill={C.yellow} />
        <circle cx={38} cy={19} r={4.5} fill={C.cream} />
        <circle cx={47} cy={28} r={4.5} fill={C.sky} />
        <circle cx={23} cy={43} r={4.5} fill={C.leaf} />
      </>
    ),
  },
  sounds: {
    tile: C.plum,
    art: (
      <>
        <path d="M14 38v-5a18 18 0 0 1 36 0v5" {...line} stroke={C.yellow} strokeWidth={6} />
        <rect x={9} y={33} width={13} height={20} rx={6} fill={C.coral} />
        <rect x={42} y={33} width={13} height={20} rx={6} fill={C.coral} />
        <path d="M27 41v4M32 36v14M37 41v4" {...line} stroke={C.mint} strokeWidth={3.5} />
      </>
    ),
  },
  "2048": {
    tile: C.wood,
    art: (
      <>
        {([["2", 10, 9, C.cream, C.plum], ["4", 33, 9, C.butter, C.plum], ["8", 10, 32, C.peach, C.plum], ["16", 33, 32, C.coral, C.cream]] as const).map(([n, x, y, back, ink]) => (
          <g key={n}>
            <rect x={x} y={y} width={21} height={21} rx={5.5} fill={back} />
            <text x={x + 10.5} y={y + 15.8} textAnchor="middle" fontSize={14} fontWeight={700} fill={ink} className="font-display">
              {n}
            </text>
          </g>
        ))}
      </>
    ),
  },
  mines: {
    tile: C.green,
    art: (
      <>
        <path d="M9 52c2-10 11-15 23-15s21 5 23 15a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2z" fill={C.leaf} />
        <path d="M27 11v34" {...line} stroke={C.cream} strokeWidth={4.5} />
        <path d="M29 11.5 49 20a1.5 1.5 0 0 1 0 2.7L29 31z" fill={C.coral} />
      </>
    ),
  },
  snake: {
    tile: C.leaf,
    art: (
      <g transform="translate(-3)">
        <path d="M14 50h22a8.5 8.5 0 0 0 0-17H25a8.5 8.5 0 0 1 0-17h14" {...line} stroke={C.green} strokeWidth={10} />
        <path d="M46 17h6l3-2.5M52 17l3 2.5" {...line} stroke={C.berry} strokeWidth={2.5} />
        <circle cx={40} cy={16.5} r={8} fill={C.green} />
        <circle cx={41} cy={13} r={3} fill={C.cream} />
        <circle cx={42} cy={13} r={1.5} fill={C.ink} />
        <circle cx={53} cy={36} r={5.5} fill={C.coral} />
        <path d="M53 31c0-3 2-4 4-4" {...line} stroke={C.wood} strokeWidth={2.5} />
      </g>
    ),
  },
  settings: {
    tile: C.stone,
    art: (
      <>
        <circle cx={32} cy={31} r={18.5} fill="none" stroke={C.cream} strokeWidth={8} strokeDasharray="7.265 7.265" transform="rotate(-11 32 31)" />
        <circle cx={32} cy={31} r={12} fill="none" stroke={C.cream} strokeWidth={9} />
        <circle cx={32} cy={31} r={5} fill={C.coral} />
      </>
    ),
  },
};

/** An app's icon: a small drawing on a tile with a thick lower edge, like a key you can press. */
export function AppIcon({ id, className }: { id: AppId; className?: string }) {
  const { tile, art } = ART[id];
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cx("size-7 shrink-0", className)}>
      <rect width={64} height={64} rx={18} fill={tile} />
      {art}
      <path d="M0 42v4a18 18 0 0 0 18 18h28a18 18 0 0 0 18-18v-4a18 18 0 0 1-18 18H18A18 18 0 0 1 0 42z" fill={C.ink} opacity={0.28} />
    </svg>
  );
}
