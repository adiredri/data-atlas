import type { LineId } from '@/ui/MapPanel';

export interface Bar {
  label: string;
  percent: number;
  line: LineId;
}

/** The four bars of "progress by area" (home and the progress overview): the path by lessons, the three academies by solved problems. */
export function areaBars(pathPct: number, sqlPct: number, pyPct: number, gitPct: number): Bar[] {
  return [
    { label: 'מסלול', percent: pathPct, line: 'core' },
    { label: 'SQL', percent: sqlPct, line: 'sql' },
    { label: 'Python', percent: pyPct, line: 'python' },
    { label: 'Git', percent: gitPct, line: 'git' },
  ];
}
