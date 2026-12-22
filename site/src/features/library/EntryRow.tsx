import type { ReactNode } from 'react';
import { AppLink, IconEnter, IsoNode, Ltr } from '@/ui';
import { cn } from '@/ui/cn';
import { EntryMark } from './EntryMark';
import type { IconMap } from './icons';
import { hasLogo, KIND_LABEL, sameName } from './model';
import type { GlossaryTerm } from './types';

export const termHref = (id: string) => `/term/${id}`;

interface Props {
  term: GlossaryTerm;
  icons: IconMap;
  /** split view: the row selects the entry instead of opening its page */
  onSelect?: (id: string) => void;
  selected?: boolean;
}

/**
 * A glossary row (board P-17, K-16 option A). The tile sits on the right: a brand logo on a paper tile for tools, languages
 * and formats, a system-colour tile with the domain symbol for concepts. Then the name and one line, then a kind chip on
 * wide screens and a chevron on the phone.
 */
export function EntryRow({ term: t, icons, onSelect, selected }: Props) {
  const logo = hasLogo(t);
  const body: ReactNode = (
    <>
      <EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size={logo ? 'md' : 'sm'} solid />
      <span className="grid min-w-0 flex-1">
        {/* a Latin name is its own LTR line, so a long one is cut at its end ("Azure Data Lake…"), not at its start; text-end keeps it on the right like the Hebrew rows */}
        <span dir={logo ? 'ltr' : undefined} className={cn('truncate font-display text-md font-bold leading-snug', logo && 'text-end')}>
          {logo ? t.en : <IsoNode>{t.he}</IsoNode>}
        </span>
        <span className="truncate text-sm text-t2">
          {sameName(t) ? <IsoNode>{t.short}</IsoNode> : logo ? <IsoNode>{t.he}</IsoNode> : <Ltr>{t.en}</Ltr>}
          {!logo && !sameName(t) && <> · <IsoNode>{t.short}</IsoNode></>}
        </span>
      </span>
      <span className="hidden shrink-0 rounded-sm bg-fill px-2.5 py-0.5 text-xs font-semibold text-t2 sm:inline">{KIND_LABEL[t.kind]}</span>
      {t.in_project && <span className="sr-only">בפרויקט</span>}
      <IconEnter className="size-5 shrink-0 text-t3 sm:hidden" />
    </>
  );
  const cls = cn(
    'piano-row flex min-h-touch w-full items-center gap-3 border-0 bg-transparent px-3 py-2 text-start text-t1 no-underline lg:min-h-ctl phone:min-h-13 phone:gap-2.5 phone:py-1.5',
    selected && 'bg-pri-s',
  );
  return onSelect ? (
    <button type="button" aria-pressed={selected} onClick={() => onSelect(t.id)} className={cls}>
      {body}
    </button>
  ) : (
    <AppLink to={termHref(t.id)} className={cls}>
      {body}
    </AppLink>
  );
}
