import { Fragment, type ReactNode } from 'react';
import { Columns3, GitBranch, Info, Link2, ShieldCheck, Table2 } from 'lucide-react';
import { useBarTitle } from '@/app/barTitle';
import { BoxGrid } from '@/ui/BoxGrid';
import { EntryHeader } from '@/ui/EntryHeader';
import { AppLink, Badge, Callout, Chip, IsoNode, Ltr, cn, useDevice } from '@/ui';
import { Box, CodeLink, LayerBadge, TableChipLink, layerMark } from './HubFrame';
import { tableIndex } from './lib';
import type { Column, HubData, TableCard } from './types';

const MODE: Record<string, string> = {
  append: 'append: כל הרצה מוסיפה שורות ולא נוגעת בקיימות',
  overwrite: 'overwrite: כל הרצה בונה את הטבלה מחדש מההתחלה',
  merge: 'merge: שורות חדשות נכנסות, ושורות קיימות מתעדכנות לפי המפתח',
};

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-sm text-t2">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </>
  );
}

/** One grid for the header and every row, so name, type and description line up down the list. */
const COLS = 'lg:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,9fr)] lg:items-baseline lg:gap-5';

function ColumnRow({ c, t, masked }: { c: Column; t: TableCard; masked: boolean }) {
  const isKey = t.keys.primary.includes(c.name);
  return (
    <li className={cn('grid gap-1 py-2.5', COLS)}>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Ltr mono className="break-all text-sm font-semibold">{c.name}</Ltr>
        {isKey && <Badge tone="level">מפתח</Badge>}
        {c.pii && <Badge tone="warn">מידע אישי</Badge>}
        {masked && <Badge tone="ok">מוסתר בהגשה</Badge>}
        {c.nullable === false && <Badge>NOT NULL</Badge>}
      </div>
      <Ltr mono className="text-sm text-t2">{c.type}</Ltr>
      <p className="text-sm text-t1">{c.description ? <IsoNode>{c.description}</IsoNode> : <span className="text-t2">עמודת שושלת שהצינור מוסיף</span>}</p>
    </li>
  );
}

/** Sample rows: a scrolling table on desktop, one readable card per row on a phone (board P-20). */
function SampleRows({ t, cols }: { t: TableCard; cols: string[] }) {
  const device = useDevice();
  if (device === 'phone') {
    return (
      <ul aria-label={`שורות לדוגמה מ־${t.key}`} className="m-0 grid list-none gap-2.5 p-0">
        {t.sample.map((r, i) => (
          <li key={i} className="rounded-2xl bg-s1 p-3.5 shadow-1">
            <dl dir="ltr" className="m-0 grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 font-mono text-xs">
              {cols.map((c) => (
                <Fragment key={c}>
                  <dt className="text-t2 [overflow-wrap:anywhere]">{c}</dt>
                  <dd className="m-0 text-start [overflow-wrap:anywhere]">{String(r[c] ?? '∅')}</dd>
                </Fragment>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div role="region" aria-label={`שורות לדוגמה מ־${t.key}`} tabIndex={0} dir="ltr" className="max-w-full overflow-x-auto rounded-2xl bg-s1 shadow-1">
      <table className="w-full border-collapse font-mono text-xs">
        <thead>
          <tr>{cols.map((c) => <th key={c} scope="col" className="whitespace-nowrap border-b border-bd px-2.5 py-1.5 text-start font-semibold text-t2">{c}</th>)}</tr>
        </thead>
        <tbody>
          {t.sample.map((r, i) => (
            <tr key={i}>{cols.map((c) => <td key={c} className="whitespace-nowrap border-b border-bd px-2.5 py-1.5 text-start last:border-b-0">{String(r[c] ?? '∅')}</td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The page of one table, as boxes under its header (round 9, F5): the columns first, then the facts, the way in and out, and the checks. */
export function TableBody({ t, d }: { t: TableCard; d: HubData }) {
  const { byKey, byId } = tableIndex(d);
  const jobs = new Map(d.jobs.map((j) => [j.id, j]));
  const own = t.columns.filter((c) => !c.lineage);
  const lineage = t.columns.filter((c) => c.lineage);
  const masked = new Set(t.masked_columns ?? []);
  const base = t.of ? byId.get(t.of) : undefined;
  const pk = t.keys.primary;
  const rows = t.sample.length ? Object.keys(t.sample[0] ?? {}) : [];
  const mark = layerMark(t.layer);
  useBarTitle(t.key, [{ label: 'טבלאות', to: '/hub/tables' }]);
  return (
    <>
      <EntryHeader
        as="h2"
        icon={mark.icon}
        tone={mark.tone}
        title={<Ltr mono className="[overflow-wrap:anywhere]">{t.key}</Ltr>}
        subtitle={<IsoNode>{t.summary}</IsoNode>}
        tags={
          <>
            <Chip>{own.length} עמודות</Chip>
            {t.mode && <Chip tone="level">{t.mode}</Chip>}
            <LayerBadge layer={t.layer} />
          </>
        }
      />

      {t.layer === 'serving' && (
        <Callout kind="repo" title="תצוגה מוגנת">
          זו view לאנליסטים ולא טבלה. {masked.size > 0 ? `${masked.size} עמודות של מידע אישי מוסתרות בה` : 'אין בה עמודות של מידע אישי'}
          {t.row_filtered ? ', והשורות מסוננות לפי ההרשאה של מי שמסתכל.' : '.'}
        </Callout>
      )}
      {t.layer === 'bronze' && pk.includes('_raw') && (
        <Callout kind="trap" title="אין כאן מפתח אמיתי">
          הטבלה שומרת את הטקסט הגולמי של כל שורה כמו שהגיע, לכן אין עמודות להסתמך עליהן. המפתח האמיתי נקבע רק ב־Silver, אחרי שהטקסט מפוענח.
        </Callout>
      )}

      <Box title="עמודות" icon={<Columns3 />} tone="blue" bodyClassName="p-0">
        <div className="grid gap-0 px-4 pb-2 pt-1">
          <div aria-hidden="true" className={cn('hidden pb-1 pt-2 text-xs font-semibold text-t2 lg:grid', COLS)}>
            <span>עמודה</span>
            <span dir="ltr" className="text-start">type</span>
            <span>תיאור</span>
          </div>
          <ul className="m-0 list-none divide-y divide-bd p-0">
            {own.map((c) => <ColumnRow key={c.name} c={c} t={t} masked={masked.has(c.name)} />)}
          </ul>
          {lineage.length > 0 && (
            <details className="mt-1 border-t border-bd pt-2 text-sm">
              <summary className="cursor-pointer font-semibold">{lineage.length} עמודות שושלת שהצינור מוסיף</summary>
              <p className="mt-1 text-t2">הן אומרות מאיזה קובץ ובאיזו הרצה כל שורה הגיעה, כך שאפשר תמיד לחזור למקור.</p>
              <ul className="m-0 mt-1.5 flex list-none flex-wrap gap-1.5 p-0">
                {lineage.map((c) => <li key={c.name}><Chip><Ltr mono>{c.name}</Ltr></Chip></li>)}
              </ul>
            </details>
          )}
        </div>
      </Box>

      <BoxGrid cols={2} min="22rem">
        <Box title="פרטי הטבלה" icon={<Info />} tone="indigo">
          <dl className="m-0 grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <Fact label="גרעין (grain)"><IsoNode>{t.grain}</IsoNode></Fact>
            <Fact label="מפתח ראשי">{pk.length ? pk.map((k, i) => <Fragment key={k}>{i > 0 && ', '}<Ltr mono>{k}</Ltr></Fragment>) : '—'}</Fact>
            {t.mode && (
              <Fact label="איך נכתבת">
                <IsoNode>{MODE[t.mode] ?? t.mode}</IsoNode>
                {t.partition_by.length > 0 && <div className="mt-1 text-t2">מחולקת לפי <Ltr mono>{t.partition_by.join(', ')}</Ltr></div>}
              </Fact>
            )}
            {t.writer && <Fact label="הקוד שכותב אותה"><CodeLink to={t.writer} /></Fact>}
            {t.built_by.length > 0 && (
              <Fact label="נבנית ב־job">
                <ul className="m-0 grid list-none gap-0.5 p-0">
                  {t.built_by.map((b) => (
                    <li key={`${b.job}${b.task}`}>
                      <AppLink to={`/hub/job/${b.job}`} className="text-pri-ink"><Ltr mono>{b.job}</Ltr> › <Ltr mono>{b.task}</Ltr></AppLink>
                      {jobs.get(b.job)?.schedule?.time && <span className="text-t2"> · {jobs.get(b.job)?.schedule?.time}</span>}
                    </li>
                  ))}
                </ul>
              </Fact>
            )}
            {t.source && <Fact label="מערכת מקור"><Ltr mono>{t.source}</Ltr></Fact>}
            {base && <Fact label="חושפת את"><TableChipLink k={base.key} byKey={byKey} /></Fact>}
          </dl>
        </Box>

        <Box title="מאיפה היא באה ולאן היא הולכת" icon={<GitBranch />} tone="purple">
          <div className="grid gap-3">
            <div className="grid content-start gap-1.5">
              <b className="text-sm">נבנית מ</b>
              <div className="flex flex-wrap gap-1.5">
                {t.lineage.upstream.length ? t.lineage.upstream.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />) : <span className="text-sm text-t2">מקור חיצוני: קבצים שמגיעים לאזור הנחיתה</span>}
              </div>
            </div>
            <div className="grid content-start gap-1.5">
              <b className="text-sm">משמשת את</b>
              <div className="flex flex-wrap gap-1.5">
                {t.lineage.downstream.length ? t.lineage.downstream.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />) : <span className="text-sm text-t2">אף טבלה אחרת. זה קצה השרשרת.</span>}
              </div>
            </div>
            <AppLink to={`/hub/lineage?t=${t.key}`} className="w-fit text-sm text-pri-ink">הצג בגרף השושלת</AppLink>
            {t.readers.length > 0 && (
              <div className="grid gap-1.5">
                <b className="text-sm">קוד שקורא אותה</b>
                <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
                  {t.readers.map((r) => <li key={`${r.path}${r.symbol}`}><CodeLink to={r} /></li>)}
                </ul>
              </div>
            )}
          </div>
        </Box>

        {t.keys.foreign && t.keys.foreign.length > 0 && (
          <Box title="קשרים לטבלאות אחרות" icon={<Link2 />} tone="teal">
            <ul className="m-0 grid list-none gap-1 p-0 text-sm">
              {t.keys.foreign.map((f) => (
                <li key={f.columns.join()}><Ltr mono>{f.columns.join(', ')}</Ltr> ← <Ltr mono>{f.references}</Ltr></li>
              ))}
            </ul>
          </Box>
        )}

        {t.dq_rules.length > 0 && (
          <Box title="בדיקות איכות" icon={<ShieldCheck />} tone="green">
            <p className="m-0 mb-2 text-sm text-t2">error עוצר את הריצה כשעוברים את הסף. warn רק נרשם בדוח.</p>
            <ul className="m-0 grid list-none gap-2 p-0">
              {t.dq_rules.map((r) => (
                <li key={r.name} className="grid gap-1 rounded-md border border-bd p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Chip tone={r.severity === 'error' ? 'bad' : 'warn'} dot>{r.severity === 'error' ? 'שגיאה' : 'אזהרה'}</Chip>
                    <Ltr mono className="text-sm font-semibold">{r.name}</Ltr>
                  </div>
                  <p className="m-0 text-sm text-t2" dir="ltr">{r.description}</p>
                </li>
              ))}
            </ul>
          </Box>
        )}
      </BoxGrid>

      {rows.length > 0 && (
        <Box title="שורות לדוגמה" icon={<Table2 />} tone="orange">
          <p className="m-0 mb-2 text-sm text-t2">מהרצה של הצינור על נתונים סינתטיים קטנים. מידע אישי מוחלף בערך מומצא.</p>
          <SampleRows t={t} cols={rows} />
        </Box>
      )}
    </>
  );
}

