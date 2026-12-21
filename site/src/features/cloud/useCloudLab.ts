import { useCallback, useMemo, useState } from 'react';
import { analyze, createSession, resetSession, setFile } from '@/engines/cloud';
import type { Analysis, CloudKind, CloudSession, CloudSetup } from '@/engines/cloud';

/** The files a learner changed, as JSON (the draft of a cloud problem). Anything that does not parse is ignored. */
export function parseDraft(code: string, setup: CloudSetup): Record<string, string> {
  if (!code.trim()) return {};
  try {
    const raw = JSON.parse(code) as unknown;
    if (!raw || typeof raw !== 'object') return {};
    const names = new Set(setup.files.filter((f) => !f.readonly).map((f) => f.name));
    return Object.fromEntries(Object.entries(raw).filter(([k, v]) => names.has(k) && typeof v === 'string')) as Record<string, string>;
  } catch {
    return {};
  }
}

const FAILED = (kind: CloudKind): Analysis => ({
  kind,
  parsed: false,
  findings: [
    {
      rule: 'internal-error',
      severity: 'error',
      message_he: 'הסימולטור לא הצליח לקרוא את הקבצים. בדקו שהמבנה תקין.',
    },
  ],
  facts: {},
  view:
    kind === 'iam'
      ? { kind, rows: [] }
      : kind === 'cidr'
        ? { kind, vnet: null, rows: [], used_pct: 0 }
        : kind === 'cost'
          ? { kind, rows: [], total: 0, budget: null }
          : kind === 'iac'
            ? { kind, language: null, plan: [], summary: '' }
            : kind === 'k8s'
              ? { kind, objects: [] }
              : { kind: 'ci', jobs: [], order: [] },
});

/**
 * The state of one simulator: the session (the whole state is the text of the files) and its analysis, recomputed on every
 * change. Nothing leaves the page.
 */
export function useCloudLab(kind: CloudKind, setup: CloudSetup, initial: Record<string, string> = {}) {
  const [session, setSession] = useState<CloudSession>(() => {
    let s = createSession(kind, setup);
    for (const [name, text] of Object.entries(initial)) s = setFile(s, name, text);
    return s;
  });
  const analysis = useMemo(() => {
    try {
      return analyze(session);
    } catch {
      return FAILED(kind);
    }
  }, [session, kind]);
  const edit = useCallback((name: string, text: string) => setSession((s) => setFile(s, name, text)), []);
  const reset = useCallback(() => setSession((s) => resetSession(s)), []);
  /** only the editable files that differ from the start: what a draft stores */
  const changed = useMemo(
    () => Object.fromEntries(setup.files.filter((f) => !f.readonly && session.files[f.name] !== f.content).map((f) => [f.name, session.files[f.name] ?? ''])),
    [session, setup],
  );
  return { session, analysis, edit, reset, changed };
}
