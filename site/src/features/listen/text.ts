import type { SpeakLang } from '@/features/library/pronounce';

/** One short thing to say, in one voice. `part` is the lesson section it comes from. */
export interface Piece {
  text: string;
  lang: SpeakLang;
  part: number;
}

export const SKIPPED_CODE = 'כאן יש קטע קוד, דילגתי עליו.';
export const SKIPPED_TABLE = 'כאן יש טבלה, דילגתי עליה.';

/** The longest utterance: some browsers stop in the middle of a long one. */
const MAX = 180;

export const langOf = (text: string): SpeakLang => (/[֐-׿]/.test(text) ? 'he' : 'en');

function cut(sentence: string): string[] {
  const out: string[] = [];
  let rest = sentence;
  while (rest.length > MAX) {
    const head = rest.slice(0, MAX);
    const at = Math.max(head.lastIndexOf(', '), 0) || Math.max(head.lastIndexOf(' '), 0) || MAX;
    out.push(rest.slice(0, at + 1).trim());
    rest = rest.slice(at + 1).trim();
  }
  if (rest) out.push(rest);
  return out;
}

export const sentences = (text: string): string[] =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?:;])\s+/)
    .flatMap(cut)
    .filter((s) => /[\p{L}\p{N}]/u.test(s));

const BLOCKS = 'address,article,aside,blockquote,dd,details,div,dl,dt,figure,figcaption,h1,h2,h3,h4,h5,h6,li,ol,p,pre,section,summary,table,ul';

/** The blocks of a piece of lesson HTML in reading order; code and tables become one short sentence each. */
export function blocks(html: string): string[] {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const out: string[] = [];
  const say = (s: string) => {
    const t = s.replace(/\s+/g, ' ').trim();
    // two code blocks in a row need one notice
    if (t && !(t === out.at(-1) && (t === SKIPPED_CODE || t === SKIPPED_TABLE))) out.push(t);
  };
  const walk = (node: Element) => {
    let loose = '';
    for (const child of node.childNodes) {
      if (!(child instanceof Element)) {
        loose += child.textContent ?? '';
        continue;
      }
      if (!child.matches(BLOCKS)) {
        if (!child.matches('svg,button,script,style,input,select')) loose += child.textContent ?? '';
        continue;
      }
      say(loose);
      loose = '';
      if (child.matches('pre')) say(SKIPPED_CODE);
      else if (child.matches('table')) say(SKIPPED_TABLE);
      else walk(child);
    }
    say(loose);
  };
  walk(body);
  return out;
}

/** The whole lesson as utterances: each part's heading, then its text sentence by sentence. */
export function lessonPieces(sections: ReadonlyArray<{ heading: string; html: string }>): Piece[] {
  return sections.flatMap((s, part) => [s.heading, ...blocks(s.html)].flatMap(sentences).map((text) => ({ text, lang: langOf(text), part })));
}
