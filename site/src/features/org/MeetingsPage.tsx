import { ArrowRight, Briefcase, Clock, ExternalLink, FileText, Lightbulb, ListOrdered, MessageSquareQuote, TriangleAlert, Users } from 'lucide-react';
import { AppLink, Badge, Callout, CardShell, IsoNode, Ltr, useDevice, usePhone } from '@/ui';
import { PhoneRows } from './PhoneRows';
import { ListRail } from '@/ui/ListRail';
import { LINK_PILL, NotFound, OrgPage, Section } from './OrgFrame';
import { PaneHeader } from '@/ui/PaneHeader';
import { Box, BoxGrid, Calm, Lines, MEETING_ICON, ShellData, toneAt } from './OrgWindow';
import { SpeakButton } from './speech';
import { useOrg } from './data';
import type { Params } from '@/app/router';

export function MeetingsPage() {
  const device = useDevice();
  const phone = usePhone();
  if (device !== 'phone') return <MeetingsWindow />;
  if (phone)
    return (
      <OrgPage title="סוגי פגישות" barTitle="פגישות">
        {(org) => <PhoneRows label="סוגי פגישות" rows={org.meetings.map((m) => {
          // a long length ("3 to 5 meetings of 2 hours") would cut the name, so it leads the second line instead
          const short = m.minutes.length <= 14;
          return { key: m.slug, title: m.he, sub: short ? m.purpose : `${m.minutes} · ${m.purpose}`, end: short ? <IsoNode>{m.minutes}</IsoNode> : undefined, to: `/org/meeting/${m.slug}` };
        })} />}
      </OrgPage>
    );
  return (
    <OrgPage title="סוגי פגישות" lead="כל פגישה: למה היא קיימת, מי משתתף, איך מנהלים אותה, מה מביאים, וביטויים באנגלית שאפשר להשתמש בהם.">
      {(org) => (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {org.meetings.map((m) => (
            <li key={m.slug} className="flex">
              <CardShell to={`/org/meeting/${m.slug}`} className="w-full">
                <h2 className="text-md font-semibold"><IsoNode>{m.he}</IsoNode></h2>
                <p className="text-sm text-t2"><Ltr>{m.en}</Ltr></p>
                <p className="text-sm"><IsoNode>{m.purpose}</IsoNode></p>
                <p className="mt-auto flex gap-1.5 pt-1"><Badge><span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5" /><IsoNode>{m.minutes}</IsoNode></span></Badge></p>
              </CardShell>
            </li>
          ))}
        </ul>
      )}
    </OrgPage>
  );
}

export function MeetingPage({ params }: { params: Params }) {
  const device = useDevice();
  if (device !== 'phone') return <MeetingsWindow slug={params.id} />;
  return (
    <OrgPage title="פגישה" back="/org/meetings">
      {(org) => {
        const m = org.meetings.find((x) => x.slug === params.id);
        if (!m) return <NotFound what="את הפגישה" />;
        const List = ({ items }: { items: string[] }) => (
          <ul className="m-0 grid list-disc gap-1.5 ps-5 text-md">
            {items.map((i) => (
              <li key={i}><IsoNode>{i}</IsoNode></li>
            ))}
          </ul>
        );
        return (
          <article className="grid min-w-0 gap-6">
            <div className="grid max-w-prose gap-1.5">
              <h2 className="text-xl font-semibold"><IsoNode>{m.he}</IsoNode> · <Ltr>{m.en}</Ltr></h2>
              <p className="text-md"><IsoNode>{m.purpose}</IsoNode></p>
              <p className="flex flex-wrap items-center gap-2 text-sm text-t2">
                <Badge><span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5" /><IsoNode>{m.minutes}</IsoNode></span></Badge>
                <span><IsoNode>{`משתתפים: ${m.participants}`}</IsoNode></span>
              </p>
            </div>
            {/* from 1024px the two lists sit side by side, so the text keeps a reading width and the page has no empty half */}
            <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
              <Section id="bring" title="מה מביאים"><List items={m.bring} /></Section>
              <Section id="run" title="איך מנהלים">
                <ol className="m-0 grid list-decimal gap-1.5 ps-5 text-md">
                  {m.how_to_run.map((i) => (
                    <li key={i}><IsoNode>{i}</IsoNode></li>
                  ))}
                </ol>
              </Section>
            </div>
            <Section id="phrases" title="ביטויים באנגלית" hint="אפשר להשמיע כל ביטוי, אם הדפדפן תומך בהקראה.">
              <ul className="m-0 grid list-none gap-2 p-0 md:grid-cols-2">
                {m.phrases.map((p) => (
                  <li key={p.phrase} className="flex items-center justify-between gap-3 rounded-md border border-bd bg-s1 p-3">
                    <span className="grid gap-0.5 text-sm">
                      <Ltr className="font-semibold">{p.phrase}</Ltr>
                      <span className="text-t2"><IsoNode>{p.he}</IsoNode></span>
                    </span>
                    <SpeakButton text={p.phrase} />
                  </li>
                ))}
              </ul>
            </Section>
            <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
              <Section id="pitfalls" title="מלכודות נפוצות"><List items={m.pitfalls} /></Section>
              <Callout kind="tip" title="הזווית של הדאטה"><IsoNode>{m.data_angle}</IsoNode></Callout>
            </div>
            {m.documents.length > 0 && (
              <Section id="docs" title="מסמכים קשורים">
                <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                  {m.documents.map((d) => (
                    <li key={d}>
                      <AppLink to={`/org/document/${d}`} className={LINK_PILL}>
                        <IsoNode>{org.documents.find((x) => x.slug === d)?.he ?? d}</IsoNode>
                      </AppLink>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {m.repo && (
              <a href={m.repo.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-pri-ink">
                <Ltr mono className="text-sm">{m.repo.path}</Ltr> <ExternalLink aria-hidden="true" className="size-3.5" />
                <span className="sr-only">(נפתח ב־GitHub)</span>
              </a>
            )}
            <AppLink to="/org/meetings" className="inline-flex items-center gap-1 text-sm text-pri-ink">
              <ArrowRight aria-hidden="true" className="size-4" /> לכל סוגי הפגישות
            </AppLink>
          </article>
        );
      }}
    </OrgPage>
  );
}

/** From 1024px (round 8, T5): the meetings are a list in rail 3 and the picked one fills the pane as boxes. */
function MeetingsWindow({ slug }: { slug?: string | undefined }) {
  const state = useOrg();
  return (
    <ShellData state={state} section="meetings" title="ישיבות" contentLabel="פרטי הישיבה">
      {(org) => {
        // no slug opens the first one; an unknown slug (an old link) says so instead of silently showing another entry
        const idx = slug === undefined ? 0 : org.meetings.findIndex((x) => x.slug === slug);
        const m = org.meetings[idx];
        return {
          bar: m ? { label: m.he, crumbs: [{ label: 'ישיבות', to: '/org/meetings' }] } : undefined,
          rail: (
            <ListRail
              id="org-meetings"
              label="סוגי ישיבות"
              searchable
              width="17rem"
              activeId={m?.slug}
              items={org.meetings.map((x, i) => ({ id: x.slug, label: x.he, sub: x.minutes, icon: MEETING_ICON[x.slug] ?? <Users />, tone: toneAt(i), to: `/org/meeting/${x.slug}` }))}
            />
          ),
          content: !m ? (
            <NotFound what="את הפגישה" />
          ) : (
            <article key={m.slug} className="grid min-w-0 content-start gap-3">
              <PaneHeader
                as="h2"
                icon={MEETING_ICON[m.slug] ?? <Users />}
                tone={toneAt(idx)}
                title={m.he}
                sub={<IsoNode>{m.purpose}</IsoNode>}
                meta={
                  <>
                    <Badge tone="ok"><span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5" /><IsoNode>{m.minutes}</IsoNode></span></Badge>
                    <Badge><Ltr>{m.en}</Ltr></Badge>
                  </>
                }
              />
              <BoxGrid cols={2} min="17rem">
                <Box title="מי משתתף" icon={<Users />}><Calm>{m.participants}</Calm></Box>
                <Box title="מה מביאים" icon={<Briefcase />}><Lines items={m.bring} /></Box>
                <Box title="איך מנהלים" icon={<ListOrdered />}><Lines items={m.how_to_run} numbered /></Box>
                <Box title="מלכודות נפוצות" icon={<TriangleAlert />}><Lines items={m.pitfalls} /></Box>
                <Box title="הזווית של הדאטה" icon={<Lightbulb />}><Calm>{m.data_angle}</Calm></Box>
                {(m.documents.length > 0 || m.repo) && (
                  <Box title="מסמכים וקבצים" icon={<FileText />}>
                    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                      {m.documents.map((d) => (
                        <li key={d}>
                          <AppLink to={`/org/document/${d}`} className={LINK_PILL}><IsoNode>{org.documents.find((x) => x.slug === d)?.he ?? d}</IsoNode></AppLink>
                        </li>
                      ))}
                    </ul>
                    {m.repo && (
                      <a href={m.repo.url} target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm text-pri-ink">
                        <Ltr mono className="text-sm">{m.repo.path}</Ltr> <ExternalLink aria-hidden="true" className="size-3.5" />
                        <span className="sr-only">(נפתח ב־GitHub)</span>
                      </a>
                    )}
                  </Box>
                )}
                <Box title="ביטויים באנגלית" icon={<MessageSquareQuote />} className="" >
                  <ul className="m-0 grid list-none gap-1.5 p-0">
                    {m.phrases.map((p) => (
                      <li key={p.phrase} className="flex items-center justify-between gap-3 rounded-md border border-bd bg-s1 px-3 py-1.5">
                        <span className="grid min-w-0 gap-0 text-sm">
                          <Ltr className="font-semibold">{p.phrase}</Ltr>
                          <span className="text-t2"><IsoNode>{p.he}</IsoNode></span>
                        </span>
                        <SpeakButton text={p.phrase} />
                      </li>
                    ))}
                  </ul>
                </Box>
              </BoxGrid>
            </article>
          ),
        };
      }}
    </ShellData>
  );
}
