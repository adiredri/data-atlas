import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { FileText, Gavel, Tags, Table2 } from 'lucide-react';
import { Chip, IsoNode, Ltr, SegmentedControl, useDevice, usePhone } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { EntryHeader } from '@/ui/EntryHeader';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { ListRail, type RailItem } from '@/ui/ListRail';
import { CheckCircle2, Scale, Sparkles, XCircle } from 'lucide-react';
import type { Tone } from '@/ui/shell/Nav';
import { Box, CodeLink, HubPage, TableChipLink } from './HubFrame';
import { tableIndex } from './lib';
import { PhoneAdrs } from './phone/PhoneAdrs';
import type { Adr, HubData } from './types';

const SCOPES = [
  { value: 'all', label: 'הכול' },
  { value: 'project', label: 'הצינור' },
  { value: 'course', label: 'האתר' },
];

/** The tile of an ADR by its state (the same marks as `KINDS.adr` in kindTile, which is too heavy to load for one page). */
const ADR_LOOK: Record<string, { icon: typeof CheckCircle2; tone: Tone }> = {
  accepted: { icon: CheckCircle2, tone: 'green' },
  proposed: { icon: Sparkles, tone: 'yellow' },
  superseded: { icon: Scale, tone: 'purple' },
  deprecated: { icon: XCircle, tone: 'red' },
};
const adrLook = (a: Adr) => ADR_LOOK[a.status.toLowerCase()] ?? ADR_LOOK['accepted']!;

/** The decision the address names (`#adr-0012`), else the first of those shown. */
const pickAdr = (shown: Adr[], hash: string): Adr | undefined => shown.find((a) => hash === `#adr-${a.key}`) ?? shown[0];

function Detail({ a, d }: { a: Adr; d: HubData }) {
  const { byKey } = tableIndex(d);
  const k = adrLook(a);
  const Icon = k.icon;
  return (
    <>
      <EntryHeader
        as="h2"
        icon={<Icon />}
        tone={k.tone}
        title={<span className="flex min-w-0 flex-wrap items-baseline gap-2"><Ltr mono className="text-t2">ADR {a.id}</Ltr><IsoNode>{a.title}</IsoNode></span>}
        subtitle={a.date ? <span dir="ltr">{a.date}</span> : undefined}
        tags={
          <>
            {a.scope === 'course' && <Chip>אתר הלימוד</Chip>}
            <Chip tone={a.status === 'Accepted' ? 'ok' : 'neutral'} dot>{a.status === 'Accepted' ? 'התקבלה' : a.status}</Chip>
          </>
        }
      />
      <BoxGrid cols={2} min="20rem">
        <Box title="ההחלטה" icon={<Gavel />}>
          <p className="m-0 max-w-prose text-sm leading-relaxed"><IsoNode>{a.summary}</IsoNode></p>
        </Box>
        <Box title="המסמך המלא" icon={<FileText />}>
          <div className="grid gap-2 text-sm">
            <span dir="ltr" className="min-w-0 text-start text-t2 [overflow-wrap:anywhere]">{a.title_en}</span>
            <CodeLink to={{ path: a.path }} label="המסמך המלא (באנגלית)" />
          </div>
        </Box>
        {a.tables.length > 0 && (
          <Box title="טבלאות שההחלטה נוגעת בהן" icon={<Table2 />}>
            <div className="flex flex-wrap gap-1.5">{a.tables.map((t) => <TableChipLink key={t} k={t} byKey={byKey} />)}</div>
          </Box>
        )}
        {a.tags && a.tags.length > 0 && (
          <Box title="נושאים" icon={<Tags />}>
            <div className="flex flex-wrap gap-1.5">{a.tags.map((t) => <Chip key={t}>{t}</Chip>)}</div>
          </Box>
        )}
      </BoxGrid>
    </>
  );
}

export default function AdrsPage() {
  const [scope, setScope] = useState('all');
  const { hash } = useLocation();
  const navigate = useNavigate();
  const device = useDevice();
  const phone = usePhone();
  const inScope = (d: HubData) => d.adrs.filter((a) => scope === 'all' || a.scope === scope);
  return (
    <HubPage
      title="החלטות (ADR)"
      phoneTitle="החלטות ארכיטקטוניות"
      lead="כל החלטה גדולה נרשמת ב־ADR: מה הוחלט, אילו חלופות נשקלו ולמה נבחרה זו. כאן התקציר בעברית, והמסמך המלא באנגלית."
      filters={(d) => (
        <FilterBar id="hub-adrs" label="סינון ההחלטות" count={scope === 'all' ? 0 : 1} onClear={() => setScope('all')} summary={SCOPES.find((s) => s.value === scope)?.label} end={<span className="px-1 text-sm text-t2 tabular-nums">{inScope(d).length} החלטות</span>}>
          <FilterField label="תחום">
            <SegmentedControl label="סינון החלטות" items={SCOPES} value={scope} onValueChange={setScope} />
          </FilterField>
        </FilterBar>
      )}
      rail={(d) => {
        const shown = inScope(d);
        const items: RailItem[] = shown.map((a) => ({ id: a.key, label: `ADR ${a.id}`, sub: a.title, icon: (() => { const I = adrLook(a).icon; return <I />; })(), tone: adrLook(a).tone }));
        return <ListRail id="hub-adrs" label="רשימת ההחלטות" searchable width="18.5rem" items={items} {...(pickAdr(shown, hash) ? { activeId: pickAdr(shown, hash)!.key } : {})} onSelect={(key) => navigate(`/hub/adrs#adr-${key}`, { replace: true })} />;
      }}
    >
      {(d) => {
        const shown = inScope(d);
        // a phone has no third rail: every decision is a section of the page, and an address scrolls to its decision
        if (phone)
          return (
            <PhoneAdrs
              shown={shown}
              d={d}
              hash={hash}
              scope={scope}
              setScope={setScope}
              scopes={SCOPES}
              icon={(a) => {
                const I = adrLook(a).icon;
                return <I />;
              }}
            />
          );
        if (device === 'phone') return <PhoneList shown={shown} d={d} hash={hash} />;
        const a = pickAdr(shown, hash);
        return a ? <Detail a={a} d={d} /> : <p className="m-0 text-sm text-t2">אין החלטות בתחום הזה.</p>;
      }}
    </HubPage>
  );
}

function PhoneList({ shown, d, hash }: { shown: Adr[]; d: HubData; hash: string }) {
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView({ block: 'start' });
  }, [hash]);
  return (
    <>
      {shown.map((a) => (
        <div key={a.key} id={`adr-${a.key}`} className="grid scroll-mt-4 gap-3">
          <Detail a={a} d={d} />
        </div>
      ))}
    </>
  );
}
