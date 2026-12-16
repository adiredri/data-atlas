import { CardShell, IsoNode, Ltr, type ToolIcon } from '@/ui';
import { cn } from '@/ui/cn';
import { EntryMark } from './EntryMark';
import { entryDomain, hasLogo, KIND_LABEL, sameName } from './model';
import type { GlossaryDomain, GlossaryTerm } from './types';

export const termHref = (id: string) => `/term/${id}`;

interface Props {
  term: GlossaryTerm;
  domains: GlossaryDomain[];
  icons: Record<string, ToolIcon>;
}

/** The one meta line under a card: kind (bold), domain, and whether the project uses it. Plain text, no badges. */
function MetaLine({ t, domainLabel }: { t: GlossaryTerm; domainLabel?: string }) {
  return (
    <p className="mt-auto flex flex-wrap items-center gap-x-1.5 pt-1 text-xs text-t2">
      <span className="font-semibold text-t1">{KIND_LABEL[t.kind]}</span>
      {domainLabel && (
        <>
          <span aria-hidden="true">·</span>
          <span>{domainLabel}</span>
        </>
      )}
      {t.in_project && (
        <>
          <span aria-hidden="true">·</span>
          <span className="font-semibold text-pri-ink">בפרויקט</span>
        </>
      )}
      {t.used_by_site && (
        <>
          <span aria-hidden="true">·</span>
          <span>באתר</span>
        </>
      )}
    </p>
  );
}

/** Title block: Hebrew name in the display face, English name in mono beneath (tools lead with the English name they are known by). */
function Names({ t, big }: { t: GlossaryTerm; big?: boolean }) {
  const logo = hasLogo(t);
  const size = big ? 'text-xl lg:text-2xl' : 'text-lg';
  return (
    <div className="min-w-0 flex-1">
      <h3 className={cn('font-display font-bold leading-snug text-t1', size)}>{logo ? <Ltr>{t.en}</Ltr> : <IsoNode>{t.he}</IsoNode>}</h3>
      {!sameName(t) && (logo ? <div className="truncate text-sm text-t2"><IsoNode>{t.he}</IsoNode></div> : <Ltr as="div" className="block truncate font-mono text-xs text-t2">{t.en}</Ltr>)}
    </div>
  );
}

/** A card in the grid view. Tools, languages and formats lead with a logo; everything else with its domain symbol. */
export function EntryCard({ term: t, domains, icons }: Props) {
  const dom = entryDomain(t, domains);
  const logo = hasLogo(t);
  return (
    <CardShell to={termHref(t.id)} className={cn('h-full gap-3', t.in_project && 'border-s-2 border-s-pri')}>
      <div className="flex items-start gap-3">
        <EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size={logo ? 'md' : 'sm'} />
        <Names t={t} />
      </div>
      <p className="line-clamp-2 text-sm leading-relaxed text-t2">
        <IsoNode>{t.short}</IsoNode>
      </p>
      <MetaLine t={t} domainLabel={dom.label} />
    </CardShell>
  );
}

/** A row in the compact list view. */
export function EntryRow({ term: t, domains, icons }: Props) {
  const dom = entryDomain(t, domains);
  const logo = hasLogo(t);
  return (
    <CardShell to={termHref(t.id)} className={cn('flex-row items-center gap-3 rounded-md p-2.5 lg:p-3', t.in_project && 'border-s-2 border-s-pri')}>
      <EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          {logo ? <Ltr className="font-display text-md font-bold">{t.en}</Ltr> : <span className="font-display text-md font-bold"><IsoNode>{t.he}</IsoNode></span>}
          {!sameName(t) && (logo ? <span className="text-sm text-t2"><IsoNode>{t.he}</IsoNode></span> : <Ltr className="font-mono text-xs text-t2">{t.en}</Ltr>)}
        </div>
        <p className="line-clamp-1 text-sm text-t2"><IsoNode>{t.short}</IsoNode></p>
      </div>
      <p className="hidden shrink-0 text-xs text-t2 sm:block">
        <span className="font-semibold text-t1">{KIND_LABEL[t.kind]}</span>
        {dom.label && <> · {dom.label}</>}
      </p>
    </CardShell>
  );
}
