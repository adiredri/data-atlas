import { useMemo, useState, type ReactNode } from 'react';
import { Network, Search, X } from 'lucide-react';
import { BarButton, IsoNode, SearchField, Sheet, cn } from '@/ui';
import { Avatar } from './Avatar';
import { OrgPage } from './OrgFrame';
import { PhoneRows } from './PhoneRows';
import { PersonDetails } from './RoleCard';
import { chainUp, filterPeople } from './lib';
import type { OrgData, Person } from './types';

/**
 * The org page of a phone (ADR 0038): the head of the company, a tile for each department, and the people of the chosen one as a list.
 * A person opens in a sheet. The whole chart, with its drag and zoom, its list and its table, is one tap away.
 */
export function PhoneOrg({ full }: { full: (org: OrgData) => ReactNode }) {
  const [whole, setWhole] = useState(false);
  const [searching, setSearching] = useState(false);
  return (
    <OrgPage
      wide
      title="תרשים הארגון"
      barTitle="ארגון"
      end={
        <BarButton label={searching ? 'סגירת החיפוש' : 'חיפוש אדם'} onClick={() => (setSearching(!searching), setWhole(false))}>
          {searching ? <X aria-hidden="true" /> : <Search aria-hidden="true" />}
        </BarButton>
      }
    >
      {(org) => (
        <>
          {whole ? full(org) : <Departments org={org} searching={searching} />}
          <button type="button" onClick={() => (setWhole(!whole), setSearching(false))} className="inline-flex h-touch items-center justify-center gap-2 rounded-md border border-bd bg-s1 text-md font-semibold text-pri-ink">
            <Network aria-hidden="true" className="size-4.5" />
            {whole ? 'חזרה למחלקות' : 'התרשים המלא'}
          </button>
        </>
      )}
    </OrgPage>
  );
}

function Departments({ org, searching }: { org: OrgData; searching: boolean }) {
  const [dept, setDept] = useState('data');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const top = org.people.find((p) => !p.reports_to);
  const divisionOf = (p: Person) => org.roles.get(p.role)?.division ?? '';
  const q = searching ? query.trim() : '';
  const found = useMemo(
    () => (q ? filterPeople(org.people, org.personById, (r) => org.roles.get(r)?.division, (r) => `${org.roles.get(r)?.he ?? ''} ${org.roles.get(r)?.en ?? ''}`, new Set(), q) : null),
    [org, q],
  );
  // the head of a department first: the one with the shortest line of managers above
  const people = found
    ? org.people.filter((p) => found.match.has(p.id))
    : org.people.filter((p) => divisionOf(p) === dept).sort((a, b) => chainUp(org.personById, a.id).length - chainUp(org.personById, b.id).length);
  const name = org.divisionById.get(dept)?.he ?? '';
  const person = selected ? org.personById.get(selected) : undefined;
  return (
    <div className="grid min-w-0 gap-3">
      {searching ? (
        <SearchField value={query} onChange={setQuery} placeholder="חיפוש לפי שם או תפקיד" label="חיפוש לפי שם או תפקיד" />
      ) : (
        <div className="grid gap-2 rounded-lg border border-bd bg-s2 p-2.5">
          {top && (
            <button type="button" onClick={() => setSelected(top.id)} className="mx-auto flex min-h-touch items-center gap-2 rounded-md border border-bd bg-s1 px-3 py-1 text-start text-t1">
              <Avatar person={top} division={divisionOf(top) || 'exec'} size="sm" />
              <span className="grid">
                <b className="text-md">{top.name_he}</b>
                <span className="text-xs text-t2">
                  <IsoNode>{`${org.roles.get(top.role)?.he ?? ''} · ${org.people.length} אנשים`}</IsoNode>
                </span>
              </span>
            </button>
          )}
          <div role="group" aria-label="מחלקות" className="grid grid-cols-3 gap-1.5">
            {org.divisions.map((d) => (
              <button
                key={d.slug}
                type="button"
                aria-pressed={dept === d.slug}
                onClick={() => setDept(d.slug)}
                className={cn('grid min-h-16 min-w-0 content-center gap-0.5 rounded-md border bg-s1 px-1 py-1.5 text-center text-t1', dept === d.slug ? 'border-pri ring-2 ring-inset ring-pri' : 'border-bd')}
              >
                <b className="text-sm leading-tight">
                  <IsoNode>{d.he}</IsoNode>
                </b>
                <span className="text-xs text-t2">{org.people.filter((p) => divisionOf(p) === d.slug).length} אנשים</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <h2 className="m-0 text-lg font-semibold" aria-live="polite">
        <IsoNode>{found ? `${people.length} תוצאות` : `${name} · ${people.length} אנשים`}</IsoNode>
      </h2>
      {people.length === 0 ? (
        <p className="m-0 text-sm text-t2">אף אחד לא מתאים לחיפוש.</p>
      ) : (
        <PhoneRows
          label="אנשים"
          rows={people.map((p) => ({
            key: p.id,
            title: p.name_he,
            sub: org.roles.get(p.role)?.he ?? p.role,
            lead: <Avatar person={p} division={divisionOf(p) || 'exec'} size="sm" />,
            onClick: () => setSelected(p.id),
          }))}
        />
      )}
      <Sheet open={Boolean(person)} onOpenChange={(o) => !o && setSelected(null)} title={person?.name_he ?? 'פרטי האדם'} hideTitle detents={['half', 'full']}>
        {person && <PersonDetails person={person} org={org} onSelect={setSelected} />}
      </Sheet>
    </div>
  );
}
