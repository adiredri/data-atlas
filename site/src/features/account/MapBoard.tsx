/*
  The decorative "map board" of the launch page, in two parts that use token colours only (so they follow light and dark):
  - MapBackdrop: a survey grid and contour lines that fill the panel and may be cropped;
  - TransitLine: one transit line through the five stages of a data platform (the same idea as the Path page), drawn whole.
  Both are aria-hidden; the stage names also appear as real text in the page.
*/
export function MapBackdrop({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 600 520" preserveAspectRatio="xMidYMid slice" className={className} fill="none">
      <defs>
        <pattern id="atlas-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" className="stroke-bd" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="600" height="520" fill="url(#atlas-grid)" />
      <g className="stroke-bd" strokeWidth="1.25">
        <path d="M-20 470C90 430 150 500 260 460S430 380 620 430" />
        <path d="M-20 500C100 470 170 530 270 495S440 420 620 470" />
        <path d="M300 -10C330 60 280 110 330 170S470 190 520 260 560 420 620 440" />
        <path d="M360 -10C390 50 345 100 390 150S510 170 560 230 600 330 620 350" />
      </g>
    </svg>
  );
}

// the first station is on the right, because the page reads right to left
const STATIONS = [
  { x: 540, y: 60, label: 'מקורות' },
  { x: 430, y: 60, label: 'קליטה' },
  { x: 330, y: 130, label: 'אחסון' },
  { x: 220, y: 130, label: 'עיבוד' },
  { x: 110, y: 190, label: 'הגשה' },
];

export function TransitLine({ className }: { className?: string }) {
  const line = STATIONS.map((s, i) => `${i ? 'L' : 'M'}${s.x} ${s.y}`).join(' ');
  return (
    <svg aria-hidden="true" viewBox="0 0 600 250" className={className} fill="none">
      <path d={line} className="stroke-pri" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      {STATIONS.map((s, i) => (
        <g key={s.label}>
          <circle cx={s.x} cy={s.y} r="11" className="fill-s1 stroke-pri" strokeWidth="4" />
          <text x={s.x} y={s.y + (i % 2 ? 38 : -22)} textAnchor="middle" className="fill-t2 text-sm font-semibold">
            {s.label}
          </text>
        </g>
      ))}
      <g transform="translate(60 70)" className="stroke-t2" strokeWidth="1.25">
        <circle r="34" />
        <circle r="26" className="stroke-bd" />
        <path d="M0 -30 6 0 0 30 -6 0Z" className="fill-pri stroke-none" />
        <path d="M-30 0H30" />
        <text y="-42" textAnchor="middle" className="fill-t2 stroke-none text-xs font-bold">
          N
        </text>
      </g>
    </svg>
  );
}
