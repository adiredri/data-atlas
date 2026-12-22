/** Split `-abc --long value` style options. `takes` lists the short flags and long names that take a value. */
export function opts(args: string[], takes: string[] = []): { flags: Set<string>; vals: Record<string, string>; pos: string[] } {
  const flags = new Set<string>();
  const vals: Record<string, string> = {};
  const pos: string[] = [];
  let done = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (done || a === '-' || !a.startsWith('-') || /^-\d+$/.test(a) && takes.includes('-n')) {
      if (!done && /^-\d+$/.test(a) && takes.includes('-n')) vals['-n'] = a.slice(1);
      else pos.push(a);
      continue;
    }
    if (a === '--') {
      done = true;
      continue;
    }
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      const name = eq === -1 ? a : a.slice(0, eq);
      if (takes.includes(name)) vals[name] = eq === -1 ? ((args[++i] as string | undefined) ?? '') : a.slice(eq + 1);
      else flags.add(name);
      continue;
    }
    for (let k = 1; k < a.length; k++) {
      const f = `-${a[k]}`;
      if (takes.includes(f)) {
        const rest = a.slice(k + 1);
        vals[f] = rest || ((args[++i] as string | undefined) ?? '');
        break;
      }
      flags.add(f);
    }
  }
  return { flags, vals, pos };
}

