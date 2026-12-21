import { useMemo, useState } from 'react';
import { CheckCheck, CircleCheck, CircleX } from 'lucide-react';
import { Button, Callout } from '@/ui';
import { grade, type CloudVerdict } from '@/engines/cloud';
import type { ArenaProblem, RawProblem } from '@/features/arena/problem';
import { CloudWorkbench } from './CloudWorkbench';
import { parseDraft, useCloudLab } from './useCloudLab';

/**
 * The editor of a cloud problem: the files, what the simulator understood, and "check my answer". The learner's *edited files*
 * are the draft (`code`, JSON), so a reload brings them back. The answer is judged on the final state of the files, never on how
 * they got there.
 */
export function CloudPractice({
  problem,
  code,
  onCode,
  onSubmitted,
}: {
  problem: ArenaProblem;
  code: string;
  onCode: (code: string) => void;
  onSubmitted: (passed: boolean) => void;
}) {
  const kind = problem.raw.cloud_kind;
  const setup = problem.raw.cloud_setup;
  if (!kind || !setup) return null;
  return <Inner key={problem.id} problem={problem} kind={kind} setup={setup} code={code} onCode={onCode} onSubmitted={onSubmitted} />;
}

function Inner({
  problem,
  kind,
  setup,
  code,
  onCode,
  onSubmitted,
}: {
  problem: ArenaProblem;
  kind: NonNullable<RawProblem['cloud_kind']>;
  setup: NonNullable<RawProblem['cloud_setup']>;
  code: string;
  onCode: (c: string) => void;
  onSubmitted: (passed: boolean) => void;
}) {
  const [initial] = useState(() => parseDraft(code, setup));
  const lab = useCloudLab(kind, setup, initial);
  const [verdict, setVerdict] = useState<CloudVerdict | null>(null);
  const [stale, setStale] = useState(false);
  const keep = (name: string, text: string) => {
    lab.edit(name, text);
    onCode(JSON.stringify({ ...lab.changed, [name]: text }));
    setStale(true);
  };
  const files = lab.session.files;
  const check = () => {
    const v = grade(lab.session, (problem.raw.cloud_checks ?? []));
    setVerdict(v);
    setStale(false);
    onSubmitted(v.passed);
  };
  const reset = () => {
    lab.reset();
    onCode('');
    setVerdict(null);
    setStale(false);
  };
  const empty = useMemo(() => Object.keys(lab.changed).length === 0, [lab.changed]);
  return (
    <section aria-label="קבצים ותוצאה" className="grid min-w-0 content-start gap-3">
      <CloudWorkbench setup={setup} files={files} analysis={lab.analysis} onEdit={keep}>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={check} icon={<CheckCheck className="size-4" aria-hidden="true" />}>
            בדוק תשובה
          </Button>
          <Button variant="secondary" onClick={reset} disabled={empty && !verdict}>
            התחל מחדש
          </Button>
        </div>
        {verdict && (
          <div role="status" className="grid gap-2">
            <Callout kind={verdict.passed ? 'repo' : 'trap'} title={verdict.passed ? 'נכון! הקבצים במצב המבוקש' : stale ? 'ערכתם אחרי הבדיקה האחרונה' : 'עוד לא שם'}>
              {verdict.passed ? 'כל הבדיקות עברו.' : 'מה שלא מתאים מסומן למטה. אפשר להמשיך לערוך ולבדוק שוב, או ללחוץ "התחל מחדש".'}
            </Callout>
            <ul className="m-0 grid list-none gap-1.5 p-0 text-sm">
              {verdict.items.map((it, i) => (
                <li key={i} className="flex items-start gap-2">
                  {it.ok ? (
                    <CircleCheck className="mt-0.5 size-4 shrink-0 text-ok-ink" aria-label="עבר" />
                  ) : (
                    <CircleX className="mt-0.5 size-4 shrink-0 text-bad-ink" aria-label="לא עבר" />
                  )}
                  <span>
                    {it.label_he}
                    {!it.ok && it.hint_he && <span className="block text-t2">{it.hint_he}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CloudWorkbench>
    </section>
  );
}
