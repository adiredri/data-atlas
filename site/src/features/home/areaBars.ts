export interface Bar {
  label: string;
  percent: number;
  tone: string;
}

/** The four bars of "progress by area" (home and the progress overview): the path by lessons, the three academies by solved problems. */
export function areaBars(pathPct: number, sqlPct: number, pyPct: number, gitPct: number): Bar[] {
  return [
    { label: 'מסלול', percent: pathPct, tone: 'bg-line-core' },
    { label: 'SQL', percent: sqlPct, tone: 'bg-line-sql' },
    { label: 'Python', percent: pyPct, tone: 'bg-line-python' },
    { label: 'Git', percent: gitPct, tone: 'bg-line-git' },
  ];
}
