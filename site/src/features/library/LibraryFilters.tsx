import { Bookmark, Layers } from 'lucide-react';
import { SearchField, SegmentedControl } from '@/ui';
import { FilterField, ToggleChip } from '@/ui/FilterBar';
import { MultiSelect, type MultiOption } from '@/ui/MultiSelect';
import { SwitchRow } from '@/ui/SwitchRow';
import { cn } from '@/ui/cn';
import { FilterSelect } from '@/features/arena/FilterSelect';
import { EN_LETTERS, HE_LETTERS, KINDS, KIND_LABEL, LETTER_RANGES, TIER_LABEL, type Filters, type Script, type SortKey } from './model';

/*
  The controls of the library filters, one control type per filter (content2 UI1):
    text search      a search box
    domain           a multi-select "chosen" box: chips in the box, a search field and a listbox of ~35 domains with counts
    tier             a segmented control (all, core, common, advanced)
    kind             a select (term, tool, language, format, role)
    role             a select
    letter           a segmented control of the ranges
    sort             a select
    status           toggles (saved, in the project, with a logo)
  The desktop bar draws them as stacked fields, centred and spaced; the phone sheet draws the same controls one under the other.
*/

export interface LibraryFilterData {
  filters: Filters;
  set: (patch: Partial<Filters>) => void;
  domainOptions: MultiOption[];
  roles: Array<{ id: string; he: string }>;
}

export const SORT_LABEL: Record<SortKey, string> = { popular: 'פופולריות', he: 'א-ב', en: 'A-Z' };

const tierItems = [{ value: 'all', label: 'הכול' }, ...([1, 2, 3] as const).map((n) => ({ value: String(n), label: TIER_LABEL[n] }))];
const kindOptions = [{ value: 'all', label: 'כל הסוגים' }, ...KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))];
const sortOptions = (Object.keys(SORT_LABEL) as SortKey[]).map((k) => ({ value: k, label: SORT_LABEL[k] }));
const letterItems = [{ value: 'all', label: 'הכול' }, ...LETTER_RANGES.map((r) => ({ value: r.id, label: r.label }))];

const setTier = (v: string): Filters['tier'] => (v === 'all' ? 'all' : (Number(v) as 1 | 2 | 3));

/** The "letter" segmented control: a range sets the alphabet too. */
function LetterControl({ filters, set }: Pick<LibraryFilterData, 'filters' | 'set'>) {
  return (
    <SegmentedControl
      label="אות"
      value={filters.letter || 'all'}
      onValueChange={(v) => {
        const r = LETTER_RANGES.find((x) => x.id === v);
        set(r ? { script: r.script, letter: r.id } : { letter: '' });
      }}
      items={letterItems}
    />
  );
}

/**
 * The filters of the desktop bar: two centred rows of stacked fields (a label above each control). The boxes (search, domain and the
 * three selects) share the first row and shrink together, the button groups share the second, so no field is left alone on a line of
 * its own at a laptop width.
 */
export function LibraryBarFilters({ filters, set, domainOptions, roles }: LibraryFilterData) {
  const row = 'flex items-start justify-center gap-x-3 gap-y-3';
  // the control fills its box: FilterField's inner row and the select's own wrapper both stretch
  const box = 'min-w-0 max-w-52 flex-1 [&>div>*]:flex-1';
  const segments = '[&_[role=radio]]:px-2';
  return (
    <>
      <div className={row}>
        <FilterField stacked label="חיפוש" className={cn(box, 'max-w-64 flex-[1.4]')}>
          <SearchField value={filters.q} onChange={(q) => set({ q })} label="חיפוש במילון" placeholder="מושג או כלי" className="w-full lg:h-8" />
        </FilterField>
        <FilterField stacked label="תחום" className="min-w-0 max-w-72 flex-[1.5]">
          <MultiSelect label="תחום" placeholder="כל התחומים" searchLabel="חיפוש תחום" options={domainOptions} value={filters.domains} onChange={(domains) => set({ domains })} icon={<Layers aria-hidden="true" className="size-4 shrink-0 text-t3" />} className="w-full" />
        </FilterField>
        <FilterField stacked label="סוג" className={box}>
          <FilterSelect label="סוג ערך" value={filters.kind} onChange={(v) => set({ kind: v as Filters['kind'] })} options={kindOptions} active={filters.kind !== 'all'} className="h-8 w-full max-w-none" />
        </FilterField>
        {roles.length > 0 && (
          <FilterField stacked label="תפקיד" className={box}>
            <FilterSelect label="תפקיד" value={filters.role} onChange={(v) => set({ role: v })} options={[{ value: 'all', label: 'כל התפקידים' }, ...roles.map((r) => ({ value: r.id, label: r.he }))]} active={filters.role !== 'all'} className="h-8 w-full max-w-none" />
          </FilterField>
        )}
        <FilterField stacked label="מיון" className={box}>
          <FilterSelect label="מיון" value={filters.sort} onChange={(v) => set({ sort: v as SortKey })} options={sortOptions} className="h-8 w-full max-w-none" />
        </FilterField>
      </div>
      <div className={cn(row, 'flex-wrap')}>
        <FilterField stacked label="רמה" className={segments}>
          <SegmentedControl label="רמה" value={String(filters.tier)} onValueChange={(v) => set({ tier: setTier(v) })} items={tierItems} />
        </FilterField>
        <FilterField stacked label="אות" className={segments}>
          <LetterControl filters={filters} set={set} />
        </FilterField>
        <FilterField stacked label="מצב">
          <ToggleChip className="h-8" pressed={filters.saved} onPressedChange={(v) => set({ saved: v })} icon={<Bookmark />}>
            שמורים
          </ToggleChip>
          <ToggleChip className="h-8" pressed={filters.inProject} onPressedChange={(v) => set({ inProject: v })}>
            בפרויקט
          </ToggleChip>
          <ToggleChip className="h-8" pressed={filters.group === 'tools'} onPressedChange={(v) => set({ group: v ? 'tools' : 'all' })}>
            עם לוגו
          </ToggleChip>
        </FilterField>
      </div>
    </>
  );
}

function Block({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="m-0 px-1 text-sm font-semibold text-t2">{title}</h3>
      {children}
    </section>
  );
}

/** The same filters one under the other, for the phone's filter sheet. The caller adds the reset row and the done button. */
export function LibraryFilterSheet({ filters, set, domainOptions, roles, letters, pills }: LibraryFilterData & { letters: Map<string, number>; pills?: boolean }) {
  const list: string[] = filters.script === 'he' ? HE_LETTERS : EN_LETTERS;
  return (
    <div className="grid gap-5 pb-1">
      <Block title="תחום">
        {pills ? (
          // a phone: every domain as a tag that is pressed or not, all of them on screen and no list to open
          <div className="flex flex-wrap gap-2">
            <ToggleChip pressed={filters.domains.length === 0} onPressedChange={() => set({ domains: [] })}>
              הכול
            </ToggleChip>
            {domainOptions.map((d) => (
              <ToggleChip
                key={d.value}
                pressed={filters.domains.includes(d.value)}
                onPressedChange={(on) => set({ domains: on ? [...filters.domains, d.value] : filters.domains.filter((x) => x !== d.value) })}
                count={d.count}
              >
                {d.label}
              </ToggleChip>
            ))}
          </div>
        ) : (
          <MultiSelect inline label="תחום" placeholder="כל התחומים" searchLabel="חיפוש תחום" options={domainOptions} value={filters.domains} onChange={(domains) => set({ domains })} />
        )}
      </Block>
      <Block title="רמה">
        <SegmentedControl label="רמה" value={String(filters.tier)} onValueChange={(v) => set({ tier: setTier(v) })} items={tierItems} />
      </Block>
      <div className="grid grid-cols-2 gap-3">
        <Block title="סוג">
          <FilterSelect label="סוג ערך" value={filters.kind} onChange={(v) => set({ kind: v as Filters['kind'] })} options={kindOptions} active={filters.kind !== 'all'} className="h-touch w-full max-w-none" />
        </Block>
        <Block title="מיון">
          <FilterSelect label="מיון" value={filters.sort} onChange={(v) => set({ sort: v as SortKey })} options={sortOptions} className="h-touch w-full max-w-none" />
        </Block>
      </div>
      {roles.length > 0 && (
        <Block title="תפקיד">
          <FilterSelect label="תפקיד" value={filters.role} onChange={(v) => set({ role: v })} options={[{ value: 'all', label: 'כל התפקידים' }, ...roles.map((r) => ({ value: r.id, label: r.he }))]} active={filters.role !== 'all'} className="h-touch w-full max-w-none" />
        </Block>
      )}
      <div className="rounded-lg bg-fill-2 px-3 font-semibold">
        <SwitchRow id="lib-saved" label="רק מה ששמרתי" checked={filters.saved} onCheckedChange={(v) => set({ saved: v })} />
        <SwitchRow id="lib-in-project" label="רק מה שהפרויקט שלנו משתמש בו" checked={filters.inProject} onCheckedChange={(v) => set({ inProject: v })} />
        <SwitchRow id="lib-logo" label="רק ערכים עם לוגו (כלים, שפות, פורמטים)" checked={filters.group === 'tools'} onCheckedChange={(v) => set({ group: v ? 'tools' : 'all' })} />
      </div>
      <Block title="אות">
        <SegmentedControl
          label="אלפבית"
          value={filters.script}
          onValueChange={(v) => set({ script: v as Script, letter: '' })}
          items={[
            { value: 'he', label: 'עברית' },
            { value: 'en', label: 'English' },
          ]}
        />
        <div role="group" aria-label={filters.script === 'he' ? 'אותיות בעברית' : 'אותיות באנגלית'} className="flex flex-wrap gap-1.5">
          {list.map((l) => {
            const n = letters.get(l) ?? 0;
            const on = filters.letter === l;
            return (
              <button
                key={l}
                type="button"
                aria-pressed={on}
                aria-label={`${l}, ${n} ערכים`}
                disabled={n === 0 && !on}
                onClick={() => set({ letter: on ? '' : l })}
                className={cn(
                  'grid min-h-touch min-w-touch place-items-center rounded-md border text-sm font-semibold',
                  'motion-state transition-colors disabled:opacity-35',
                  filters.script === 'en' && 'font-latin',
                  on ? 'border-transparent bg-pri-s text-pri-ink ring-2 ring-inset ring-pri' : 'border-bd bg-s1 text-t2 hover:text-t1',
                )}
              >
                {l}
              </button>
            );
          })}
        </div>
      </Block>
    </div>
  );
}
