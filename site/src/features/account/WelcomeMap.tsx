import { LINE_VAR, type LineId } from '@/ui/MapPanel';

/*
  The launch page's picture (UX10): the five lines of the learning map leave one station and meet again at the end. Decorative, so it is
  hidden from screen readers; the words next to it say the same. The full map with its real stations lives in features/lesson/TrackMap,
  which is not imported here to keep the launch page small.
*/
const LINES: Array<{ id: LineId; d: string; stops: Array<[x: number, y: number, label: string, shift?: number]> }> = [
  { id: 'git', d: 'M960 180L830 40H250L130 160V180', stops: [[540, 40, 'Git']] },
  { id: 'cloud', d: 'M960 180L830 320H250L130 200V180', stops: [[540, 320, 'ענן']] },
  { id: 'sql', d: 'M800 180L730 110H370L300 180', stops: [[640, 110, 'SQL'], [460, 110, '']] },
  { id: 'python', d: 'M800 180L730 250H370L300 180', stops: [[640, 250, 'Python'], [460, 250, '']] },
  { id: 'core', d: 'M960 180H60', stops: [[960, 180, 'יסודות', 34], [800, 180, 'אחסון', 42], [550, 180, 'עיבוד'], [300, 180, 'איכות', -40], [130, 180, ''], [60, 180, 'ארכיטקטורה']] },
];

/** The five lines draw themselves once when the page opens. */
export function WelcomeMap({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 10 1040 360" direction="rtl" fontSize="19" fontWeight="600" textAnchor="middle" className={className}>
      <g fill="none" strokeWidth="11" strokeLinejoin="round" strokeLinecap="round">
        {LINES.map((l) => (
          <path key={l.id} d={l.d} stroke={LINE_VAR[l.id]} pathLength={1} className="welcome-line" />
        ))}
      </g>
      {LINES.flatMap((l) =>
        l.stops.map(([x, y, name, shift = 0]) => (
          <g key={`${l.id}-${x}`}>
            <circle cx={x} cy={y} r={l.id === 'core' ? 13 : 10} fill="var(--hero-base)" stroke={LINE_VAR[l.id]} strokeWidth="5" />
            {name && (
              <text x={x + shift} y={y + (l.id === 'core' ? 42 : 37)} fill="currentColor">
                {name}
              </text>
            )}
          </g>
        )),
      )}
    </svg>
  );
}

/** Behind the form: a quiet graticule with three lines, and a train that travels along each of them (voice review S11: the background moves). */
export function WelcomeTracks() {
  const tracks: Array<[LineId, string]> = [
    ['sql', 'M-40 60H196L286 150V600L506 820H1100'],
    ['git', 'M1100 60H804L714 150V500L434 780H-40'],
    ['python', 'M-40 930H300L470 760H760L960 560H1100'],
  ];
  return (
    <svg aria-hidden="true" viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" className="welcome-tracks pointer-events-none absolute inset-0 -z-10 size-full">
      <g fill="none" stroke="var(--grat)" strokeWidth="1">
        {Array.from({ length: 11 }, (_, i) => (
          <path key={`m${i}`} d={`M${i * 100} 0Q${i * 100 + 60} 500 ${i * 100} 1000`} vectorEffect="non-scaling-stroke" />
        ))}
        {Array.from({ length: 11 }, (_, i) => (
          <path key={`p${i}`} d={`M0 ${i * 100}Q500 ${i * 100 + 30} 1000 ${i * 100}`} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
      {tracks.map(([id, d], i) => (
        <g key={id} color={LINE_VAR[id]}>
          <path d={d} fill="none" stroke="currentColor" strokeWidth="9" strokeLinejoin="round" opacity=".22" />
          <circle r="11" fill="currentColor" stroke="var(--s1)" strokeWidth="4" className="welcome-train" style={{ offsetPath: `path('${d}')`, animationDelay: `${i * -7}s` }} />
        </g>
      ))}
    </svg>
  );
}
