import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { GitBranch, Lightbulb } from 'lucide-react';
import { AppLink, Button, IsoNode, Ltr } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { Dag, type DagNode } from './Dag';
import { Box, HubPage, LayerBadge, Section, TableChipLink } from './HubFrame';
import { LAYERS, closure, depths, tableHref, tableIndex } from './lib';
import type { HubData } from './types';

const DEFAULT = 'gold.agent_commission_summary';

/** Where a long table name may wrap: after a dot or an underscore, so the full name stays readable. */
const breakable = (k: string) => k.split(/(?<=[._])/).flatMap((part, i) => (i === 0 ? [part] : [<wbr key={i} />, part]));
/** Characters of a table name that fit on one line of a box. */
const LINE = 20;

function Graph({ d, sel, onPick }: { d: HubData; sel: string; onPick: (k: string) => void }) {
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
  return (
    <>
      <Dag nodes={nodes} edges={edges} nodeW={228} nodeH={nodeH} gapX={40} gapY={12} label={`גרף שושלת של ${sel}`} onSelect={onPick} />
      <p className="text-sm text-t2">החיצים מראים לאן הנתונים זורמים: מהמקורות (מימין) אל הטבלה שנבנית מהם (משמאל). הגרף זז הצידה כשהוא רחב. לחיצה על טבלה בגרף בוחרת אותה במקום הטבלה הנוכחית. {up.length} טבלאות במעלה הזרם, {down.length} במורד.</p>
      <div className="grid gap-4 lg:grid-cols-2">
        <Section id="upstream" title="במעלה הזרם: ממה היא נבנית">
          <div className="flex flex-wrap gap-1.5">{up.length ? up.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />) : <span className="text-sm text-t2">אין. זה מקור.</span>}</div>
        </Section>
        <Section id="downstream" title="במורד הזרם: מי תלוי בה">
          <div className="flex flex-wrap gap-1.5">{down.length ? down.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />) : <span className="text-sm text-t2">אף אחד. זה קצה השרשרת.</span>}</div>
        </Section>
      </div>
    </>
  );
}

export default function LineagePage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get('t') ?? DEFAULT;
  const pick = (k: string) => setParams({ t: k }, { replace: true });
  return (
    <HubPage
      title="שושלת נתונים"
      phoneTitle="שושלת הנתונים"
      lead="בחר טבלה וראה את כל הדרך שלה: מאיזה מקורות היא נבנית, ומי נשען עליה. שינוי בטבלה כאן משפיע על כל מה שבמורד הזרם."
      filters={(d) => {
        const keys = d.tables.filter((t) => t.layer !== 'serving');
        const sel = keys.some((t) => t.key === asked) ? asked : DEFAULT;
        const t = keys.find((x) => x.key === sel);
        return (
          <FilterBar id="hub-lineage" label="בחירת טבלה" count={0} summary={sel} end={t && <AppLink to={tableHref(t.id)} className="no-underline"><Button variant="outline" size="sm" tabIndex={-1}>לדף הטבלה</Button></AppLink>}>
            <FilterField label="טבלה">
              <select aria-label="טבלה" value={sel} onChange={(e) => pick(e.target.value)} className="h-7 min-w-0 max-w-full rounded-sm border border-bd bg-s1 ps-2 pe-6 font-mono text-sm text-t1" dir="ltr">
                {LAYERS.filter((l) => l.id !== 'serving').map((l) => (
                  <optgroup key={l.id} label={l.label}>
                    {keys.filter((x) => x.layer === l.id).map((x) => <option key={x.key} value={x.key}>{x.key}</option>)}
                  </optgroup>
                ))}
              </select>
            </FilterField>
          </FilterBar>
        );
      }}
    >
      {(d) => {
        const keys = d.tables.filter((t) => t.layer !== 'serving');
        const sel = keys.some((t) => t.key === asked) ? asked : DEFAULT;
        const t = keys.find((x) => x.key === sel);
        return (
          <>
            {t && (
              <Box title={<Ltr mono className="text-base">{t.key}</Ltr>} icon={<GitBranch />} tone="indigo" actions={<LayerBadge layer={t.layer} />}>
                <p className="m-0 text-sm"><IsoNode>{t.summary}</IsoNode></p>
              </Box>
            )}
            <Graph d={d} sel={sel} onPick={pick} />
            <Box title="איך זה נבנה" icon={<Lightbulb />} tone="yellow">
              <p className="m-0 max-w-prose text-sm">החיצים נובעים מניתוח הקוד (איזה קובץ קורא איזו טבלה ואיזה קובץ כותב אותה), ולא נכתבו ביד, ולכן הם לא יכולים להתיישן.</p>
            </Box>
          </>
        );
      }}
    </HubPage>
  );
}
