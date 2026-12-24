// The lobby illustration uses the same plum, cream and gold as the in-game HUD.
export function SchoolSky() {
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 size-full" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="dusk" x2="0" y2="1">
          <stop stopColor="var(--color-background-primary-default)" />
          <stop offset=".43" stopColor="var(--color-background-tertiary-hover)" />
          <stop offset=".72" stopColor="var(--color-accent-400)" />
        </linearGradient>
        <linearGradient id="glass" x2="0" y2="1">
          <stop stopColor="var(--color-accent-200)" />
          <stop offset="1" stopColor="var(--color-accent-600)" />
        </linearGradient>
        <g id="pine">
          <path d="M-5 0v-55l-47 9 25-45-16 3 23-46-12 4L0-207l32 77-12-4 23 46-16-3 25 45-47-9V0Z" />
        </g>
        <g id="window">
          <rect width="32" height="53" rx="2" fill="url(#glass)" />
          <path d="M16 0v53M0 17h32" stroke="var(--color-background-secondary-default)" strokeWidth="4" />
          <path d="M-4 54h40" stroke="var(--color-background-tertiary-hover)" strokeWidth="6" />
        </g>
        <path id="spark" d="M0-13Q1-1 10 0 1 1 0 13-1 1-10 0-1-1 0-13" />
      </defs>
      <path fill="url(#dusk)" d="M0 0h1440v900H0z" />
      <g className="fill-accent-200">
        {Array.from({ length: 85 }, (_, i) => (
          <circle key={i} cx={(137 * i + 29) % 1440} cy={(i * i * 23 + 17) % 440} r={i % 3 + 0.5} opacity={0.2 + (i % 4) / 6} />
        ))}
        {[[167, 147], [536, 215], [597, 327], [218, 376], [1240, 94], [1352, 350], [704, 130]].map(([x, y]) => (
          <use key={x} href="#spark" x={x} y={y} />
        ))}
        <circle cx="603" cy="517" r="92" opacity=".12" />
        <circle cx="603" cy="517" r="70" opacity=".24" />
        <circle cx="603" cy="517" r="54" />
        <path opacity=".3" d="M0 425h91l32 8h65l46 11H0zm481 83h156l35-12h112l49 13H481zm677-61h109l80-18h93v27h-282z" />
      </g>
      <path className="fill-background-tertiary-default" opacity=".5" d="M0 475l120 77 71-26 236 120 245-87 51 22 129-82 323 100 265-102v400H0Z" />
      <path className="fill-background-secondary-default" opacity=".7" d="M0 549q191 13 375 161 99-32 285-103t307 22l473-96v325H0Z" />
      <g className="fill-background-tertiary-default">
        {Array.from({ length: 39 }, (_, i) => (
          <use key={i} href="#pine" transform={`translate(${i * 40} ${726 - (i % 5) * 4}) scale(${0.45 + ((i * 7) % 9) / 22})`} />
        ))}
      </g>
      <g className="fill-background-primary-default">
        <path d="M0 705Q330 673 704 696T1440 660V900H0Z" />
        <path className="fill-background-secondary-default" d="M116 568h571v156H116z" />
        <path d="M85 575l58-66h508l66 66zM103 648h599v10H103z" />
        <path className="stroke-accent-300" strokeWidth="4" fill="none" d="M85 575l58-66h508l66 66" />
        {Array.from({ length: 10 }, (_, i) => (
          <g key={i} transform={`translate(${138 + i * 55} 586)`}>
            <use href="#window" opacity={i % 4 === 0 ? 0.35 : 1} />
            <use href="#window" y="78" opacity={i % 3 === 1 ? 0.3 : 1} />
          </g>
        ))}
        <path d="M350 573v-96l50-62 50 62v96z" />
        <path className="fill-background-tertiary-default" d="M359 480h82v78h-82z" />
        <path className="fill-accent-400" d="M399 423v-52h3v4l47 8-47 10v30z" />
        <circle className="fill-accent-200" cx="400" cy="511" r="22" />
        <path className="stroke-background-primary-default" strokeWidth="4" strokeLinecap="round" fill="none" d="M400 496v15l11 5" />
        <path d="M292 596l108-62 108 62h-20v129H312V596z" />
        <path className="stroke-accent-300" fill="none" strokeWidth="5" d="M292 593l108-62 108 62" />
        <path className="fill-background-tertiary-default" d="M314 596h172v10H314zm14 12h14v111h-14zm130 0h14v111h-14z" />
        <path fill="url(#glass)" d="M360 721v-60a40 40 0 0 1 80 0v60z" />
        <path className="stroke-background-primary-default" strokeWidth="6" d="M400 617v104m-40-60h80" />
        <path className="fill-background-tertiary-default" d="M321 717h158v9H321zm-14 12h186v8H307zm-17 12h220v8H290z" />
        <path className="fill-accent-300" opacity=".16" d="M351 752h100q-10 28 97 56t87 92H257q294-55 146-90t-52-58" />
        {[0, 63, 109, 164, 650, 714, 780, 1315, 1396, 1440].map((x, i) => (
          <use key={x} href="#pine" transform={`translate(${x} ${746 + (i % 3) * 20}) scale(${[2, 1.6, 1.15, 0.83, 0.73, 1.22, 1.62, 1, 1.55, 2][i]})`} />
        ))}
      </g>
    </svg>
  );
}
