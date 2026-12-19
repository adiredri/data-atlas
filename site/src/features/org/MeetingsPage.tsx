import { ArrowRight, Briefcase, Clock, ExternalLink, FileText, Lightbulb, ListOrdered, MessageSquareQuote, TriangleAlert, Users } from 'lucide-react';
import { AppLink, Badge, Callout, CardShell, IsoNode, Ltr, useDevice } from '@/ui';
import { FlowGrid, Panel } from '@/ui/Panel';
import { LINK_PILL, NotFound, OrgPage, Section } from './OrgFrame';
import { DetailHead, MEETING_ICON, ShellData, SideList, SideRow } from './OrgWindow';
import { SpeakButton } from './speech';
import { useOrg } from './data';
import type { Params } from '@/app/router';

export function MeetingsPage() {
  const device = useDevice();
  if (device !== 'phone') return <MeetingsWindow />;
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

const Bullets = ({ items }: { items: string[] }) => (
  <ul className="m-0 grid list-disc gap-2 ps-5 text-md">
    {items.map((i) => (
      <li key={i}><IsoNode>{i}</IsoNode></li>
    ))}
  </ul>
);

/** From 1024px (round 4, W5): the meetings are a list in the side menu and the picked one fills the content container. */
function MeetingsWindow({ slug }: { slug?: string | undefined }) {
  const state = useOrg();
  return (
    <ShellData
      state={state}
      section="meetings"
      title="סוגי פגישות"
      lead="כל פגישה: למה היא קיימת, מי משתתף, איך מנהלים אותה, מה מביאים, וביטויים באנגלית שאפשר להשתמש בהם."
      contentLabel="פרטי הפגישה"
    >
      {(org) => {
        // no slug opens the first one; an unknown slug (an old link) says so instead of silently showing another entry
        const idx = slug === undefined ? 0 : org.meetings.findIndex((x) => x.slug === slug);
        const m = org.meetings[idx];
        return {
          list: (
            <SideList label="סוגי פגישות" count={`${org.meetings.length} סוגי פגישות`}>
              {org.meetings.map((x, i) => (
                <li key={x.slug}>
                  <SideRow to={`/org/meeting/${x.slug}`} on={i === idx} icon={MEETING_ICON[x.slug] ?? <Users />} tone={i} title={x.he} sub={<Ltr>{x.en}</Ltr>} />
                </li>
              ))}
            </SideList>
          ),
          content: !m ? (
            <NotFound what="את הפגישה" />
          ) : (
            <article key={m.slug} className="grid min-w-0 gap-4 pe-1">
              <DetailHead icon={MEETING_ICON[m.slug] ?? <Users />} tone={idx} title={m.he} en={m.en}>
                <p className="m-0 max-w-prose text-md"><IsoNode>{m.purpose}</IsoNode></p>
                <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-t2">
                  <Badge><span className="inline-flex items-center gap-1"><Clock aria-hidden="true" className="size-3.5" /><IsoNode>{m.minutes}</IsoNode></span></Badge>
                  <span><IsoNode>{`משתתפים: ${m.participants}`}</IsoNode></span>
                </p>
              </DetailHead>
              <FlowGrid min="22rem">
                <Panel title="מה מביאים" icon={<Briefcase />}><Bullets items={m.bring} /></Panel>
                <Panel title="איך מנהלים" icon={<ListOrdered />}>
                  <ol className="m-0 grid list-decimal gap-2 ps-5 text-md">
                    {m.how_to_run.map((i) => (
                      <li key={i}><IsoNode>{i}</IsoNode></li>
                    ))}
                  </ol>
                </Panel>
                <Panel title="ביטויים באנגלית" icon={<MessageSquareQuote />} info="אפשר להשמיע כל ביטוי, אם הדפדפן תומך בהקראה.">
                  <ul className="m-0 grid list-none gap-2 p-0">
                    {m.phrases.map((p) => (
                      <li key={p.phrase} className="flex items-center justify-between gap-3 rounded-md bg-s2 p-3">
                        <span className="grid gap-0.5 text-sm">
                          <Ltr className="font-semibold">{p.phrase}</Ltr>
                          <span className="text-t2"><IsoNode>{p.he}</IsoNode></span>
                        </span>
                        <SpeakButton text={p.phrase} />
                      </li>
                    ))}
                  </ul>
                </Panel>
                <Panel title="מלכודות נפוצות" icon={<TriangleAlert />}><Bullets items={m.pitfalls} /></Panel>
                <Panel title="הזווית של הדאטה" icon={<Lightbulb />} className="bg-pri-s/40"><p className="m-0 text-md"><IsoNode>{m.data_angle}</IsoNode></p></Panel>
                {(m.documents.length > 0 || m.repo) && (
                  <Panel title="מסמכים וקבצים" icon={<FileText />}>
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
                  </Panel>
                )}
              </FlowGrid>
            </article>
          ),
        };
      }}
    </ShellData>
  );
}
