import { CircleCheck, CircleDashed, CircleX, GitMerge, GitPullRequest, GitPullRequestClosed, GitPullRequestDraft } from 'lucide-react';
import type { Session } from '@/engines/git/model';
import { treeOf } from '@/engines/git/model';
import { checkRows, defaultBranch, fillPr, mergeStatus, reviewState, validateWorkflow, workflowFiles, type Hub, type Run } from '@/engines/github';
import { describeRule } from '@/engines/github';
import { cn } from '@/ui/cn';

/**
 * Read-only views of the simulated GitHub, drawn from the session after every command: pull requests with their
 * merge gate, workflow files with their lint findings and the runs, and the protection rules. All state comes from
 * the engine; nothing here decides anything.
 */

const TONE = { ok: 'text-ok-ink', bad: 'text-bad-ink', warn: 'text-warn', mut: 'text-t2' } as const;

function Box({ title, sub, children, className }: { title: string; sub?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn('min-w-0 rounded-md border border-bd bg-s1 p-2.5', className)}>
      <h4 className="m-0 text-sm font-semibold">{title}</h4>
      {sub && <p className="m-0 mb-1.5 text-xs text-t2">{sub}</p>}
      <div className="grid gap-1.5 text-sm">{children}</div>
    </section>
  );
}

function StateIcon({ state }: { state: 'success' | 'failure' | 'pending' | 'skipped' | 'cancelled' | 'waiting' }) {
  if (state === 'success') return <CircleCheck className="size-4 shrink-0 text-ok-ink" aria-label="עבר" />;
  if (state === 'failure' || state === 'cancelled') return <CircleX className="size-4 shrink-0 text-bad-ink" aria-label={state === 'failure' ? 'נכשל' : 'בוטל'} />;
  if (state === 'skipped') return <CircleDashed className="size-4 shrink-0 text-t2" aria-label="דולג" />;
  return <CircleDashed className="size-4 shrink-0 text-warn" aria-label="ממתין" />;
}

function remoteOf(s: Session) {
  const rr = s.remotes.origin ?? Object.values(s.remotes)[0];
  return rr ?? null;
}

const STATE_HE = { open: 'פתוח', merged: 'מוזג', closed: 'סגור' } as const;

/** Pull requests: state, reviews, checks and what still blocks the merge. */
export function PrPanel({ session, version }: { session: Session; version: number }) {
  void version;
  const rr = remoteOf(session);
  const hub = rr?.hub;
  if (!rr || !hub || rr.prs.length === 0) return <p className="m-0 rounded-md border border-bd bg-s2 p-3 text-sm text-t2">אין עדיין pull requests. דחפו ענף והריצו gh pr create.</p>;
  return (
    <div className="grid gap-2" aria-label="בקשות מיזוג">
      {rr.prs.map((p) => {
        const pr = fillPr(p, hub.me);
        const st = pr.state === 'open' ? mergeStatus(session, rr, hub, pr, { actor: hub.me }) : null;
        const { approvedBy, changesBy } = reviewState(hub, pr);
        const Icon = pr.state === 'merged' ? GitMerge : pr.state === 'closed' ? GitPullRequestClosed : pr.draft ? GitPullRequestDraft : GitPullRequest;
        const head = rr.branches[pr.head];
        const rows = head ? checkRows(hub, head) : [];
        return (
          <Box key={pr.n} title={`#${pr.n} ${pr.title}`} sub={`${pr.author}: ${pr.head} ← ${pr.base}`}>
            <div className="flex flex-wrap items-center gap-2">
              <Icon className={cn('size-4', pr.state === 'merged' ? 'text-vio' : pr.state === 'closed' ? 'text-bad-ink' : 'text-ok-ink')} aria-hidden="true" />
              <span>{pr.draft && pr.state === 'open' ? 'טיוטה' : STATE_HE[pr.state]}</span>
              {pr.method && <span className="text-t2" dir="ltr">({pr.method})</span>}
              {pr.labels.map((l) => (
                <span key={l} className="rounded-full border border-bd px-2 text-xs" dir="ltr">{l}</span>
              ))}
              {pr.auto && <span className="text-xs text-warn">מיזוג אוטומטי ({pr.auto})</span>}
            </div>
            {(pr.reviewers.length > 0 || approvedBy.length > 0 || changesBy.length > 0) && (
              <p className="m-0 text-xs text-t2" dir="ltr">
                {pr.reviewers.length > 0 && `requested: ${pr.reviewers.join(', ')}  `}
                {approvedBy.length > 0 && `approved: ${approvedBy.join(', ')}  `}
                {changesBy.length > 0 && `changes requested: ${changesBy.join(', ')}`}
              </p>
            )}
            {rows.length > 0 && (
              <ul className="m-0 flex list-none flex-wrap gap-x-3 gap-y-1 p-0" dir="ltr" aria-label="בדיקות">
                {rows.map((r) => (
                  <li key={r.name} className="flex items-center gap-1 font-mono text-xs">
                    <StateIcon state={r.state} />
                    {r.name}
                  </li>
                ))}
              </ul>
            )}
            {st && (
              <div className={cn('rounded border px-2 py-1 text-xs', st.ok ? 'border-ok-ink text-ok-ink' : 'border-bd text-t1')}>
                {st.ok ? 'אפשר למזג' : 'המיזוג חסום:'}
                {!st.ok && (
                  <ul className="m-0 mt-1 list-disc ps-4" dir="ltr">
                    {st.blockers.map((b) => (
                      <li key={b}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </Box>
        );
      })}
    </div>
  );
}

function RunView({ run }: { run: Run }) {
  const state = run.status === 'waiting' ? 'waiting' : run.conclusion === 'cancelled' ? 'cancelled' : run.conclusion === 'success' ? 'success' : 'failure';
  return (
    <details className="rounded border border-bd bg-s2 px-2 py-1">
      <summary className="flex cursor-pointer items-center gap-2" dir="ltr">
        <StateIcon state={state} />
        <span className="font-mono text-xs">#{run.id}</span>
        <span className="min-w-0 truncate">{run.workflow}</span>
        <span className="shrink-0 text-xs text-t2">{run.event} · {run.branch}</span>
      </summary>
      <div className="mt-1 grid gap-1" dir="ltr">
        {run.note && <p className="m-0 text-xs text-bad-ink">{run.note}</p>}
        {run.jobs.map((j) => (
          <div key={j.name}>
            <div className="flex items-center gap-1.5 font-mono text-xs">
              <StateIcon state={j.conclusion} />
              {j.name}
              {j.environment && <span className="text-t2">(environment: {j.environment})</span>}
            </div>
            <ul className="m-0 grid list-none gap-0.5 ps-5">
              {j.steps.map((st, i) => (
                <li key={i} className="font-mono text-xs">
                  <span className="flex items-center gap-1">
                    <StateIcon state={st.conclusion} />
                    {st.name}
                  </span>
                  {st.log.length > 0 && st.conclusion !== 'skipped' && <pre className="m-0 ps-5 text-t2 whitespace-pre-wrap">{st.log.join('\n')}</pre>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </details>
  );
}

/** Workflow files of the working folder with the linter's findings, and the runs the server has made. */
export function ActionsPanel({ session, version }: { session: Session; version: number }) {
  void version;
  const rr = remoteOf(session);
  const hub: Hub | undefined = rr?.hub;
  const local = session.repo.worktree;
  const files = workflowFiles(local);
  return (
    <div className="grid gap-2 lg:grid-cols-2">
      <Box title="קבצי workflow בתיקייה" sub="הבדיקה רצה אחרי כל פקודה, כמו actionlint">
        {files.length === 0 && <p className="m-0 text-t2">אין קבצים ב-.github/workflows</p>}
        {files.map(([path, text]) => {
          const d = validateWorkflow(text, { files: local, path });
          const errors = d.filter((x) => x.severity === 'error').length;
          return (
            <div key={path} dir="ltr" className="grid gap-0.5">
              <div className="flex items-center gap-1.5 font-mono text-xs font-semibold">
                <StateIcon state={errors ? 'failure' : d.length ? 'pending' : 'success'} />
                {path.replace('.github/workflows/', '')}
              </div>
              {d.map((x, i) => (
                <p key={i} className={cn('m-0 ps-5 font-mono text-xs', x.severity === 'error' ? TONE.bad : TONE.warn)}>
                  {x.line}: {x.message}
                </p>
              ))}
            </div>
          );
        })}
      </Box>
      <Box title="ריצות בשרת" sub="כל ריצה היא סימולציה: שום קוד לא מורץ באמת">
        {(!hub || hub.runs.length === 0) && <p className="m-0 text-t2">עוד אין ריצות. דחפו קומיט או פתחו pull request.</p>}
        {hub && [...hub.runs].reverse().slice(0, 8).map((r) => <RunView key={r.id} run={r} />)}
      </Box>
    </div>
  );
}

/** Protection rules, who may do what, environments and secrets, and the merge gate of open pull requests. */
export function ProtectPanel({ session, version }: { session: Session; version: number }) {
  void version;
  const rr = remoteOf(session);
  const hub = rr?.hub;
  if (!rr || !hub) return null;
  const main = defaultBranch(rr);
  const tip = rr.branches[main];
  const co = tip ? treeOf(rr, tip)['.github/CODEOWNERS'] : undefined;
  return (
    <div className="grid gap-2 lg:grid-cols-2">
      <Box title="כללי הגנה על ענפים" sub="Settings ← Branches">
        {hub.rules.length === 0 && <p className="m-0 text-t2">אין כללים: כל אחד עם הרשאת write יכול לדחוף ישר ל-{main}.</p>}
        {hub.rules.map((r) => (
          <p key={r.pattern} className="m-0">
            <b dir="ltr" className="font-mono">{r.pattern}</b>: <span dir="ltr">{describeRule(r)}</span>
          </p>
        ))}
        <p className="m-0 text-xs text-t2">ההרשאה שלכם: <span dir="ltr">{hub.roles[hub.me] ?? 'admin'}</span></p>
      </Box>
      <Box title="צוותים, סביבות וסודות">
        {Object.entries(hub.teams).map(([t, m]) => (
          <p key={t} className="m-0 text-xs" dir="ltr">team {hub.owner}/{t}: {m.join(', ')}</p>
        ))}
        {Object.entries(hub.envs).map(([n, e]) => (
          <p key={n} className="m-0 text-xs" dir="ltr">environment {n}: reviewers [{e.reviewers.join(', ')}] branches [{e.branches.join(', ') || 'any'}] secrets [{e.secrets.join(', ')}]</p>
        ))}
        <p className="m-0 text-xs" dir="ltr">repo secrets: {hub.secrets.join(', ') || '-'}</p>
        {co && <pre className="m-0 whitespace-pre-wrap font-mono text-xs" dir="ltr">{co}</pre>}
      </Box>
      <div className="lg:col-span-2">
        <PrPanel session={session} version={version} />
      </div>
    </div>
  );
}
