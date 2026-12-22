/** Basic regular expressions (the grep and sed default): `+ ? | ( ) { }` are literal unless escaped. Returns a JavaScript pattern. */
export function breToJs(p: string): string {
  let out = '';
  for (let i = 0; i < p.length; i++) {
    const ch = p[i] as string;
    if (ch === '\\' && i + 1 < p.length) {
      const n = p[++i] as string;
      out += '+?|(){}'.includes(n) ? n : `\\${n}`;
    } else if ('+?|(){}'.includes(ch)) out += `\\${ch}`;
    else out += ch;
  }
  return out;
}
