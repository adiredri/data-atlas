import { ArrowRight, ExternalLink } from 'lucide-react';
import { AppLink, Callout, CardShell, IsoNode, Ltr } from '@/ui';
import { LINK_PILL_BRAND, NotFound, OrgPage, Section } from './OrgFrame';
import type { Params } from '@/app/router';

export function DocumentsPage() {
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
