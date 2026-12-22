/*
  Bidirectional-text helpers (pure, no React).

  Why this exists: in right-to-left Hebrew text, a Latin run such as "Delta Lake" or "SCD2"
  followed by punctuation can visually jump to the wrong side. Wrapping every Latin run in an
  isolate (<bdi>) fixes the order. This is a port of the iso() function in the spec page; the
  Python build step for Markdown (tools/course_ci) mirrors the same regular expression.
*/

/** A Latin run: starts with a letter, may contain digits and the joiners tools use (_ - / + # . ' &),
 *  and may continue over single spaces into more Latin words ("Apache Spark", "Delta Lake").
 *  A call written right after a word stays with it ("df.count()", "F.lit(1)"): see `callEnd`. */
export const LATIN_RUN = /[A-Za-z][A-Za-z0-9_\-/+#.'&]*(?: [A-Za-z0-9][A-Za-z0-9_\-/+#.'&]*)*/g;

const HEBREW = /[֐-׿]/;
const LATIN = /[A-Za-z]/;

export interface BidiSegment {
  text: string;
  /** true when this segment is a Latin run that must be isolated */
  latin: boolean;
}

/** Where the call that starts at `from` ends ("(...)" and whatever is chained to it), or `from` when there is none. */
function callEnd(text: string, from: number): number {
  let end = from;
  while (text[end] === '(') {
    let depth = 0;
    let i = end;
    for (; i < text.length && !HEBREW.test(text[i] as string); i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')' && --depth === 0) break;
    }
    if (text[i] !== ')') break;
    end = i + 1;
    end += /^(?:\.[A-Za-z0-9_]+)*/.exec(text.slice(end))?.[0].length ?? 0;
  }
  return end;
}

/** Splits text into plain and Latin segments. Text with no Hebrew, or no Latin, is returned as one plain segment:
 *  a Hebrew one needs no isolation. A string with no Hebrew that starts or ends on a sign ("df.count()", "-> str")
 *  is isolated whole, or the sign jumps to the other side of the line. Trailing dots and apostrophes stay outside a run. */
export function isoSegments(text: string): BidiSegment[] {
  if (!LATIN.test(text)) return [{ text, latin: false }];
  if (!HEBREW.test(text)) return [{ text, latin: !/^[A-Za-z].*[A-Za-z0-9]$|^[A-Za-z]$/s.test(text.trim()) }];
  const out: BidiSegment[] = [];
  let last = 0;
  for (const m of text.matchAll(LATIN_RUN)) {
    const idx = m.index ?? 0;
    if (idx < last) continue; // already taken by the call before it
    let run = m[0].replace(/[.']+$/, '');
    if (run === m[0]) run = text.slice(idx, callEnd(text, idx + run.length));
    if (idx > last) out.push({ text: text.slice(last, idx), latin: false });
    out.push({ text: run, latin: true });
    last = idx + run.length;
  }
  if (last < text.length) out.push({ text: text.slice(last), latin: false });
  return out;
}

/** Detects the first strong direction of a string: 'rtl' if Hebrew/Arabic comes first, else 'ltr'. */
export function firstStrongDir(text: string): 'rtl' | 'ltr' {
  for (const ch of text) {
    if (/[֐-ࣿ]/.test(ch)) return 'rtl';
    if (/[A-Za-z]/.test(ch)) return 'ltr';
  }
  return 'rtl';
}
