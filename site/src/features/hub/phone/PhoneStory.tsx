import { useState } from 'react';
import { AppLink, Chip, IsoNode, Ltr, SegmentedControl } from '@/ui';
import { Station } from '@/ui/Station';
import { Fold } from '@/features/library/Fold';
import { CodeLink, TableChipLink } from '../HubFrame';
import { HISTORY_STATUS } from '../HistoryParts';
import { GITHUB, tableIndex } from '../lib';
import type { HubData } from '../types';

const adrPill = 'inline-flex min-h-touch items-center gap-1 rounded-sm border border-bd bg-s1 px-2.5 text-sm text-t1 no-underline';
const list = 'm-0 list-none divide-y divide-bd rounded-lg border border-bd bg-s1 p-0';

/** The story of one commission on a phone: the problem, the rules, and the stations folded. */
export function PhoneStory({ d }: { d: HubData }) {
  const { byKey } = tableIndex(d);
  const adrById = new Map(d.adrs.map((a) => [a.id, a]));
  return (
    <>
      <p className="m-0 text-md leading-relaxed">
        <IsoNode>{d.story.intro}</IsoNode>
      </p>
      <ul aria-label="ארבעה כללים עסקיים" className={list}>
        {d.story.rules.map((r) => (
          <li key={r.label} className="grid gap-0.5 px-3 py-2">
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-md font-semibold">
                <IsoNode>{r.label}</IsoNode>
              </span>
              <b className="shrink-0 text-md whitespace-nowrap tabular-nums">{r.value.replace(/-(?=\d)/g, '\u200e-')}</b>
            </span>
            <span className="text-sm text-t2">
              <IsoNode>{r.text}</IsoNode>
            </span>
          </li>
        ))}
      </ul>
      {d.story.code && (
        <p className="m-0 flex min-h-touch flex-wrap items-center gap-1 text-sm text-t2">
          הכללים חיים במקום אחד בקוד: <CodeLink to={d.story.code} />
        </p>
      )}
      <h2 className="m-0 text-md font-bold">התחנות</h2>
      {d.story.steps.map((s, i) => (
        <Fold key={s.id} title={<IsoNode>{s.title}</IsoNode>} icon={<b className="text-sm">{i + 1}</b>} open={i === 0}>
          <p className="m-0 text-md">
            <IsoNode>{s.body}</IsoNode>
          </p>
          {Boolean(s.tables?.length || s.adrs?.length) && (
            <div className="flex flex-wrap gap-2 [&_a]:min-h-touch">
              {s.tables?.map((k) => (
                <TableChipLink key={k} k={k} byKey={byKey} />
              ))}
              {s.adrs?.map((a) => (
                <AppLink key={a} to={`/hub/adrs#adr-${a}`} className={adrPill}>
                  החלטה <Ltr>{a}</Ltr>
                  <span className="sr-only">: {adrById.get(a)?.title}</span>
                </AppLink>
              ))}
            </div>
          )}
        </Fold>
      ))}
      <Fold title="שאלה נפוצה בראיון">
        <p className="m-0 text-md leading-relaxed">
          &quot;מה קורה כשפוליסה מתבטלת אחרי שהעמלה שולמה?&quot; התשובה כאן: אם זה בתוך חלון של 90 יום, העמלה חוזרת כסכום שלילי (chargeback) ומתקזזת בחישוב של החודש. ואם עמלה מגיעה באיחור, היא לא
          משכתבת את העבר אלא משולמת כהתאמה בתקופה הפתוחה הבאה.
        </p>
      </Fold>
    </>
  );
}

/** One evening of the pipeline as stations; a tap on a step opens what happens in it. */
export function PhoneDay({ d }: { d: HubData }) {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <>
      <ol aria-label="שלבי הערב" className="m-0 grid list-none rounded-lg border border-bd bg-s1 px-3 py-1">
        {d.day.map((s, i) => (
          <li key={`${s.job}-${s.task}-${i}`} className="flex items-stretch gap-2.5">
            <Station state={open === i ? 'current' : 'started'} first={i === 0} last={i === d.day.length - 1} />
            <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] py-1">
              <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="grid min-h-13 content-center border-0 bg-transparent p-0 text-start text-t1">
                <span className="text-xs text-t2 tabular-nums">
                  <IsoNode>{s.time}</IsoNode>
                </span>
                <span className="text-md font-semibold leading-snug">
                  <IsoNode>{s.title}</IsoNode>
                </span>
              </button>
              {open === i && (
                <div className="grid justify-items-start gap-1 pb-2">
                  <p className="m-0 text-sm text-t2">
                    <IsoNode>{s.body}</IsoNode>
                  </p>
                  <AppLink to={`/hub/job/${s.job}`} className={adrPill}>
                    <Ltr mono>{s.task}</Ltr>
                  </AppLink>
                </div>
              )}
            </div>
          </li>
        ))}
      </ol>
      <Fold title="ומה אם משהו נופל?" hint="כשל באמצע לא משאיר חצי תוצאה">
        {d.failures.map((f) => (
          <div key={f.task} className="grid gap-1 rounded-md border border-bd p-2.5 text-sm">
            <b className="text-bad-ink">
              נכשל: <Ltr mono>{f.task}</Ltr>
            </b>
            <p className="m-0">
              <b>מתי: </b>
              <IsoNode>{f.when}</IsoNode>
            </p>
            <p className="m-0">
              <b>למה: </b>
              <IsoNode>{f.why}</IsoNode>
            </p>
            <p className="m-0">
              <b>מה קורה: </b>
              <IsoNode>{f.what}</IsoNode>
            </p>
          </div>
        ))}
      </Fold>
      <Fold title="Backfill: להריץ יום שפספסנו">
        <p className="m-0 text-sm">
          רוצים להריץ יום שפספסנו, או כמה ימים ברצף? ה־job בשם <Ltr mono>commissions_backfill</Ltr> מריץ את אותה לוגיקה בלולאת for_each, יום אחרי יום.
        </p>
      </Fold>
    </>
  );
}

/** The phases of the project, folded, with the changes of each inside. */
export function PhoneHistory({ d }: { d: HubData }) {
  const [status, setStatus] = useState('all');
  const { byKey } = tableIndex(d);
  return (
    <>
      <SegmentedControl label="סטטוס שלב" items={HISTORY_STATUS} value={status} onValueChange={setStatus} className="phone:grid phone:w-full" />
      {d.phases
        .filter((p) => status === 'all' || (status === 'done' ? p.status === 'done' : p.status !== 'done'))
        .map((p) => {
          const prs = d.history.filter((h) => h.phase === p.id);
          return (
            <Fold key={p.id} title={<IsoNode>{p.title}</IsoNode>} hint={`${p.status === 'done' ? 'הושלם' : 'עוד לא'}${prs.length ? ` · ${prs.length} שינויים` : ''}`}>
              <p className="m-0 text-sm text-t2">
                <IsoNode>{p.summary}</IsoNode>
              </p>
              {prs.map((h) => (
                <Fold key={h.pr} title={<IsoNode>{h.title}</IsoNode>} hint={<span dir="ltr">{h.date}</span>}>
                  <p className="m-0 text-sm text-t2">
                    <IsoNode>{h.summary}</IsoNode>
                  </p>
                  <div className="flex flex-wrap items-center gap-2 [&_a]:min-h-touch">
                    <a href={`${GITHUB}/pull/${h.pr}`} target="_blank" rel="noreferrer" className="inline-flex items-center text-sm font-semibold text-pri-ink">
                      <Ltr>PR #{h.pr}</Ltr>
                      <span className="sr-only"> (נפתח ב־GitHub)</span>
                    </a>
                    {h.adrs?.map((a) => (
                      <AppLink key={a} to={`/hub/adrs#adr-${a}`} className={adrPill}>
                        החלטה <Ltr>{a}</Ltr>
                      </AppLink>
                    ))}
                    {h.tables?.map((k) => (
                      <TableChipLink key={k} k={k} byKey={byKey} />
                    ))}
                  </div>
                </Fold>
              ))}
              {prs.length === 0 && <Chip>עוד אין שינויים</Chip>}
            </Fold>
          );
        })}
    </>
  );
}
