import { CalendarClock, CircleCheck, Clock, Flag, Mic, Server } from 'lucide-react';
import { AppLink, IsoNode, Ltr } from '@/ui';
import { CardRow, StatCard } from '@/ui/IconCard';
import { Box, CodeLink, HubPage, TableChipLink } from './HubFrame';
import { tableIndex } from './lib';

const RULE_ICONS = [<CalendarClock key="a" />, <CircleCheck key="b" />, <Server key="c" />, <Clock key="d" />];

export default function StoryPage() {
  return (
    <HubPage title="הסיפור" phoneTitle="מסלול של שקל עמלה" lead="עסקה אחת, מהחתימה של הלקוח ועד הדשבורד של הסוכן. בדרך נפגוש כל כלל עסקי וכל טבלה.">
      {(d) => {
        const { byKey } = tableIndex(d);
        const adrById = new Map(d.adrs.map((a) => [a.id, a]));
        return (
          <>
            <Box title="הבעיה" icon={<Flag />} tone="red">
              <p className="m-0 max-w-prose text-md leading-relaxed"><IsoNode>{d.story.intro}</IsoNode></p>
            </Box>

            <CardRow min="10rem" label="ארבעה כללים עסקיים">
              {d.story.rules.map((r, i) => (
                <StatCard key={r.label} value={r.value} label={r.label} hint={r.text} icon={RULE_ICONS[i % RULE_ICONS.length]} />
              ))}
            </CardRow>
            {d.story.code && (
              <p className="m-0 text-sm text-t2">
                הכללים חיים במקום אחד בקוד: <CodeLink to={d.story.code} />
              </p>
            )}

            <Box title="התחנות" icon={<CalendarClock />} tone="indigo">
              <ol className="m-0 grid list-none gap-2 p-0">
                {d.story.steps.map((s, i) => (
                  <li key={s.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-md border border-bd p-3">
                    <span aria-hidden="true" className="grid size-8 place-items-center rounded-sm bg-pri-s text-sm font-semibold text-pri-ink tabular-nums">{i + 1}</span>
                    <div className="grid min-w-0 gap-1">
                      <h3 className="m-0 text-md font-semibold"><IsoNode>{s.title}</IsoNode></h3>
                      <p className="m-0 max-w-prose text-sm text-t1"><IsoNode>{s.body}</IsoNode></p>
                      {Boolean(s.tables?.length || s.adrs?.length) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          {s.tables?.map((k) => <TableChipLink key={k} k={k} byKey={byKey} />)}
                          {s.adrs?.map((a) => (
                            <AppLink key={a} to={`/hub/adrs#adr-${a}`} className="inline-flex items-center gap-1 rounded-sm border border-bd bg-s1 px-2.5 py-0.5 text-sm text-t1 no-underline hover:bg-fill-2">
                              החלטה <Ltr>{a}</Ltr>
                              <span className="sr-only">: {adrById.get(a)?.title}</span>
                            </AppLink>
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </Box>

            <Box title="שאלה נפוצה בראיון" icon={<Mic />} tone="pink">
              <p className="m-0 max-w-prose text-md leading-relaxed">
                &quot;מה קורה כשפוליסה מתבטלת אחרי שהעמלה שולמה?&quot; התשובה כאן: אם זה בתוך חלון של 90 יום, העמלה חוזרת כסכום שלילי (chargeback) ומתקזזת בחישוב של החודש. ואם עמלה מגיעה באיחור, היא לא משכתבת את העבר אלא משולמת כהתאמה בתקופה הפתוחה הבאה.
              </p>
            </Box>
          </>
        );
      }}
    </HubPage>
  );
}
