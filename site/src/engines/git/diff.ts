/**
 * Line diff, three-way merge (diff3) and unified diff for the Git simulator.
 * Quadratic LCS is fine here: files in lessons and problems are a few dozen lines.
 */

export function splitLines(text: string): string[] {
  if (text === '') return [];
  const parts = text.split('\n');
  if (parts[parts.length - 1] === '') parts.pop();
  return parts;
}

export function joinLines(lines: string[]): string {
  return lines.length ? `${lines.join('\n')}\n` : '';
}

/** Pairs [i, j] of equal lines forming a longest common subsequence of a and b. */
export function lcsMatches(a: string[], b: string[]): Array<[number, number]> {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i]![j] = a[i] === b[j] ? (dp[i + 1]![j + 1] as number) + 1 : Math.max(dp[i + 1]![j] as number, dp[i]![j + 1] as number);
    }
  }
  const out: Array<[number, number]> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push([i, j]);
      i++;
      j++;
    } else if ((dp[i + 1]![j] as number) >= (dp[i]![j + 1] as number)) i++;
    else j++;
  }
  return out;
}

export interface MergeResult {
  text: string;
  conflict: boolean;
}

/** Three-way line merge with git-style conflict markers. */
export function diff3Merge(base: string, ours: string, theirs: string, labels: { ours: string; theirs: string }): MergeResult {
  if (ours === theirs) return { text: ours, conflict: false };
  if (base === ours) return { text: theirs, conflict: false };
  if (base === theirs) return { text: ours, conflict: false };
  const B = splitLines(base);
  const O = splitLines(ours);
  const T = splitLines(theirs);
  const mo = new Map(lcsMatches(B, O));
  const mt = new Map(lcsMatches(B, T));
  const out: string[] = [];
  let conflict = false;
  let pb = 0;
  let po = 0;
  let pt = 0;
  const flush = (eb: number, eo: number, et: number) => {
    const sb = B.slice(pb, eb);
    const so = O.slice(po, eo);
    const st = T.slice(pt, et);
    const same = (x: string[], y: string[]) => x.length === y.length && x.every((v, i) => v === y[i]);
    if (same(so, sb)) out.push(...st);
    else if (same(st, sb) || same(so, st)) out.push(...so);
    else {
      conflict = true;
      out.push(`<<<<<<< ${labels.ours}`, ...so, '=======', ...st, `>>>>>>> ${labels.theirs}`);
    }
  };
  for (let i = 0; i < B.length; i++) {
    const o = mo.get(i);
    const t = mt.get(i);
    if (o === undefined || t === undefined) continue;
    flush(i, o, t);
    out.push(B[i] as string);
    pb = i + 1;
    po = o + 1;
    pt = t + 1;
  }
  flush(B.length, O.length, T.length);
  return { text: joinLines(out), conflict };
}

export type DiffOp = { t: ' ' | '+' | '-'; line: string };

export function diffOps(a: string[], b: string[]): DiffOp[] {
  const ms = lcsMatches(a, b);
  const ops: DiffOp[] = [];
  let i = 0;
  let j = 0;
  for (const [mi, mj] of ms) {
    while (i < mi) ops.push({ t: '-', line: a[i++] as string });
    while (j < mj) ops.push({ t: '+', line: b[j++] as string });
    ops.push({ t: ' ', line: a[i] as string });
    i++;
    j++;
  }
  while (i < a.length) ops.push({ t: '-', line: a[i++] as string });
  while (j < b.length) ops.push({ t: '+', line: b[j++] as string });
  return ops;
}

export function countChanges(a: string, b: string): { add: number; del: number } {
  let add = 0;
  let del = 0;
  for (const o of diffOps(splitLines(a), splitLines(b))) {
    if (o.t === '+') add++;
    else if (o.t === '-') del++;
  }
  return { add, del };
}

/** Hunks of a unified diff (3 lines of context), without the file header. */
export function unifiedHunks(a: string, b: string, context = 3): string[] {
  const ops = diffOps(splitLines(a), splitLines(b));
  const changed = ops.map((o, i) => (o.t === ' ' ? -1 : i)).filter((i) => i >= 0);
  if (!changed.length) return [];
  const groups: Array<[number, number]> = [];
  for (const i of changed) {
    const last = groups[groups.length - 1];
    if (last && i - last[1] <= context * 2) last[1] = i;
    else groups.push([i, i]);
  }
  const lines: string[] = [];
  for (const [s, e] of groups) {
    const from = Math.max(0, s - context);
    const to = Math.min(ops.length - 1, e + context);
    let aStart = 0;
    let bStart = 0;
    for (let k = 0; k < from; k++) {
      if (ops[k]!.t !== '+') aStart++;
      if (ops[k]!.t !== '-') bStart++;
    }
    let aLen = 0;
    let bLen = 0;
    const body: string[] = [];
    for (let k = from; k <= to; k++) {
      const o = ops[k] as DiffOp;
      if (o.t !== '+') aLen++;
      if (o.t !== '-') bLen++;
      body.push(`${o.t}${o.line}`);
    }
    const range = (start: number, len: number) => (len === 1 ? `${start + 1}` : `${len === 0 ? start : start + 1},${len}`);
    lines.push(`@@ -${range(aStart, aLen)} +${range(bStart, bLen)} @@`, ...body);
  }
  return lines;
}
