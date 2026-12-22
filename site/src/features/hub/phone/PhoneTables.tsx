import { Fragment, useState } from 'react';
import { ChevronLeft, GitBranch, SearchX } from 'lucide-react';
import { AppLink, Badge, Button, Callout, Chip, EmptyState, IsoNode, Ltr, SearchField, SegmentedControl } from '@/ui';
import { Fold } from '@/features/library/Fold';
import { CodeLink, LayerBadge, TableChipLink } from '../HubFrame';
import { LAYERS, searchTables, tableHref, tableIndex } from '../lib';
import { MODE, SampleRows } from '../TablePage';
import type { Column, HubData, Layer, TableCard } from '../types';

const card = 'm-0 list-none divide-y divide-bd overflow-hidden rounded-lg border border-bd bg-s1 p-0';
const columnsOf = (t: TableCard) => t.columns.filter((c) => !c.lineage);

/** The catalog on a phone: search, the layer, and one row per table with its layer and size. */
export function PhoneCatalog({ d, layer, setLayer }: { d: HubData; layer: Layer | 'all'; setLayer: (v: string) => void }) {
  const [q, setQ] = useState('');
  const list = searchTables(d.tables, q, layer);
  return (
    <>
      <SearchField value={q} onChange={setQ} label="חיפוש טבלה" placeholder={`חיפוש ב-${d.tables.length} טבלאות`} />
      <SegmentedControl
        label="סינון לפי שכבה"
        value={layer}
        onValueChange={setLayer}
        className="phone:grid phone:w-full [&_[role=radio]]:px-1"
        items={[{ value: 'all', label: 'הכול' }, ...LAYERS.map((l) => ({ value: l.id, label: <span dir="ltr">{l.label}</span> }))]}
      />
      <p role="status" className="sr-only">
        {list.length} מתוך {d.tables.length} טבלאות
      </p>
      {list.length === 0 ? (
        <EmptyState icon={<SearchX />} title="לא נמצאה טבלה שמתאימה" hint="נסו מילה אחרת, או שכבה אחרת." />
      ) : (
        <ul aria-label="הטבלאות" className={card}>
          {list.map((t) => (
            <li key={t.id}>
              <AppLink to={tableHref(t.id)} className="flex min-h-13 items-center gap-2 px-3 py-1.5 text-t1 no-underline">
                <span className="grid min-w-0 flex-1">
                  <bdi dir="ltr" className="truncate text-end font-mono text-sm font-semibold">
                    {t.name}
                  </bdi>
                  <span className="truncate text-sm text-t2">
                    <IsoNode>{t.summary}</IsoNode>
                  </span>
                </span>
                <span className="grid shrink-0 justify-items-end gap-0.5">
                  <LayerBadge layer={t.layer} />
                  <span className="text-xs text-t2">{columnsOf(t).length} עמודות</span>
                </span>
                <ChevronLeft aria-hidden="true" className="size-4 shrink-0 text-t3" />
              </AppLink>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Columns({ t }: { t: TableCard }) {
  const [q, setQ] = useState('');
  const masked = new Set(t.masked_columns ?? []);
  const own = columnsOf(t);
  const lineage = t.columns.filter((c) => c.lineage);
  const needle = q.trim().toLowerCase();
  const match = (c: Column) => !needle || `${c.name} ${c.type} ${c.description ?? ''}`.toLowerCase().includes(needle);
  const shown = own.filter(match);
  return (
    <>
      <SearchField value={q} onChange={setQ} label="חיפוש עמודה" placeholder={`חיפוש ב-${own.length} עמודות`} />
      {shown.length === 0 ? (
        <p className="m-0 text-sm text-t2">אין עמודה שמתאימה.</p>
      ) : (
        <ul aria-label="העמודות" className={card}>
          {shown.map((c) => (
            <li key={c.name} className="flex min-h-13 items-center gap-2 px-3 py-1.5">
              <span className="grid min-w-0 flex-1">
                <bdi dir="ltr" className="text-end font-mono text-sm font-semibold [overflow-wrap:anywhere]">
                  {c.name}
                </bdi>
                <span className="text-sm text-t2">{c.description ? <IsoNode>{c.description}</IsoNode> : 'עמודת שושלת שהצינור מוסיף'}</span>
              </span>
              <span className="flex max-w-2/5 shrink-0 flex-wrap justify-end gap-1">
                {t.keys.primary.includes(c.name) && <Badge tone="level">מפתח</Badge>}
                {c.pii && <Badge tone="warn">מידע אישי</Badge>}
                {masked.has(c.name) && <Badge tone="ok">מוסתר בהגשה</Badge>}
                {c.nullable === false && <Badge>NOT NULL</Badge>}
                <Chip>
                  <Ltr mono>{c.type}</Ltr>
                </Chip>
              </span>
            </li>
          ))}
        </ul>
      )}
      {lineage.length > 0 && (
        <Fold title={`${lineage.length} עמודות שושלת שהצינור מוסיף`}>
          <p className="m-0 text-sm text-t2">הן אומרות מאיזה קובץ ובאיזו הרצה כל שורה הגיעה, כך שאפשר תמיד לחזור למקור.</p>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {lineage.map((c) => (
              <li key={c.name}>
                <Chip>
                  <Ltr mono>{c.name}</Ltr>
                </Chip>
              </li>
            ))}
          </ul>
        </Fold>
      )}
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5 px-3 py-2.5 text-sm">
      <dt className="text-t2">{label}</dt>
      <dd className="m-0 min-w-0">{children}</dd>
    </div>
  );
}

function Facts({ t }: { t: TableCard }) {
  const pk = t.keys.primary;
  return (
    <>
      <dl className="m-0 divide-y divide-bd rounded-lg border border-bd bg-s1">
        <Row label="גרעין (grain)">
          <IsoNode>{t.grain}</IsoNode>
        </Row>
        <Row label="מפתח ראשי">
          {pk.length
            ? pk.map((k, i) => (
                <Fragment key={k}>
                  {i > 0 && ', '}
                  <Ltr mono>{k}</Ltr>
                </Fragment>
              ))
            : '—'}
        </Row>
        {t.mode && (
          <Row label="איך נכתבת">
            <IsoNode>{MODE[t.mode] ?? t.mode}</IsoNode>
            {t.partition_by.length > 0 && (
              <div className="text-t2">
                מחולקת לפי <Ltr mono>{t.partition_by.join(', ')}</Ltr>
              </div>
            )}
          </Row>
        )}
        {t.source && (
          <Row label="מערכת מקור">
            <Ltr mono>{t.source}</Ltr>
          </Row>
        )}
      </dl>
      {t.keys.foreign && t.keys.foreign.length > 0 && (
        <Fold title="קשרים לטבלאות אחרות">
          <ul className="m-0 grid list-none gap-1 p-0 text-sm">
            {t.keys.foreign.map((f) => (
              <li key={f.columns.join()}>
                <Ltr mono>{f.columns.join(', ')}</Ltr> ← <Ltr mono>{f.references}</Ltr>
              </li>
            ))}
          </ul>
        </Fold>
      )}
      {t.dq_rules.length > 0 && (
        <Fold title="בדיקות איכות" hint={`${t.dq_rules.length} בדיקות`}>
          <p className="m-0 text-sm text-t2">error עוצר את הריצה כשעוברים את הסף. warn רק נרשם בדוח.</p>
          {t.dq_rules.map((r) => (
            <div key={r.name} className="grid gap-1 rounded-md border border-bd p-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone={r.severity === 'error' ? 'bad' : 'warn'} dot>
                  {r.severity === 'error' ? 'שגיאה' : 'אזהרה'}
                </Chip>
                <Ltr mono className="text-sm font-semibold [overflow-wrap:anywhere]">
                  {r.name}
                </Ltr>
              </div>
              <p className="m-0 text-sm text-t2" dir="ltr">
                {r.description}
              </p>
            </div>
          ))}
        </Fold>
      )}
    </>
  );
}

function Origin({ t, d }: { t: TableCard; d: HubData }) {
  const { byKey, byId } = tableIndex(d);
  const base = t.of ? byId.get(t.of) : undefined;
  const chips = (keys: string[], none: string) => (
    <div className="flex flex-wrap gap-2 [&_a]:min-h-touch">
      {keys.length ? keys.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />) : <span className="text-sm text-t2">{none}</span>}
    </div>
  );
  return (
    <>
      <div className="grid gap-1.5">
        <b className="text-sm">נבנית מ</b>
        {chips(t.lineage.upstream, 'מקור חיצוני: קבצים שמגיעים לאזור הנחיתה')}
      </div>
      <div className="grid gap-1.5">
        <b className="text-sm">משמשת את</b>
        {chips(t.lineage.downstream, 'אף טבלה אחרת. זה קצה השרשרת.')}
      </div>
      {base && (
        <div className="grid gap-1.5">
          <b className="text-sm">חושפת את</b>
          {chips([base.key], '')}
        </div>
      )}
      <AppLink to={`/hub/lineage?t=${t.key}`} className="flex min-h-13 items-center gap-2.5 rounded-lg border border-bd bg-s1 px-3 font-semibold text-t1 no-underline">
        <GitBranch aria-hidden="true" className="size-4.5 text-pri-ink" />
        <span className="flex-1">הדרך של הטבלה בשושלת</span>
        <ChevronLeft aria-hidden="true" className="size-4 text-t3" />
      </AppLink>
    </>
  );
}

function Code({ t, d }: { t: TableCard; d: HubData }) {
  const jobs = new Map(d.jobs.map((j) => [j.id, j]));
  return (
    <dl className="m-0 divide-y divide-bd rounded-lg border border-bd bg-s1 [&_a]:min-h-touch [&_a]:items-center">
      {t.writer && (
        <Row label="הקוד שכותב אותה">
          <CodeLink to={t.writer} />
        </Row>
      )}
      {t.built_by.length > 0 && (
        <Row label="נבנית ב־job">
          {t.built_by.map((b) => (
            <div key={`${b.job}${b.task}`} className="flex flex-wrap items-center gap-x-1">
              <AppLink to={`/hub/job/${b.job}`} className="inline-flex flex-wrap gap-x-1 text-pri-ink">
                <Ltr mono>{b.job}</Ltr> › <Ltr mono>{b.task}</Ltr>
              </AppLink>
              {jobs.get(b.job)?.schedule?.time && <span className="text-t2"> · {jobs.get(b.job)?.schedule?.time}</span>}
            </div>
          ))}
        </Row>
      )}
      <Row label="קוד שקורא אותה">
        {t.readers.length ? (
          <ul className="m-0 grid list-none p-0">
            {t.readers.map((r) => (
              <li key={`${r.path}${r.symbol}`}>
                <CodeLink to={r} />
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-t2">אין קוד שקורא אותה.</span>
        )}
      </Row>
    </dl>
  );
}

const TABS = [
  { value: 'columns', label: 'עמודות' },
  { value: 'facts', label: 'פרטים' },
  { value: 'sample', label: 'דוגמה' },
  { value: 'origin', label: 'מקור' },
  { value: 'code', label: 'קוד' },
];

/** One table on a phone: its sentence, and one part at a time. */
export function PhoneTable({ t, d }: { t: TableCard; d: HubData }) {
  const [tab, setTab] = useState('columns');
  const rows = t.sample.length ? Object.keys(t.sample[0] ?? {}) : [];
  const masked = t.masked_columns?.length ?? 0;
  return (
    <>
      <SegmentedControl label="חלקי הטבלה" value={tab} onValueChange={setTab} items={TABS.filter((x) => x.value !== 'sample' || rows.length > 0)} className="phone:grid phone:w-full [&_[role=radio]]:px-1" />
      <p className="m-0 text-md">
        <IsoNode>{t.summary}</IsoNode>
      </p>
      <div className="flex flex-wrap gap-1.5">
        <LayerBadge layer={t.layer} />
        {t.mode && <Chip tone="level">{t.mode}</Chip>}
        <Chip>{columnsOf(t).length} עמודות</Chip>
      </div>
      {t.layer === 'serving' && (
        <Callout kind="repo" title="תצוגה מוגנת">
          זו view לאנליסטים ולא טבלה. {masked > 0 ? `${masked} עמודות של מידע אישי מוסתרות בה` : 'אין בה עמודות של מידע אישי'}
          {t.row_filtered ? ', והשורות מסוננות לפי ההרשאה של מי שמסתכל.' : '.'}
        </Callout>
      )}
      {t.layer === 'bronze' && t.keys.primary.includes('_raw') && (
        <Callout kind="trap" title="אין כאן מפתח אמיתי">
          הטבלה שומרת את הטקסט הגולמי של כל שורה כמו שהגיע, לכן אין עמודות להסתמך עליהן. המפתח האמיתי נקבע רק ב־Silver, אחרי שהטקסט מפוענח.
        </Callout>
      )}
      {tab === 'columns' && <Columns key={t.id} t={t} />}
      {tab === 'facts' && <Facts t={t} />}
      {tab === 'sample' && (
        <>
          <p className="m-0 text-sm text-t2">מהרצה של הצינור על נתונים סינתטיים קטנים. מידע אישי מוחלף בערך מומצא.</p>
          <SampleRows t={t} cols={rows} />
        </>
      )}
      {tab === 'origin' && <Origin t={t} d={d} />}
      {tab === 'code' && <Code t={t} d={d} />}
    </>
  );
}

export function NoTable() {
  return (
    <EmptyState
      icon={<SearchX />}
      title="אין טבלה כזאת"
      hint="ייתכן שהקישור ישן. ברשימה כל הטבלאות הקיימות."
      action={
        <AppLink to="/hub/tables" className="no-underline">
          <Button variant="secondary" size="sm" tabIndex={-1}>
            לקטלוג הטבלאות
          </Button>
        </AppLink>
      }
    />
  );
}
