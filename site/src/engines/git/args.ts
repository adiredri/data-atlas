/** A tiny argument parser for git-style command lines. */
export interface Parsed {
  /** boolean flags seen, as written: "-a", "--amend" */
  flags: Set<string>;
  /** last value of each option that takes one: "-m" -> "msg", "--onto" -> "main" */
  opts: Record<string, string>;
  /** every value of an option (commit -m a -m b) */
  all: Record<string, string[]>;
  /** positional arguments before `--` */
  pos: string[];
  /** arguments after `--` */
  rest: string[];
  dashdash: boolean;
}

/**
 * valueOpts lists the options that take a value, both forms, e.g. ['-m', '--message'].
 * `--name=value` and `--name value` and `-mvalue` and `-m value` all work. Bundled short flags (`-am "x"`) work.
 */
export function parseArgs(args: string[], valueOpts: string[] = []): Parsed {
  const p: Parsed = { flags: new Set(), opts: {}, all: {}, pos: [], rest: [], dashdash: false };
  const takes = new Set(valueOpts);
  const setOpt = (k: string, v: string) => {
    p.opts[k] = v;
    (p.all[k] ??= []).push(v);
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (p.dashdash) {
      p.rest.push(a);
      continue;
    }
    if (a === '--') {
      p.dashdash = true;
      continue;
    }
    if (a.startsWith('--') && a.length > 2) {
      const eq = a.indexOf('=');
      const name = eq === -1 ? a : a.slice(0, eq);
      if (takes.has(name)) {
        if (eq !== -1) setOpt(name, a.slice(eq + 1));
        else setOpt(name, (args[++i] as string | undefined) ?? '');
      } else if (eq !== -1) {
        // --flag=value for an option we do not know: keep the value readable
        p.flags.add(name);
        p.opts[name] = a.slice(eq + 1);
      } else p.flags.add(name);
      continue;
    }
    if (a.startsWith('-') && a.length > 1 && !/^-\d+$/.test(a)) {
      for (let k = 1; k < a.length; k++) {
        const f = `-${a[k]}`;
        if (takes.has(f)) {
          const rest = a.slice(k + 1);
          if (rest) setOpt(f, rest);
          else setOpt(f, (args[++i] as string | undefined) ?? '');
          break;
        }
        p.flags.add(f);
      }
      continue;
    }
    p.pos.push(a);
  }
  return p;
}

export const has = (p: Parsed, ...names: string[]) => names.some((n) => p.flags.has(n));
export const opt = (p: Parsed, ...names: string[]): string | undefined => {
  for (const n of names) if (p.opts[n] !== undefined) return p.opts[n];
  return undefined;
};

export function normPath(p: string): string {
  let s = p.replace(/^\.\//, '').replace(/\/+$/, '');
  while (s.startsWith('./')) s = s.slice(2);
  return s === '' ? '.' : s;
}
