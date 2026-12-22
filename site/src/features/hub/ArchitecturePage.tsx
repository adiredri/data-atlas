import { useState } from 'react';
import { Boxes, Layers, Server } from 'lucide-react';
import { AppLink, IsoNode, Ltr, ToolLogo, cn, usePhone } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { Box, CodeLink, HubPage, MainAside, Section, TableChipLink } from './HubFrame';
import { iconFor } from './icons';
import { tableIndex } from './lib';
import { PhoneArchitecture } from './phone/PhoneArchitecture';
import type { ArchNode, HubData } from './types';

function NodeButton({ n, on, onPick, card }: { n: ArchNode; on: boolean; onPick: (id: string) => void; card?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onPick(n.id)}
      className={cn(
        'motion-state flex w-full min-w-0 text-t1 transition-[box-shadow,border-color] hover:shadow-1',
        card
          ? 'h-full flex-col items-center justify-start gap-1.5 rounded-lg border bg-s1 p-3 text-center'
          : 'min-h-touch items-center gap-2.5 rounded-lg border bg-s1 p-2 text-start',
        on ? 'border-pri shadow-2 ring-2 ring-pri' : 'border-bd',
      )}
    >
      <ToolLogo name={n.title} icon={iconFor(n.icon)} className={card ? 'size-10' : 'size-8'} />
      <span className={cn('grid min-w-0 gap-0.5', card && 'justify-items-center')}>
        <b className="text-sm font-semibold"><IsoNode>{n.title}</IsoNode></b>
        <span className="text-xs text-t2"><IsoNode>{n.sub}</IsoNode></span>
      </span>
    </button>
  );
}

function Detail({ n, d }: { n: ArchNode; d: HubData }) {
  const { byKey } = tableIndex(d);
  const adrs = new Map(d.adrs.map((a) => [a.id, a]));
  const hasAside = Boolean(n.tables?.length || n.code?.length || n.adrs?.length);
  return (
    <Box
      title={<span className="grid"><span><IsoNode>{n.title}</IsoNode></span><span className="text-sm font-normal text-t2"><IsoNode>{n.sub}</IsoNode></span></span>}
      icon={<Boxes />}
      className="border-pri"
      bodyClassName="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3 p-4"
    >
      <MainAside
        aside={
          hasAside ? (
            <>
              {!!n.tables?.length && (
                <div className="grid gap-1.5">
                  <b className="text-sm">טבלאות</b>
                  <div className="flex flex-wrap gap-1.5">{n.tables.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />)}</div>
                </div>
              )}
              {!!n.code?.length && (
                <div className="grid gap-1.5">
                  <b className="text-sm">הקוד</b>
                  <ul className="m-0 grid list-none gap-1 p-0 text-sm">
                    {n.code.map((c) => (
                      <li key={c.path} className="flex flex-wrap items-center gap-2">
                        <span className="text-t2"><IsoNode>{c.label}</IsoNode></span>
                        <CodeLink to={{ path: c.path }} label={c.path} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {!!n.adrs?.length && (
                <div className="grid gap-1.5">
                  <b className="text-sm">החלטות</b>
                  <ul className="m-0 grid list-none gap-1 p-0 text-sm">
                    {n.adrs.map((a) => (
                      <li key={a}>
                        <AppLink to={`/hub/adrs#adr-${a}`} className="text-pri-ink">
                          <Ltr>{a}</Ltr> · <IsoNode>{adrs.get(a)?.title ?? ''}</IsoNode>
                        </AppLink>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : null
        }
      >
        <p className="max-w-prose text-md"><IsoNode>{n.text}</IsoNode></p>
      </MainAside>
    </Box>
  );
}

export default function ArchitecturePage() {
  const [pick, setPick] = useState<string>('');
  const phone = usePhone();
  return (
    <HubPage title="ארכיטקטורה" lead="כל החלקים בצינור, מימין למקורות ועד ההגשה משמאל. לחץ על חלק כדי לראות מה הוא עושה ובאיזה קוד.">
      {(d) => {
        if (phone) return <PhoneArchitecture d={d} detail={(n) => <Detail n={n} d={d} />} />;
        const all = [...d.architecture.nodes, ...d.architecture.rails];
        const sel = all.find((n) => n.id === pick) ?? d.architecture.nodes[0];
        return (
          <>
            <Section id="flow" title="מערכת הפוליסות מקצה לקצה" icon={<Layers />} hint="הנתונים זורמים מימין לשמאל: ממקורות הנתונים, דרך השכבות, ועד ההגשה. המספרים מראים את הסדר.">
              <BoxGrid cols={5} min="11rem" equal label="חמש תחנות של הנתונים">
                {d.architecture.columns.map((c, i) => (
                  <div key={c.id} className="grid content-start gap-2 rounded-lg border border-bd bg-s2 p-2.5">
                    <div className="grid gap-0.5 px-1">
                      <h3 className="m-0 text-sm font-semibold"><span aria-hidden="true" className="me-1.5 text-t2">{i + 1}.</span><IsoNode>{c.title}</IsoNode></h3>
                      <p className="m-0 text-xs text-t2"><IsoNode>{c.note}</IsoNode></p>
                    </div>
                    {d.architecture.nodes.filter((n) => n.column === c.id).map((n) => (
                      <NodeButton key={n.id} n={n} on={sel?.id === n.id} onPick={setPick} />
                    ))}
                  </div>
                ))}
              </BoxGrid>
            </Section>
            <Section id="rails" title="מה מלווה את כל הדרך" icon={<Server />} hint="תזמון, פריסה ותשתית: הם לא מעבדים נתונים, אבל בלעדיהם שום דבר לא רץ.">
              <BoxGrid cols={4} min="11rem" equal label="מה שמלווה את הצינור">
                {d.architecture.rails.map((n) => <NodeButton key={n.id} n={n} on={sel?.id === n.id} onPick={setPick} card />)}
              </BoxGrid>
            </Section>
            {sel && <Detail n={sel} d={d} />}
          </>
        );
      }}
    </HubPage>
  );
}
