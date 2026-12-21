import { analyzeCi } from './ci';
import { analyzeCidr } from './cidr';
import { analyzeCost } from './cost';
import { analyzeIac } from './iac';
import { analyzeIam } from './iam';
import { analyzeK8s } from './k8s';
import { grade as gradeAnalysis, type CloudCheck, type CloudVerdict } from './grade';
import type { Analysis, CloudKind, CloudSession, CloudSetup } from './types';

export { CLOUD_KINDS, SEVERITY_ORDER } from './types';
export type { Analysis, CloudKind, CloudSession, CloudSetup, CloudFile, Finding, IamRequest, Severity, View } from './types';
export { CLOUD_CHECK_PARAMS, CLOUD_CHECK_TYPES } from './grade';
export type { CloudCheck, CloudVerdict, CheckItem } from './grade';
export { SCENARIOS, scenarioFor } from './scenarios';
export type { CloudScenario } from './scenarios';
export { PRICE_TABLE, PRICING_FACTOR, HOURS_PER_MONTH } from './cost';
export { planSubnets, usableHosts, parseCidr } from './cidr';
export { parseYaml, parseYamlDocs, YamlError } from './yaml';

/** A session is the whole state: the setup and the current text of every file. It is plain JSON. */
export function createSession(kind: CloudKind, setup: CloudSetup): CloudSession {
  return { kind, setup, files: Object.fromEntries(setup.files.map((f) => [f.name, f.content])) };
}

export function setFile(session: CloudSession, name: string, content: string): CloudSession {
  if (session.setup.files.find((f) => f.name === name)?.readonly) return session;
  return { ...session, files: { ...session.files, [name]: content } };
}

export function resetSession(session: CloudSession): CloudSession {
  return createSession(session.kind, session.setup);
}

/** The file the learner edits: the first one that is not read-only. */
export const editableFiles = (session: CloudSession) => session.setup.files.filter((f) => !f.readonly);

export function analyze(session: CloudSession): Analysis {
  switch (session.kind) {
    case 'iam':
      return analyzeIam(session);
    case 'cidr':
      return analyzeCidr(session);
    case 'cost':
      return analyzeCost(session);
    case 'iac':
      return analyzeIac(session);
    case 'k8s':
      return analyzeK8s(session);
    case 'ci':
      return analyzeCi(session);
  }
}

export function grade(session: CloudSession, checks: CloudCheck[]): CloudVerdict {
  let analysis: Analysis;
  try {
    analysis = analyze(session);
  } catch {
    // a file shape no analyser expected: the answer is wrong, the page must not break
    return { passed: false, items: [{ ok: false, label_he: 'הקבצים נקראים בלי שגיאות' }] };
  }
  return gradeAnalysis(analysis, session.files, checks);
}

/**
 * A solution is plain file contents. One file: the text is that file. Several: sections that start with a line `=== name`.
 * (Used by the problem test and by "show solution"; the learner never needs this syntax.)
 */
export function applySolution(session: CloudSession, solution: string): CloudSession {
  const parts = solution.split(/^=== (.+)$/m);
  let s = session;
  if (parts.length === 1) {
    const first = editableFiles(session)[0];
    if (first) s = setFile(s, first.name, solution.replace(/\n$/, '') + '\n');
    return s;
  }
  for (let i = 1; i < parts.length; i += 2) {
    const name = (parts[i] as string).trim();
    if (!session.setup.files.some((f) => f.name === name)) throw new Error(`הפתרון מזכיר קובץ שלא קיים: ${name}`);
    s = setFile(s, name, (parts[i + 1] as string).replace(/^\n/, '').replace(/\n+$/, '') + '\n');
  }
  return s;
}
