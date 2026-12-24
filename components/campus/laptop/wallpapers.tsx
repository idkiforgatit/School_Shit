import { memo, type ReactNode, useId } from "react";
import { useDirection } from "@/components/foundations/direction/direction";
import { cx } from "@/utils/cx";
import { later } from "../say";
import { C } from "./icons";

/**
 * Drawn scenes, 1600 × 1000, cut off at the sides to fit. A phone sees only the middle third, so that has to be worth
 * looking at. Everything is dark on the left, where the names of the apps are. In Hebrew those are on the right, and it is
 * drawn the other way round.
 */

/** The same "random" number between 0 and 1 for the same n, so a picture never changes. */
const luck = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};
const many = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
const round = Math.round;

/** The height of a rolling hill at x. */
const roll = (y: number, high: number, long: number, start: number) => (x: number) =>
  round(y + high * Math.sin(x / long + start) + high * 0.4 * Math.sin((x / long) * 2.3 + start * 1.7));
const under = (top: (x: number) => number) => `M0 1000V${top(0)}${many(80, (i) => `L${(i + 1) * 20} ${top((i + 1) * 20)}`).join("")}V1000z`;

/** Mountains with sharp tops. */
const peaks = (y: number, high: number, step: number, seed: number) =>
  `M0 1000V${y}${many(Math.ceil(1600 / step) + 1, (i) => `L${round((i + 0.5) * step)} ${round(y - high * (0.45 + 0.55 * luck(seed + i)))}L${(i + 1) * step} ${round(y - high * 0.25 * luck(seed + i + 50))}`).join("")}V1000z`;

/** A pine tree standing on (x, y). */
const pine = (x: number, y: number, h: number) => {
  const w = h * 0.24;
  const layer = (top: number, bottom: number, wide: number) => `M${round(x - w * wide)} ${round(y - h * bottom)}L${round(x)} ${round(y - h * top)}L${round(x + w * wide)} ${round(y - h * bottom)}z`;
  return `${layer(1, 0.62, 0.6)}${layer(0.82, 0.36, 0.82)}${layer(0.6, 0.08, 1)}M${round(x - h * 0.03)} ${round(y - h * 0.1)}h${round(h * 0.06) || 1}V${round(y + 6)}h-${round(h * 0.06) || 1}z`;
};
const pines = (n: number, top: (x: number) => number, h: number, seed: number) =>
  many(n, (i) => {
    const x = round((i + luck(seed + i)) * (1600 / n));
    return pine(x, top(x) + 8, h * (0.7 + 0.6 * luck(seed + i + 90)));
  }).join("");

const Stars = ({ n, to, seed = 0 }: { n: number; to: number; seed?: number }) => (
  <>
    {many(n, (i) => (
      <circle key={i} cx={round(luck(seed + i) * 1600)} cy={round(luck(seed + i + 300) * to)} r={luck(seed + i + 600) > 0.86 ? 3.5 : 1.6} fill={i % 7 ? C.cream : C.butter} opacity={0.35 + round(luck(seed + i + 900) * 6) / 10} />
    ))}
  </>
);

const Cloud = ({ x, y, size = 1, fill = C.cream, opacity = 0.5 }: { x: number; y: number; size?: number; fill?: string; opacity?: number }) => (
  <path transform={`translate(${x} ${y}) scale(${size})`} fill={fill} opacity={opacity} d="M20 50a20 20 0 0 1 4-39.6 34 34 0 0 1 62-6A28 28 0 0 1 128 14a18 18 0 0 1 4 36z" />
);

const Sky = ({ id, colours }: { id: string; colours: string[] }) => (
  <>
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      {colours.map((colour, i) => (
        <stop key={i} offset={i / (colours.length - 1)} stopColor={colour} />
      ))}
    </linearGradient>
    <rect width={1600} height={1000} fill={`url(#${id})`} />
  </>
);

/* ---------- the scenes ---------- */

function Sunset({ id }: { id: string }) {
  const [far, mid, near, front] = [roll(640, 34, 260, 1), roll(720, 40, 210, 3.4), roll(800, 44, 240, 5.6), roll(900, 30, 180, 0.6)];
  return (
    <>
      <Sky id={id} colours={[C.plum, C.plum, C.berry, C.coral, C.peach, C.butter, C.butter]} />
      <circle cx={890} cy={560} r={260} fill={C.butter} opacity={0.18} />
      <circle cx={890} cy={560} r={180} fill={C.butter} opacity={0.3} />
      <circle cx={890} cy={560} r={112} fill={C.cream} />
      <Cloud x={1080} y={300} size={1.7} fill={C.peach} opacity={0.75} />
      <Cloud x={560} y={390} size={1.2} fill={C.peach} opacity={0.65} />
      <Cloud x={1290} y={440} fill={C.butter} opacity={0.6} />
      <Cloud x={250} y={300} size={1.4} fill={C.coral} opacity={0.55} />
      <path d="M640 300q14-16 26 0 12-16 26 0M720 340q10-12 19 0 9-12 19 0M700 260q8-9 15 0 7-9 15 0" fill="none" stroke={C.plum} strokeWidth={5} strokeLinecap="round" />
      <path d={under(far)} fill={C.berry} />
      <path d={pines(46, far, 44, 7)} fill={C.berry} />
      <path d={under(mid)} fill={C.plum} opacity={0.82} />
      {/* The school */}
      <g transform={`translate(1130 ${mid(1230) - 104})`}>
        <path d="M0 46h200v74H0z" fill={C.ink} />
        <path d="M-10 48 24 22h152l34 26z" fill={C.plum} />
        <path d="M78 0h44v60H78z" fill={C.ink} />
        <path d="m70 4 30-30 30 30z" fill={C.plum} />
        <path d="M100-26v-26M100-50l22 7-22 8z" fill={C.coral} stroke={C.ink} strokeWidth={3} />
        <circle cx={100} cy={20} r={11} fill={C.butter} />
        {[12, 36, 142, 166].map((x) => <rect key={x} x={x} y={62} width={16} height={22} rx={3} fill={C.yellow} />)}
        <path d="M88 120V90a12 12 0 0 1 24 0v30z" fill={C.yellow} />
      </g>
      <path d={pines(26, mid, 84, 21)} fill={C.ink} opacity={0.75} />
      <path d={under(near)} fill={C.sea} />
      <path d={pines(14, near, 120, 35)} fill={C.ink} opacity={0.55} />
      <path d={under(front)} fill={C.teal} />
      <path d={under((x) => front(x) + 46)} fill={C.sea} opacity={0.6} />
    </>
  );
}

function Lake({ id }: { id: string }) {
  const shore = roll(890, 22, 230, 2);
  return (
    <>
      <Sky id={id} colours={[C.deep, C.deep, C.night, C.lilac, C.peach]} />
      <Stars n={170} to={520} />
      <path d="M330 120l150 60" stroke={C.cream} strokeWidth={3} strokeLinecap="round" opacity={0.7} />
      <circle cx={930} cy={230} r={150} fill={C.butter} opacity={0.1} />
      <circle cx={930} cy={230} r={88} fill={C.cream} />
      <g fill={C.stone} opacity={0.35}>
        <circle cx={900} cy={205} r={18} />
        <circle cx={958} cy={250} r={26} />
        <circle cx={948} cy={184} r={10} />
        <circle cx={898} cy={270} r={11} />
      </g>
      <path d={peaks(690, 290, 230, 4)} fill={C.lilac} opacity={0.75} />
      <path d={peaks(700, 200, 170, 17)} fill={C.night} />
      <path d={pines(60, () => 700, 62, 3)} fill={C.deep} />
      <rect y={700} width={1600} height={300} fill={C.night} />
      <rect y={700} width={1600} height={300} fill={C.sea} opacity={0.5} />
      {many(11, (i) => (
        <rect key={i} x={round(930 - (120 - i * 7) + (luck(i) - 0.5) * 46)} y={714 + i * 15} width={round((120 - i * 7) * 2)} height={6} rx={3} fill={C.butter} opacity={0.65 - i * 0.045} />
      ))}
      {many(16, (i) => (
        <rect key={i} x={round(luck(i + 40) * 1500)} y={round(716 + luck(i + 70) * 150)} width={round(50 + luck(i + 20) * 90)} height={4} rx={2} fill={C.sky} opacity={0.22} />
      ))}
      <path d={under(shore)} fill={C.deep} />
      {/* A tent with a light on, and a fire */}
      <circle cx={705} cy={870} r={130} fill={C.yellow} opacity={0.12} />
      <path d="m620 900 82-118 82 118z" fill={C.coral} />
      <path d="m702 782 82 118h-46z" fill={C.berry} />
      <path d="m676 900 26-74 26 74z" fill={C.butter} />
      <path d="M850 898c-20-14-10-32 2-48 2 12 10 12 12 4 12 14 16 32-2 44z" fill={C.yellow} />
      <path d="m832 904 44-10M832 894l44 10" stroke={C.wood} strokeWidth={8} strokeLinecap="round" />
      <path d={`${pine(480, 930, 330)}${pine(390, 950, 250)}${pine(1240, 930, 360)}${pine(1350, 950, 280)}${pine(1490, 940, 340)}${pine(130, 950, 300)}`} fill={C.deep} />
    </>
  );
}

function Beach() {
  // Seen from above. The water comes in from the left.
  const edge = (more: number) => `M0 0H${round(470 + more)}${many(25, (i) => `L${round(470 + more + i * 13 + 42 * Math.sin(i / 2.4 + more / 160))} ${(i + 1) * 40}`).join("")}H0z`;
  const umbrella = (x: number, y: number, r: number, one: string, two: string) => (
    <g transform={`translate(${x} ${y})`}>
      <circle cx={22} cy={26} r={r} fill={C.wood} opacity={0.3} />
      <circle r={r} fill={two} />
      {many(4, (i) => {
        const at = (turn: number) => `${round(r * Math.cos((turn * Math.PI) / 4))} ${round(r * Math.sin((turn * Math.PI) / 4))}`;
        return <path key={i} d={`M0 0L${at(i * 2)}A${r} ${r} 0 0 1 ${at(i * 2 + 1)}z`} fill={one} />;
      })}
      <circle r={r * 0.09} fill={C.cream} />
    </g>
  );
  const towel = (x: number, y: number, turn: number, back: string, stripe: string) => (
    <g transform={`translate(${x} ${y}) rotate(${turn})`}>
      <rect x={10} y={12} width={104} height={200} rx={10} fill={C.wood} opacity={0.25} />
      <rect width={104} height={200} rx={10} fill={back} />
      <path d="M0 30h104M0 170h104" stroke={stripe} strokeWidth={16} />
      <rect x={18} y={52} width={68} height={34} rx={12} fill={C.cream} />
    </g>
  );
  return (
    <>
      <rect width={1600} height={1000} fill={C.butter} />
      {many(90, (i) => (
        <circle key={i} cx={round(560 + luck(i) * 1040)} cy={round(luck(i + 200) * 1000)} r={2.5} fill={C.wood} opacity={0.35} />
      ))}
      <path d={edge(120)} fill={C.wood} opacity={0.16} />
      <path d={edge(70)} fill={C.cream} />
      <path d={edge(30)} fill={C.mint} />
      <path d={edge(-20)} fill={C.cream} opacity={0.75} />
      <path d={edge(-44)} fill={C.teal} />
      <path d={edge(-250)} fill={C.sea} />
      {many(20, (i) => (
        <path key={i} transform={`translate(${round(luck(i + 5) * 380)} ${round(luck(i + 55) * 960)})`} d="M0 0q14-12 28 0t28 0" fill="none" stroke={C.mint} strokeWidth={4} strokeLinecap="round" opacity={0.5} />
      ))}
      {/* Someone's float */}
      <circle cx={420} cy={640} r={44} fill="none" stroke={C.coral} strokeWidth={26} />
      <circle cx={420} cy={640} r={44} fill="none" stroke={C.cream} strokeWidth={26} strokeDasharray="34.56 34.56" />
      {towel(850, 610, 14, C.berry, C.peach)}
      {towel(1010, 640, 10, C.teal, C.mint)}
      {umbrella(930, 520, 150, C.coral, C.cream)}
      {towel(1290, 180, -18, C.lilac, C.butter)}
      {umbrella(1430, 210, 125, C.yellow, C.teal)}
      <g transform="translate(1290 760) rotate(28)">
        <ellipse cx={12} cy={14} rx={46} ry={170} fill={C.wood} opacity={0.25} />
        <ellipse rx={46} ry={170} fill={C.cream} />
        <path d="M0-168V168" stroke={C.coral} strokeWidth={12} />
      </g>
      <circle cx={800} cy={250} r={30} fill={C.cream} />
      <path d="M800 220a30 30 0 0 1 0 60 44 44 0 0 0 0-60z" fill={C.coral} />
      <path d="M800 220a30 30 0 0 0 0 60 44 44 0 0 1 0-60z" fill={C.teal} />
      <path transform="translate(1110 880) rotate(12)" d="m0-30 9 19 21 3-15 15 4 21-19-10-19 10 4-21-15-15 21-3z" fill={C.coral} strokeLinejoin="round" stroke={C.coral} strokeWidth={8} />
    </>
  );
}

function Forest({ id }: { id: string }) {
  const layers = [
    { y: 560, h: 90, n: 44, fill: C.mint, opacity: 0.55 },
    { y: 640, h: 130, n: 34, fill: C.mint, opacity: 1 },
    { y: 740, h: 190, n: 26, fill: C.teal, opacity: 0.75 },
    { y: 860, h: 270, n: 18, fill: C.sea, opacity: 1 },
    { y: 980, h: 390, n: 12, fill: C.deep, opacity: 1 },
  ];
  return (
    <>
      <Sky id={id} colours={[C.sea, C.teal, C.mint, C.cream, C.cream]} />
      <circle cx={860} cy={360} r={200} fill={C.cream} opacity={0.3} />
      <circle cx={860} cy={360} r={104} fill={C.cream} />
      <path d={peaks(620, 260, 320, 9)} fill={C.mint} opacity={0.5} />
      <Cloud x={980} y={250} size={1.5} opacity={0.8} />
      <Cloud x={560} y={300} size={1.1} opacity={0.6} />
      <path d="M1010 440q14-16 26 0 12-16 26 0M1080 480q10-12 19 0 9-12 19 0" fill="none" stroke={C.sea} strokeWidth={5} strokeLinecap="round" />
      {layers.map(({ y, h, n, fill, opacity }, i) => {
        const top = roll(y, 18, 190, i * 2.1);
        return (
          <g key={y} opacity={opacity}>
            <path d={under(top)} fill={fill} />
            <path d={pines(n, top, h, i * 31)} fill={fill} />
            {/* Mist between the rows */}
            {i < 4 ? <path d={under(roll(y + 70, 16, 240, i))} fill={C.cream} opacity={0.16} /> : null}
          </g>
        );
      })}
    </>
  );
}

function City({ id }: { id: string }) {
  const row = (n: number, low: number, high: number, seed: number) => {
    const wide = 1600 / n;
    return many(n, (i) => ({ x: round(i * wide), w: round(wide * (0.8 + 0.2 * luck(seed + i))), y: round(low - high * luck(seed + i + 30)), i }));
  };
  const windows = (houses: ReturnType<typeof row>, seed: number, size: number, bottom: number) =>
    houses.flatMap(({ x, w, y, i }) => {
      const cols = Math.floor((w - size) / (size * 1.9));
      const gap = (w - cols * size) / (cols + 1);
      return many(cols * Math.floor((bottom - y - size) / (size * 2.1)), (k) => {
        const [col, down] = [k % cols, Math.floor(k / cols)];
        const lit = luck(seed + i * 71 + k);
        return lit > 0.5 ? <rect key={`${i}-${k}`} x={round(x + gap + col * (size + gap))} y={round(y + size + down * size * 2.1)} width={size} height={round(size * 1.3)} rx={2} fill={lit > 0.9 ? C.mint : C.yellow} opacity={lit > 0.72 ? 0.95 : 0.45} /> : null;
      });
    });
  const [far, mid, near] = [row(20, 640, 260, 3), row(13, 740, 270, 44), row(8, 880, 230, 81)];
  const blocks = (houses: ReturnType<typeof row>) => houses.map(({ x, w, y }) => `M${x} 1000V${y}h${w}V1000z`).join("");
  return (
    <>
      <Sky id={id} colours={[C.deep, C.night, C.lilac, C.coral, C.peach]} />
      <Stars n={90} to={330} seed={40} />
      <path d="M900 150a92 92 0 1 0 74 146 76 76 0 0 1-74-146z" fill={C.butter} />
      <Cloud x={1060} y={330} size={1.6} fill={C.coral} opacity={0.5} />
      <Cloud x={480} y={400} size={1.3} fill={C.coral} opacity={0.45} />
      <path d={blocks(far)} fill={C.lilac} opacity={0.85} />
      {windows(far, 5, 9, 700)}
      <path d={blocks(mid)} fill={C.night} />
      {windows(mid, 150, 13, 830)}
      <path d={blocks(near)} fill={C.deep} />
      {windows(near, 420, 20, 1000)}
      {/* A water tower */}
      <g transform={`translate(${near[4].x + 60} ${near[4].y})`} fill={C.wood}>
        <path d="M10 0 20-60M80 0 70-60M14-24 74-50M76-24 16-50" stroke={C.wood} strokeWidth={7} strokeLinecap="round" />
        <rect y={-130} width={90} height={76} rx={6} />
        <path d="m-8-128 53-36 53 36z" fill={C.berry} />
      </g>
    </>
  );
}

function Space({ id }: { id: string }) {
  return (
    <>
      <Sky id={id} colours={[C.deep, C.deep, C.night, C.plum]} />
      <Stars n={260} to={1000} seed={77} />
      <g transform="translate(920 470) rotate(-18)">
        <path d="M-345 0a345 92 0 0 1 690 0" fill="none" stroke={C.butter} strokeWidth={26} opacity={0.55} />
        <circle r={205} fill={C.coral} />
        <path d="M-196-60a205 205 0 0 1 392 0q-196 44-392 0z" fill={C.peach} />
        <path d="M-204 18q204 58 408 0a205 205 0 0 1-14 62q-190 44-380 0a205 205 0 0 1-14-62z" fill={C.berry} />
        <path d="M-150 140q150 34 300 0a205 205 0 0 1-300 0z" fill={C.berry} opacity={0.6} />
        <path d="M60-196a205 205 0 0 1 0 392 260 260 0 0 0 0-392z" fill={C.ink} opacity={0.22} />
        <path d="M-345 0a345 92 0 0 0 690 0" fill="none" stroke={C.butter} strokeWidth={26} />
        <path d="M-306 4a306 74 0 0 0 612 0" fill="none" stroke={C.cream} strokeWidth={9} opacity={0.6} />
      </g>
      <g transform="translate(1370 220)">
        <circle r={84} fill={C.teal} />
        <path d="M-60-40c30-30 70-20 64 4s-44 18-52 40-34 4-32-12 8-20 20-32zM20 20c26-14 48-4 44 16s-38 40-58 34-14-36 14-50z" fill={C.leaf} />
        <path d="M30-78a84 84 0 0 1 0 156 110 110 0 0 0 0-156z" fill={C.ink} opacity={0.25} />
      </g>
      <g transform="translate(420 760)">
        <circle r={62} fill={C.stone} />
        <circle cx={-20} cy={-14} r={14} fill={C.night} opacity={0.35} />
        <circle cx={18} cy={20} r={18} fill={C.night} opacity={0.35} />
        <circle cx={22} cy={-26} r={8} fill={C.night} opacity={0.35} />
      </g>
      <g transform="translate(660 780) rotate(48)">
        <path d="M-15 78Q0 170 15 78z" fill={C.yellow} />
        <path d="M-34 74V34l20-20v60zM34 74V34L14 14v60z" fill={C.coral} />
        <path d="M-24 78c-10-70 0-128 24-158 24 30 34 88 24 158z" fill={C.cream} />
        <path d="M-15-54C-10-66-5-74 0-80c5 6 10 14 15 26z" fill={C.coral} />
        <circle cy={-14} r={12} fill={C.teal} stroke={C.night} strokeWidth={5} />
      </g>
      <path d="m1180 830 110-50M1230 862l70-32" stroke={C.cream} strokeWidth={4} strokeLinecap="round" opacity={0.5} />
      <circle cx={1172} cy={834} r={9} fill={C.cream} />
    </>
  );
}

export const WALLPAPERS: { id: string; name: string; Scene: (props: { id: string }) => ReactNode }[] = [
  { id: "sunset", name: later("Hill school"), Scene: Sunset },
  { id: "lake", name: later("Night lake"), Scene: Lake },
  { id: "beach", name: later("Beach day"), Scene: Beach },
  { id: "forest", name: later("Misty forest"), Scene: Forest },
  { id: "city", name: later("City lights"), Scene: City },
  { id: "space", name: later("Outer space"), Scene: Space },
];

/** Redrawn only when you pick another one. */
export const Wallpaper = memo(function Wallpaper({ id, picture, className }: { id: string; picture: string; className?: string }) {
  const sky = useId();
  const turned = useDirection() === "rtl";
  // eslint-disable-next-line @next/next/no-img-element -- the student's own picture, kept in this browser
  if (id === "own" && picture) return <img src={picture} alt="" className={cx("size-full object-cover", className)} />;
  const { Scene } = WALLPAPERS.find((w) => w.id === id) ?? WALLPAPERS[0];
  return (
    <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden className={cx("size-full", turned && "-scale-x-100", className)}>
      <Scene id={sky} />
    </svg>
  );
});
