import type { Bar } from './Dashboard';

/** The four bars of "progress by area" (home and the progress overview): the path by lessons, the three academies by solved problems. */
export function areaBars(pathPct: number, sqlPct: number, pyPct: number, gitPct: number): Bar[] {
  return [
    { label: 'מסלול', percent: pathPct, tone: 'bg-sys-blue' },
    { label: 'SQL', percent: sqlPct, tone: 'bg-sys-orange' },
    { label: 'Python', percent: pyPct, tone: 'bg-sys-green' },
    { label: 'Git', percent: gitPct, tone: 'bg-sys-indigo' },
  ];
}
