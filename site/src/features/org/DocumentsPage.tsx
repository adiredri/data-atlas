import { ArrowRight, ExternalLink, FileText, Link2, ListChecks, TriangleAlert } from 'lucide-react';
import { AppLink, Badge, Callout, CardShell, IsoNode, Ltr, useDevice } from '@/ui';
import { FlowGrid, Panel } from '@/ui/Panel';
import { LINK_PILL_BRAND, NotFound, OrgPage, Section } from './OrgFrame';
import { DetailHead, ShellData, SideList, SideRow } from './OrgWindow';
import { useOrg } from './data';
import type { Params } from '@/app/router';

export function DocumentsPage() {
  const device = useDevice();
  if (device !== 'phone') return <DocumentsWindow />;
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
        if (!d) return <NotFound what="את המסמך" />;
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

const Bullets = ({ items }: { items: string[] }) => (
  <ul className="m-0 grid list-disc gap-2 ps-5 text-md">
    {items.map((i) => (
      <li key={i}><IsoNode>{i}</IsoNode></li>
    ))}
  </ul>
);

/** From 1024px (round 4, W5): the documents are a list in the side menu and the picked one fills the content container. */
function DocumentsWindow({ slug }: { slug?: string | undefined }) {
  const state = useOrg();
  return (
    <ShellData
      state={state}
      section="documents"
      title="סוגי מסמכים"
      lead="איזה מסמך כותבים בכל שלב, מי כותב אותו, מה בתוכו ובאילו טעויות נופלים. לרבים מהם יש תבנית להורדה."
      contentLabel="פרטי המסמך"
    >
      {(org) => {
        // no slug opens the first one; an unknown slug (an old link) says so instead of silently showing another entry
        const idx = slug === undefined ? 0 : org.documents.findIndex((x) => x.slug === slug);
        const d = org.documents[idx];
        return {
          list: (
            <SideList label="סוגי מסמכים" count={`${org.documents.length} סוגי מסמכים`}>
              {org.documents.map((x, i) => (
                <li key={x.slug}>
                  <SideRow to={`/org/document/${x.slug}`} on={i === idx} icon={<FileText />} tone={i} title={x.he} sub={<Ltr>{x.en}</Ltr>} />
                </li>
              ))}
            </SideList>
          ),
          content: !d ? (
            <NotFound what="את המסמך" />
          ) : (
            <article key={d.slug} className="grid min-w-0 gap-4 pe-1">
              <DetailHead icon={<FileText />} tone={idx} title={d.he} en={d.en}>
                <p className="m-0 max-w-prose text-md"><IsoNode>{d.what}</IsoNode></p>
                <p className="m-0 flex flex-wrap items-center gap-2 text-sm text-t2">
                  <Badge><IsoNode>{`כותב: ${d.author}`}</IsoNode></Badge>
                  <Badge><IsoNode>{`מתי: ${d.when}`}</IsoNode></Badge>
                </p>
              </DetailHead>
              <FlowGrid min="22rem">
                <Panel title="מה בתוכו" icon={<ListChecks />}><Bullets items={d.contents} /></Panel>
                <Panel title="טעויות נפוצות" icon={<TriangleAlert />}><Bullets items={d.mistakes} /></Panel>
                {(d.template || d.repo) && (
                  <Panel title="תבנית ודוגמה" icon={<Link2 />}>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      {d.template && <AppLink to={`/org/templates#${d.template}`} className={LINK_PILL_BRAND}>לתבנית להורדה</AppLink>}
                      {d.repo && (
                        <a href={d.repo.url} target="_blank" rel="noreferrer" className={LINK_PILL_BRAND}>
                          דוגמה בריפו: <Ltr mono className="text-sm">{d.repo.path}</Ltr> <ExternalLink aria-hidden="true" className="size-3.5" />
                          <span className="sr-only">(נפתח ב־GitHub)</span>
                        </a>
                      )}
                    </div>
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
