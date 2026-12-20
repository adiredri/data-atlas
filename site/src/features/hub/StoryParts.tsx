import { CalendarClock, CircleCheck, Clock, Flag, Mic, Server } from 'lucide-react';
import { AppLink, IsoNode, Ltr } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { CardRow, StatCard } from '@/ui/IconCard';
import { NavTile, type Tone } from '@/ui/shell/Nav';
import { Box, CodeLink, TableChipLink } from './HubFrame';
import type { HubData } from './types';
import { tableIndex } from './lib';

const STEP_TONES: Tone[] = ['orange', 'purple', 'blue', 'yellow', 'teal', 'green', 'indigo', 'pink', 'red'];
const RULE_ICONS = [<CalendarClock key="a" />, <CircleCheck key="b" />, <Server key="c" />, <Clock key="d" />];

/** The story of one commission, as boxes (part of the hub's story page). */
export function StoryBody({ d }: { d: HubData }) {
  const { byKey } = tableIndex(d);
  const adrById = new Map(d.adrs.map((a) => [a.id, a]));
  return (
    <>
      <Box title="הבעיה" icon={<Flag />} tone="red">
        <p style={{ columnWidth: '24rem', columnGap: '2rem' }} className="m-0 text-md leading-relaxed">
          <IsoNode>{d.story.intro}</IsoNode>
        </p>
      </Box>

      <CardRow min="9rem" label="ארבעה כללים עסקיים">
        {d.story.rules.map((r, i) => (
          <StatCard key={r.label} value={<span className="whitespace-nowrap">{r.value}</span>} label={r.label} hint={r.text} icon={RULE_ICONS[i % RULE_ICONS.length]} />
        ))}
      </CardRow>
      {d.story.code && (
        <p className="m-0 text-sm text-t2">
          הכללים חיים במקום אחד בקוד: <CodeLink to={d.story.code} />
        </p>
      )}

      <Box title="התחנות" icon={<CalendarClock />} tone="indigo">
        <BoxGrid cols={3} min="16rem" equal label="תשע התחנות של עמלה אחת">
          {d.story.steps.map((s, i) => (
            <article key={s.id} className="grid min-w-0 content-start gap-1.5 rounded-md border border-bd p-3">
              <div className="flex items-center gap-2">
                <NavTile tone={STEP_TONES[i % STEP_TONES.length] ?? 'blue'} className="size-7 rounded-sm text-xs font-bold tabular-nums"><span aria-hidden="true">{i + 1}</span></NavTile>
                <h3 className="m-0 min-w-0 text-base font-semibold">
                  <IsoNode>{s.title}</IsoNode>
                </h3>
              </div>
              <p className="m-0 text-sm text-t1">
                <IsoNode>{s.body}</IsoNode>
              </p>
              {Boolean(s.tables?.length || s.adrs?.length) && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {s.tables?.map((k) => (
                    <TableChipLink key={k} k={k} byKey={byKey} />
                  ))}
                  {s.adrs?.map((a) => (
                    <AppLink
                      key={a}
                      to={`/hub/adrs#adr-${a}`}
                      className="inline-flex items-center gap-1 rounded-sm border border-bd bg-s1 px-2.5 py-0.5 text-sm text-t1 no-underline hover:bg-fill-2"
                    >
                      החלטה <Ltr>{a}</Ltr>
                      <span className="sr-only">: {adrById.get(a)?.title}</span>
                    </AppLink>
                  ))}
                </div>
              )}
            </article>
          ))}
        </BoxGrid>
      </Box>

      <Box title="שאלה נפוצה בראיון" icon={<Mic />} tone="pink">
        <p className="m-0 max-w-prose text-md leading-relaxed">
          &quot;מה קורה כשפוליסה מתבטלת אחרי שהעמלה שולמה?&quot; התשובה כאן: אם זה בתוך חלון של 90 יום, העמלה חוזרת כסכום שלילי (chargeback) ומתקזזת בחישוב של
          החודש. ואם עמלה מגיעה באיחור, היא לא משכתבת את העבר אלא משולמת כהתאמה בתקופה הפתוחה הבאה.
        </p>
      </Box>
    </>
  );
}
