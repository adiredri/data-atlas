import { ArrowLeft, Clock, ListChecks, Network, Settings2, Users, X } from 'lucide-react';
import { AppLink, Badge, Chip, IconButton, IsoNode, Ltr } from '@/ui';
import { Avatar } from './Avatar';
import { Box, Calm, Lines, divisionUi } from './OrgWindow';
import { divisionDomain } from './lib';
import type { OrgData, Person } from './types';

/**
 * The container that opens beside the org chart when a person is picked (round 8, T5): who they are, then boxes: what they are
 * responsible for, a day in the role, tools, who they work with, and the reporting lines. Scrolls on its own; boxes keep their height.
 */
export function PersonPane({ person, org, onSelect, onClose }: { person: Person; org: OrgData; onSelect: (id: string) => void; onClose: () => void }) {
  const role = org.roles.get(person.role);
  const division = role ? org.divisionById.get(role.division) : undefined;
  const boss = person.reports_to ? org.personById.get(person.reports_to) : undefined;
  const reports = org.people.filter((p) => p.reports_to === person.id);
  const dotted = (person.dotted_to ?? []).map((id) => org.personById.get(id)).filter((p): p is Person => Boolean(p));
  // the colleagues in the roles this role works with: a face is quicker to scan than a role name
  const mates = role ? org.people.filter((p) => p.id !== person.id && role.works_with.includes(p.role)).slice(0, 10) : [];
  const ui = divisionUi(role?.division ?? '');
  return (
    <aside aria-label="פרטי האדם" className="flex min-h-0 w-96 max-w-[40%] shrink-0 flex-col overflow-hidden rounded-lg border border-bd bg-s1 shadow-1 max-xl:w-80">
      <div className="scroll-start min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="grid min-h-full min-w-0 content-start gap-3 p-3">
          <header className="flex items-center gap-3">
            <Avatar person={person} division={role?.division ?? 'exec'} size="md" />
            <div className="grid min-w-0 flex-1 gap-0.5">
              <h2 className="m-0 text-lg leading-snug font-semibold"><IsoNode>{person.name_he}</IsoNode></h2>
              <p className="m-0 text-sm leading-snug text-t2">
                <IsoNode>{role?.he ?? person.role}</IsoNode>
                {role && <> · <Ltr>{role.en}</Ltr></>}
              </p>
              {division && <Chip domain={divisionDomain(division.slug)} className="w-fit">{division.he}</Chip>}
            </div>
            <IconButton label="סגירת הפרטים" size="sm" onClick={onClose}><X /></IconButton>
          </header>
          <Box title="תחומי אחריות" icon={ui.icon} tone={ui.tone}>
            <div className="grid gap-2">
              <Calm>{person.bio_he}</Calm>
              {role && <p className="m-0 text-sm text-t2"><IsoNode>{role.summary}</IsoNode></p>}
              {person.learner && <Badge tone="level" className="w-fit">זה אתה: בקורס אתה המנכ״ל</Badge>}
            </div>
          </Box>
          {role && (
            <Box title="יום בתפקיד" icon={<Clock />} tone="green">
              {role.day_hours && role.day_hours.length === role.day.length ? (
                <ul className="m-0 grid list-none gap-1.5 p-0 text-sm">
                  {role.day.map((d, i) => (
                    <li key={d} className="flex items-baseline gap-3">
                      <b dir="ltr" className="w-12 shrink-0 text-end tabular-nums">{role.day_hours?.[i]}</b>
                      <span><IsoNode>{d}</IsoNode></span>
                    </li>
                  ))}
                </ul>
              ) : (
                <Lines items={role.day} />
              )}
            </Box>
          )}
          {role && (
            <div className="grid grid-cols-2 items-start gap-3">
              <Box title="כלים" icon={<Settings2 />} tone="navy">
                <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                  {role.tools.map((t) => (
                    <li key={t}><Badge><IsoNode>{t}</IsoNode></Badge></li>
                  ))}
                </ul>
              </Box>
              <Box title="עובד/ת עם" icon={<Users />} tone="purple">
                {mates.length > 0 ? (
                  <ul className="m-0 flex list-none flex-wrap gap-1 p-0" aria-label="עובד/ת עם">
                    {mates.map((m) => (
                      <li key={m.id}>
                        <button type="button" title={m.name_he} aria-label={m.name_he} onClick={() => onSelect(m.id)} className="motion-state rounded-full border-0 bg-transparent p-0 transition-transform hover:-translate-y-0.5">
                          <Avatar person={m} division={org.roles.get(m.role)?.division ?? 'exec'} size="sm" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                    {role.works_with.map((w) => (
                      <li key={w}><Badge><IsoNode>{org.roles.get(w)?.he ?? w}</IsoNode></Badge></li>
                    ))}
                  </ul>
                )}
              </Box>
            </div>
          )}
          {(boss || reports.length > 0 || dotted.length > 0) && (
            <Box title="קשרי דיווח" icon={<Network />} tone="teal">
              <div className="grid gap-2 text-sm">
                {boss && (
                  <p className="m-0 flex flex-wrap items-center gap-1.5">מדווח/ת ל: <PersonLink person={boss} org={org} onSelect={onSelect} /></p>
                )}
                {dotted.length > 0 && (
                  <p className="m-0 flex flex-wrap items-center gap-1.5">קו מקווקו אל: {dotted.map((d) => <PersonLink key={d.id} person={d} org={org} onSelect={onSelect} />)}</p>
                )}
                {reports.length > 0 && (
                  <div className="grid gap-1.5">
                    <p className="m-0 flex items-center gap-1.5"><ListChecks aria-hidden="true" className="size-4 text-t2" /> כפיפים ישירים ({reports.length}):</p>
                    <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                      {reports.map((r) => (
                        <li key={r.id}><PersonLink person={r} org={org} onSelect={onSelect} /></li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </Box>
          )}
          {role && (
            <div className="mt-auto pt-1">
              <AppLink to={`/org/role/${role.slug}`} className="inline-flex h-ctl-sm items-center gap-1.5 rounded-full bg-pri px-4 text-sm font-semibold text-on-pri no-underline hover:opacity-90">
                לדף התפקיד המלא <ArrowLeft aria-hidden="true" className="size-4" />
              </AppLink>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}

function PersonLink({ person, org, onSelect }: { person: Person; org: OrgData; onSelect: (id: string) => void }) {
  const role = org.roles.get(person.role);
  return (
    <button type="button" onClick={() => onSelect(person.id)} className="motion-state inline-flex min-h-ctl-sm items-center rounded-sm border border-bd bg-s1 px-2.5 text-sm text-t1 hover:bg-fill-2">
      <IsoNode>{`${person.name_he}${role ? `, ${role.he}` : ''}`}</IsoNode>
    </button>
  );
}
