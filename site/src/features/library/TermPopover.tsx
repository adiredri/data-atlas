import { BookOpen, ArrowLeft, X } from 'lucide-react';
import { AppLink, Button, Chip, IsoNode, Ltr, IconEnter } from '@/ui';
import { loadDomains, loadLessonTitles, loadTerm } from './data';
import { EntryMark } from './EntryMark';
import { PronounceButtons } from './PronounceButtons';
import { useIcons } from './icons';
import { Box } from './LibraryParts';
import { hasLogo, sameName, TIER_LABEL } from './model';
import { SaveButton } from './TermPage';
import { useAsync } from './useAsync';

/**
 * The body of the small card that opens when a term link in a lesson is clicked (round 8, "termpop"): the mark and names, two tags,
 * the one-line definition, the lessons that teach the entry, and two actions: to the full entry, and the bookmark. The caller
 * positions it and closes it on outside clicks; `onClose` is for the X button.
 */
export function TermPopoverBody({ id, onClose }: { id: string; onClose: () => void }) {
  const load = useAsync(`termpop:${id}`, async () => ({ term: (await loadTerm(id)) ?? null, domains: await loadDomains() }));
  const titles = useAsync('lesson-titles', loadLessonTitles);
  const icons = useIcons();
  const close = (
    <button type="button" onClick={onClose} aria-label="סגור" className="motion-state grid size-7 shrink-0 place-items-center rounded-sm border-0 bg-transparent text-t2 transition-colors hover:bg-fill-2 hover:text-t1">
      <X className="size-4" aria-hidden="true" />
    </button>
  );
  if (load.status === 'loading') return <div className="flex items-start justify-between gap-2 p-4 text-sm text-t2">טוען הגדרה…{close}</div>;
  const t = load.status === 'ready' ? load.value.term : null;
  if (!t)
    return (
      <div className="flex items-start justify-between gap-2 p-4 text-sm text-t2">
        ההגדרה עדיין לא נכתבה.
        {close}
      </div>
    );
  const domains = load.status === 'ready' ? load.value.domains : [];
  const dom = domains.find((d) => d.id === t.domains[0]);
  const logo = hasLogo(t);
  const lessons = (t.lessons ?? []).slice(0, 3);
  return (
    <div className="grid min-w-0" data-term-self={t.id}>
      <header className="flex items-start gap-3 border-b border-bd p-4">
        <EntryMark term={t} icon={t.icon ? icons[t.icon] : undefined} size="md" solid />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <b className="font-display text-lg leading-tight">{logo ? <Ltr>{t.en}</Ltr> : <IsoNode>{t.he}</IsoNode>}</b>
          {!sameName(t) && <span className="text-sm text-t2">{logo ? <IsoNode>{t.he}</IsoNode> : <Ltr>{t.en}</Ltr>}</span>}
        </div>
        <div className="flex max-w-32 flex-wrap justify-end gap-1">
          {dom && <Chip tone="level">{dom.he}</Chip>}
          <Chip>{TIER_LABEL[t.tier]}</Chip>
        </div>
        {close}
      </header>
      <div className="grid gap-3 p-4">
        <PronounceButtons term={t} className="-ms-2" />
        <p className="m-0 text-base leading-relaxed">
          <IsoNode>{t.short}</IsoNode>
        </p>
        {lessons.length > 0 && (
          <Box title="מופיע בשיעורים" icon={<BookOpen />} bodyClassName="grid gap-1.5 p-2.5 phone:grid-cols-[minmax(0,1fr)]">
            {lessons.map((l) => (
              <AppLink key={l} to={`/lesson/${l}`} className="flex min-h-ctl items-center gap-2 rounded-md border border-bd px-2.5 py-1 text-sm font-semibold text-t1 no-underline transition-colors hover:bg-fill-2">
                <span className="min-w-0 flex-1 truncate">
                  <IsoNode>{(titles.status === 'ready' && titles.value.get(l)) || l}</IsoNode>
                </span>
                <IconEnter className="size-4 shrink-0 text-t3" />
              </AppLink>
            ))}
          </Box>
        )}
        <div className="flex items-center justify-between gap-2">
          <AppLink to={`/term/${t.id}`} className="no-underline">
            <Button size="sm" tabIndex={-1} icon={<ArrowLeft className="size-4" aria-hidden="true" />}>
              לדף המלא
            </Button>
          </AppLink>
          <span className="flex items-center gap-1 text-sm font-semibold text-t2">
            שמירה
            <SaveButton id={t.id} />
          </span>
        </div>
      </div>
    </div>
  );
}
