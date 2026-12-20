import { useState } from 'react';
import { CalendarRange, CheckCheck, Code2, Database, FileText, Layers, MessageCircle, TriangleAlert, Users } from 'lucide-react';
import { AppLink, Badge, Callout, CardShell, IsoNode, NavTile, cn, useDevice, type NavTone } from '@/ui';
import { ListRail } from '@/ui/ListRail';
import { LINK_PILL, LINK_PILL_BRAND, OrgPage } from './OrgFrame';
import { PaneHeader } from '@/ui/PaneHeader';
import { Box, BoxGrid, Calm, ShellData } from './OrgWindow';
import { useOrg } from './data';

function JourneyPhone() {
  return (
    <OrgPage title="המסע של בקשה לדאטה" lead="בקשה פשוטה כמו למה העמלות ירדו ברבעון עוברת בארגון דרך שישה שלבים. בכל שלב יש תפקיד אחר שמחזיק את הכדור, ובכל שלב אפשר להיתקע.">
      {(org) => {
        const j = org.journey;
        if (!j) return null;
        return (
          <>
            <p className="max-w-prose text-md"><IsoNode>{j.intro}</IsoNode></p>
            <ol className="m-0 grid list-none gap-3 p-0">
              {j.steps.map((s, i) => {
                const meeting = s.meeting ? org.meetings.find((m) => m.slug === s.meeting) : undefined;
                const doc = s.document ? org.documents.find((d) => d.slug === s.document) : undefined;
                return (
                  <li key={s.title}>
                    <CardShell className="gap-3 lg:gap-4">
                      <h2 className="flex items-center gap-3 text-lg font-semibold">
                        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-pri-s text-md text-pri-ink">{i + 1}</span>
                        <IsoNode>{s.title}</IsoNode>
                      </h2>
                      {/* from 1024px the step text and its roles sit beside the "where it gets stuck" note, so the card is not one long stripe */}
                      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-6">
                        <div className="grid min-w-0 content-start gap-3">
                          <p className="max-w-prose text-md"><IsoNode>{s.text}</IsoNode></p>
                          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="תפקידים בשלב">
                            {s.roles.map((r) => (
                              <li key={r}>
                                <AppLink to={`/org/role/${r}`} className={LINK_PILL}>
                                  <IsoNode>{org.roles.get(r)?.he ?? r}</IsoNode>
                                </AppLink>
                              </li>
                            ))}
                          </ul>
                          {(meeting || doc) && (
                            <p className="flex flex-wrap items-center gap-2 text-sm">
                              {meeting && <AppLink to={`/org/meeting/${meeting.slug}`} className={LINK_PILL_BRAND}>פגישה: <IsoNode>{meeting.he}</IsoNode></AppLink>}
                              {doc && <AppLink to={`/org/document/${doc.slug}`} className={LINK_PILL_BRAND}>מסמך: <IsoNode>{doc.he}</IsoNode></AppLink>}
                            </p>
                          )}
                        </div>
                        {s.stuck && <Callout kind="trap" title="איפה נתקעים"><IsoNode>{s.stuck}</IsoNode></Callout>}
                      </div>
                    </CardShell>
                  </li>
                );
              })}
            </ol>
          </>
        );
      }}
    </OrgPage>
  );
}

const STEP_ICON = [<MessageCircle key="a" />, <Users key="b" />, <Database key="c" />, <Layers key="d" />, <Code2 key="e" />, <CheckCheck key="f" />];
const STEP_TONE: NavTone[] = ['blue', 'purple', 'orange', 'indigo', 'teal', 'green'];
const stepIcon = (i: number) => STEP_ICON[i % STEP_ICON.length];
const stepTone = (i: number) => STEP_TONE[i % STEP_TONE.length]!;

export default function JourneyPage() {
  return useDevice() === 'phone' ? <JourneyPhone /> : <JourneyWindow />;
}

/** From 1024px (round 8, T5): the step track on top, the steps as rail 3, the picked step as boxes. */
function JourneyWindow() {
  const state = useOrg();
  const [at, setAt] = useState(0);
  return (
    <ShellData state={state} section="journey" title="מסע של בקשה" contentLabel="שלב במסע">
      {(org) => {
        const j = org.journey;
        if (!j) return { content: null };
        const idx = Math.min(at, j.steps.length - 1);
        const s = j.steps[idx]!;
        const meeting = s.meeting ? org.meetings.find((m) => m.slug === s.meeting) : undefined;
        const doc = s.document ? org.documents.find((d) => d.slug === s.document) : undefined;
        return {
          rail: (
            <ListRail
              id="org-journey"
              label="שלבי המסע"
              searchable
              width="17rem"
              activeId={String(idx)}
              onSelect={(id) => setAt(Number(id))}
              items={j.steps.map((x, i) => ({ id: String(i), label: `${i + 1}. ${x.title}`, sub: x.text, icon: stepIcon(i), tone: stepTone(i) }))}
            />
          ),
          content: (
            <div className="grid min-w-0 content-start gap-3">
              <section aria-label="שלבי המסע" className="grid min-w-0 gap-3 rounded-lg border border-bd bg-s1 px-4 py-3 shadow-1">
                <p className="m-0 max-w-prose text-sm text-t2"><IsoNode>{j.intro}</IsoNode></p>
                <ol className="m-0 flex list-none p-0">
                  {j.steps.map((x, i) => (
                    <li key={x.title} className="relative flex min-w-0 flex-1 flex-col items-center">
                      {i < j.steps.length - 1 && <span aria-hidden="true" className={cn('absolute start-1/2 top-6 h-0.5 w-full -translate-y-1/2', i < idx ? 'bg-pri' : 'bg-bd')} />}
                      <button type="button" aria-current={i === idx ? 'step' : undefined} onClick={() => setAt(i)} className="motion-state relative z-10 grid min-w-0 justify-items-center gap-1.5 border-0 bg-transparent p-0 text-t1">
                        <NavTile tone={i <= idx ? stepTone(i) : 'navy'} className={cn('size-12 rounded-lg [&_svg]:size-5', i > idx && 'opacity-35', i === idx && 'ring-2 ring-pri ring-offset-2 ring-offset-s1')}>
                          {stepIcon(i)}
                        </NavTile>
                        <span className={cn('max-w-full px-1 text-center text-sm leading-tight', i === idx ? 'font-semibold text-pri-ink' : 'text-t2')}><IsoNode>{x.title}</IsoNode></span>
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
              <PaneHeader
                as="h2"
                icon={stepIcon(idx)}
                tone={stepTone(idx)}
                title={`שלב ${idx + 1} · ${s.title}`}
                sub={<IsoNode>{s.text}</IsoNode>}
                meta={<Badge>{`${idx + 1} מתוך ${j.steps.length}`}</Badge>}
              />
              <BoxGrid cols={3} min="14rem">
                <Box title="מי מחזיק את הכדור" icon={<Users />} tone="purple">
                  <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="תפקידים בשלב">
                    {s.roles.map((r) => (
                      <li key={r}>
                        <AppLink to={`/org/role/${r}`} className={LINK_PILL}><IsoNode>{org.roles.get(r)?.he ?? r}</IsoNode></AppLink>
                      </li>
                    ))}
                  </ul>
                </Box>
                {s.stuck && <Box title="איפה נתקעים" icon={<TriangleAlert />} tone="red"><Calm>{s.stuck}</Calm></Box>}
                {(meeting || doc) && (
                  <Box title="ישיבה ומסמך בשלב" icon={meeting ? <CalendarRange /> : <FileText />} tone="green">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {meeting && <AppLink to={`/org/meeting/${meeting.slug}`} className={LINK_PILL_BRAND}>ישיבה: <IsoNode>{meeting.he}</IsoNode></AppLink>}
                      {doc && <AppLink to={`/org/document/${doc.slug}`} className={LINK_PILL_BRAND}>מסמך: <IsoNode>{doc.he}</IsoNode></AppLink>}
                    </div>
                  </Box>
                )}
              </BoxGrid>
            </div>
          ),
        };
      }}
    </ShellData>
  );
}
