import type { ReactNode } from 'react';
import { ArrowRight, BarChart3, BookOpen, BookOpenCheck, Briefcase, CalendarClock, Clock, ExternalLink, FileText, Flag, FlaskConical, Grid3x3, Layers, LayoutDashboard, Link2, ListChecks, Lock, Package, Scale, ShieldCheck, Target, TriangleAlert } from 'lucide-react';
import { AppLink, Badge, Callout, CardShell, IsoNode, Ltr, useDevice, usePhone, type NavTone } from '@/ui';
import { PhoneRows } from './PhoneRows';
import { ListRail } from '@/ui/ListRail';
import { LINK_PILL_BRAND, NotFound, OrgPage, Section } from './OrgFrame';
import { PaneHeader } from '@/ui/PaneHeader';
import { Box, BoxGrid, Calm, Lines, ShellData, toneAt } from './OrgWindow';
import { useOrg } from './data';
import type { Params } from '@/app/router';

export function DocumentsPage() {
  const device = useDevice();
  const phone = usePhone();
  if (device !== 'phone') return <DocumentsWindow />;
  if (phone)
    return (
      <OrgPage title="סוגי מסמכים" barTitle="מסמכים">
        {(org) => <PhoneRows label="סוגי מסמכים" rows={org.documents.map((d) => ({ key: d.slug, title: d.he, sub: d.what, to: `/org/document/${d.slug}` }))} />}
      </OrgPage>
    );
  return (
    <OrgPage title="סוגי מסמכים" lead="איזה מסמך כותבים בכל שלב, מי כותב אותו, מה בתוכו ובאילו טעויות נופלים. לרבים מהם יש תבנית להורדה.">
      {(org) => (
        <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-3">
          {org.documents.map((d) => (
            <li key={d.slug} className="flex">
              <CardShell to={`/org/document/${d.slug}`} className="w-full">
                <h2 className="text-md font-semibold"><IsoNode>{d.he}</IsoNode></h2>
                <p className="text-sm text-t2"><Ltr>{d.en}</Ltr></p>
                <p className="text-sm"><IsoNode>{d.what}</IsoNode></p>
              </CardShell>
            </li>
          ))}
        </ul>
      )}
    </OrgPage>
  );
}

export function DocumentPage({ params }: { params: Params }) {
  const device = useDevice();
  if (device !== 'phone') return <DocumentsWindow slug={params.id} />;
  return (
    <OrgPage title="מסמך" back="/org/documents">
      {(org) => {
        const d = org.documents.find((x) => x.slug === params.id);
        if (!d) return <NotFound kind="document" />;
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
              <h2 className="text-xl font-semibold"><IsoNode>{d.he}</IsoNode> · <Ltr>{d.en}</Ltr></h2>
              <p className="text-md"><IsoNode>{d.what}</IsoNode></p>
              <p className="text-sm text-t2"><IsoNode>{`כותב: ${d.author}. מתי: ${d.when}.`}</IsoNode></p>
            </div>
            <div className="grid min-w-0 gap-6 lg:grid-cols-2 lg:items-start lg:gap-8">
              <Section id="contents" title="מה בתוכו"><List items={d.contents} /></Section>
              <Callout kind="trap" title="טעויות נפוצות"><List items={d.mistakes} /></Callout>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {d.template && <AppLink to={`/org/templates#${d.template}`} className={LINK_PILL_BRAND}>לתבנית להורדה</AppLink>}
              {d.repo && (
                <a href={d.repo.url} target="_blank" rel="noreferrer" className={LINK_PILL_BRAND}>
                  דוגמה בריפו: <Ltr mono className="text-sm">{d.repo.path}</Ltr> <ExternalLink aria-hidden="true" className="size-3.5" />
                  <span className="sr-only">(נפתח ב־GitHub)</span>
                </a>
              )}
            </div>
            <AppLink to="/org/documents" className="inline-flex items-center gap-1 text-sm text-pri-ink">
              <ArrowRight aria-hidden="true" className="size-4" /> לכל סוגי המסמכים
            </AppLink>
          </article>
        );
      }}
    </OrgPage>
  );
}

/** One icon and colour per kind of document (round 9: a list of different documents is never one repeated icon). */
const DOC_TILE: Record<string, { icon: ReactNode; tone: NavTone }> = {
  adr: { icon: <Scale />, tone: 'red' },
  brd: { icon: <Briefcase />, tone: 'navy' },
  prd: { icon: <Target />, tone: 'blue' },
  runbook: { icon: <BookOpenCheck />, tone: 'orange' },
  postmortem: { icon: <Flag />, tone: 'red' },
  raci: { icon: <Grid3x3 />, tone: 'teal' },
  'data-contract': { icon: <ShieldCheck />, tone: 'purple' },
  'data-dictionary': { icon: <BookOpen />, tone: 'green' },
  'data-product-canvas': { icon: <LayoutDashboard />, tone: 'yellow' },
  'data-product-spec': { icon: <Package />, tone: 'green' },
  'design-doc': { icon: <Layers />, tone: 'indigo' },
  dpia: { icon: <Lock />, tone: 'purple' },
  'functional-spec': { icon: <ListChecks />, tone: 'teal' },
  'sla-doc': { icon: <Clock />, tone: 'orange' },
  'status-report': { icon: <BarChart3 />, tone: 'pink' },
  'test-plan': { icon: <FlaskConical />, tone: 'green' },
};
const docTile = (slug: string, i: number): { icon: ReactNode; tone: NavTone } => DOC_TILE[slug] ?? { icon: <FileText />, tone: toneAt(i) };

/** From 1024px (round 8, T5): the documents are a list in rail 3 and the picked one fills the pane as boxes. */
function DocumentsWindow({ slug }: { slug?: string | undefined }) {
  const state = useOrg();
  return (
    <ShellData state={state} section="documents" title="מסמכים" contentLabel="פרטי המסמך">
      {(org) => {
        // no slug opens the first one; an unknown slug (an old link) says so instead of silently showing another entry
        const idx = slug === undefined ? 0 : org.documents.findIndex((x) => x.slug === slug);
        const d = org.documents[idx];
        return {
          bar: d ? { label: d.he, crumbs: [{ label: 'מסמכים', to: '/org/documents' }] } : undefined,
          rail: (
            <ListRail
              id="org-documents"
              label="סוגי מסמכים"
              searchable
              width="17rem"
              activeId={d?.slug}
              items={org.documents.map((x, i) => ({ id: x.slug, label: x.he, sub: x.en, ...docTile(x.slug, i), to: `/org/document/${x.slug}` }))}
            />
          ),
          content: !d ? (
            <NotFound kind="document" />
          ) : (
            <article key={d.slug} className="grid min-w-0 content-start gap-3">
              <PaneHeader
                as="h2"
                {...docTile(d.slug, idx)}
                title={d.he}
                sub={<IsoNode>{d.what}</IsoNode>}
                meta={
                  <>
                    <Badge><IsoNode>{`כותב: ${d.author}`}</IsoNode></Badge>
                    <Badge><Ltr>{d.en}</Ltr></Badge>
                  </>
                }
              />
              <BoxGrid cols={2} min="17rem">
                <Box title="מתי כותבים" icon={<CalendarClock />}><Calm>{d.when}</Calm></Box>
                <Box title="מה בתוכו" icon={<ListChecks />}><Lines items={d.contents} numbered /></Box>
                <Box title="טעויות נפוצות" icon={<TriangleAlert />}><Lines items={d.mistakes} /></Box>
                {(d.template || d.repo) && (
                  <Box title="תבנית ודוגמה" icon={<Link2 />}>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {d.template && <AppLink to={`/org/templates#${d.template}`} className={LINK_PILL_BRAND}>לתבנית להורדה</AppLink>}
                      {d.repo && (
                        <a href={d.repo.url} target="_blank" rel="noreferrer" className={LINK_PILL_BRAND}>
                          דוגמה בריפו: <Ltr mono className="text-sm">{d.repo.path}</Ltr> <ExternalLink aria-hidden="true" className="size-3.5" />
                          <span className="sr-only">(נפתח ב־GitHub)</span>
                        </a>
                      )}
                    </div>
                  </Box>
                )}
              </BoxGrid>
            </article>
          ),
        };
      }}
    </ShellData>
  );
}
