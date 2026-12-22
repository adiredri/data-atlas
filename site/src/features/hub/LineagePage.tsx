import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { ArrowLeft, GitBranch, Lightbulb } from 'lucide-react';
import { AppLink, IsoNode, Ltr, useDevice, usePhone } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { CardRow, StatCard } from '@/ui/IconCard';
import { Dag, type DagNode } from './Dag';
import { Box, HubPage, Section, TableChipLink, TablesRail } from './HubFrame';
import { PhoneLineage } from './phone/PhoneLineage';
import { LAYERS, closure, depths, tableHref, tableIndex } from './lib';
import type { HubData } from './types';

const DEFAULT = 'gold.agent_commission_summary';

/** Where a long table name may wrap: after a dot or an underscore, so the full name stays readable. */
const breakable = (k: string) => k.split(/(?<=[._])/).flatMap((part, i) => (i === 0 ? [part] : [<wbr key={i} />, part]));
/** Characters of a table name that fit on one line of a box. */
const LINE = 16;

function Graph({ d, sel, onPick, only }: { d: HubData; sel: string; onPick: (k: string) => void; only?: boolean }) {
  const { byKey } = tableIndex(d);
  const { nodes, edges, up, down, nodeH } = useMemo(() => {
    const up = closure(byKey, sel, 'upstream');
    const down = closure(byKey, sel, 'downstream');
    const keep = new Set([sel, ...up, ...down]);
    const edges = [...keep].flatMap((k) => (byKey.get(k)?.lineage.upstream ?? []).filter((u) => keep.has(u)).map((u) => ({ from: u, to: k })));
    const dep = depths([...keep], edges);
    const nodes: DagNode[] = [...keep].map((k) => {
      const t = byKey.get(k);
      return {
        id: k,
        col: dep.get(k) ?? 0,
        label: `${k}${k === sel ? ' (נבחרת)' : ''}`,
        selected: k === sel,
        tone: k === sel ? 'pri' : t?.layer === 'gold' ? 'warn' : 'plain',
        render: (
          <>
            <Ltr mono className="text-sm font-semibold leading-tight [overflow-wrap:anywhere]">{breakable(k)}</Ltr>
            <span className="text-sm text-t2">{t?.layer ? LAYERS.find((l) => l.id === t.layer)?.label : ''}</span>
          </>
        ),
      };
    });
    const lines = Math.max(1, ...[...keep].map((k) => Math.ceil(k.length / LINE)));
    return { nodes, edges, up, down, nodeH: 18 + lines * 19 + 22 };
  }, [byKey, sel]);
  const t = byKey.get(sel);
  const dag = <Dag bare nodes={nodes} edges={edges} nodeW={184} nodeH={nodeH} gapX={32} gapY={12} label={`גרף שושלת של ${sel}`} onSelect={onPick} />;
  // the phone's full diagram: the drawing alone
  if (only) return dag;
  return (
    <>
      <Box
        title={<Ltr mono className="text-base">{sel}</Ltr>}
        icon={<GitBranch />}
        actions={t && <AppLink to={tableHref(t.id)} className="inline-flex items-center gap-1 text-sm font-semibold text-pri-ink no-underline">לדף הטבלה <ArrowLeft aria-hidden="true" className="size-4" /></AppLink>}
        bodyClassName="grid gap-3 p-3"
      >
        {dag}
        <p className="m-0 text-xs text-t2">החיצים מראים לאן הנתונים זורמים: מהמקורות (מימין) אל הטבלה שנבנית מהם (משמאל). {up.length} טבלאות במעלה הזרם, {down.length} במורד. לחיצה על טבלה בגרף בוחרת אותה.</p>
      </Box>
      {t && (
        <CardRow min="8rem" label="עובדות על הטבלה">
          <StatCard value={<Ltr>{LAYERS.find((l) => l.id === t.layer)?.label ?? t.layer}</Ltr>} label="שכבה" />
          <StatCard value={t.columns.filter((c) => !c.lineage).length} label="עמודות" />
          <StatCard value={t.keys.primary.length || '—'} label="עמודות מפתח" />
          <StatCard value={up.length} label="במעלה הזרם" />
          <StatCard value={down.length} label="במורד הזרם" />
        </CardRow>
      )}
      <BoxGrid cols={2} min="20rem">
        <Box title="מה קורה כאן" icon={<Lightbulb />}>
          <p className="m-0 max-w-prose text-sm"><IsoNode>{t?.summary ?? ''}</IsoNode></p>
          <p className="m-0 mt-2 max-w-prose text-sm text-t2">החיצים נובעים מניתוח הקוד (איזה קובץ קורא איזו טבלה ואיזה קובץ כותב אותה), ולא נכתבו ביד, ולכן הם לא יכולים להתיישן.</p>
        </Box>
        <Section id="upstream" title="במעלה הזרם: ממה היא נבנית">
          <div className="flex flex-wrap gap-1.5">{up.length ? up.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />) : <span className="text-sm text-t2">אין. זה מקור.</span>}</div>
        </Section>
        <Section id="downstream" title="במורד הזרם: מי תלוי בה">
          <div className="flex flex-wrap gap-1.5">{down.length ? down.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />) : <span className="text-sm text-t2">אף אחד. זה קצה השרשרת.</span>}</div>
        </Section>
      </BoxGrid>
    </>
  );
}

export default function LineagePage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('t') ?? DEFAULT;
  const pick = (k: string) => setParams({ t: k }, { replace: true });
  const phone = usePhone();
  return (
    <HubPage
      title="שושלת נתונים"
      phoneTitle="שושלת הנתונים"
      lead="בחר טבלה וראה את כל הדרך שלה: מאיזה מקורות היא נבנית, ומי נשען עליה. שינוי בטבלה כאן משפיע על כל מה שבמורד הזרם."
      rail={(d) => {
        const keys = d.tables.filter((t) => t.layer !== 'serving');
        const sel = keys.find((t) => t.key === asked) ?? keys.find((t) => t.key === DEFAULT);
        return <TablesRail d={d} id="hub-lineage" skipServing {...(sel ? { activeId: sel.id } : {})} onSelect={(tid) => { const t = d.tables.find((x) => x.id === tid); if (t) pick(t.key); }} />;
      }}
    >
      {(d) => {
        const keys = d.tables.filter((t) => t.layer !== 'serving');
        const sel = keys.some((t) => t.key === asked) ? asked : DEFAULT;
        if (phone) return <PhoneLineage d={d} sel={sel} onPick={pick} diagram={(choose) => <Graph only d={d} sel={sel} onPick={choose} />} />;
        return (
          <>
            {/* a phone has no rail: the table is chosen from a list here */}
            <PhonePick keys={keys.map((t) => t.key)} sel={sel} onPick={pick} />
            <Graph d={d} sel={sel} onPick={pick} />
          </>
        );
      }}
    </HubPage>
  );
}

/** The table switch for a phone, where the third rail does not fit: a plain list above the graph. */
function PhonePick({ keys, sel, onPick }: { keys: string[]; sel: string; onPick: (k: string) => void }) {
  const device = useDevice();
  if (device !== 'phone') return null;
  return (
    <label className="grid gap-1 text-sm text-t2">
      טבלה
      <select aria-label="טבלה" value={sel} onChange={(e) => onPick(e.target.value)} className="h-10 min-w-0 rounded-md border border-bd bg-s1 ps-2 pe-6 font-mono text-sm text-t1" dir="ltr">
        {keys.map((k) => <option key={k} value={k}>{k}</option>)}
      </select>
    </label>
  );
}
