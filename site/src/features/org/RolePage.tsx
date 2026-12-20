import { ArrowRight, BookOpen, Briefcase, Clock, Handshake, Lightbulb, MessageSquareQuote, Settings2, ShieldAlert, TriangleAlert, Users } from 'lucide-react';
import { AppLink, Badge, Chip, IsoNode, Ltr, NavTile, useDevice } from '@/ui';
import { ListRail } from '@/ui/ListRail';
import { NotFound, OrgPage } from './OrgFrame';
import { RoleBody } from './RoleCard';
import { Avatar } from './Avatar';
import { Box, BoxGrid, Calm, Lines, ShellData, divisionUi } from './OrgWindow';
import { PaneHeader } from '@/ui/PaneHeader';
import { kindItem } from '@/ui/kindTile';
import { useOrg } from './data';
import { divisionDomain, rolesByDivision } from './lib';
import type { Params } from '@/app/router';

const DEFAULT_ROLE = 'data-engineer';

export default function RolePage({ params }: { params: Params }) {
  const device = useDevice();
  if (device !== 'phone') return <RolesWindow id={params.id} />;
  // the side-by-side card is for a wide screen only; on a phone or tablet the sections keep their order
  return (
    <OrgPage title="כרטיס תפקיד" back="/org">
      {(org) => {
        if (!params.id) {
          return (
            <ul className="m-0 grid list-none gap-2 p-0" aria-label="תפקידים">
              {rolesByDivision(org).map((r) => (
                <li key={r.slug}>
                  <AppLink to={`/org/role/${r.slug}`} className="flex min-h-touch items-center gap-3 rounded-lg border border-bd bg-s1 px-3 text-t1 no-underline">
                    <NavTile tone={divisionUi(r.division).tone} className="size-9 rounded-md [&_svg]:size-4.5">{divisionUi(r.division).icon}</NavTile>
                    <span className="grid min-w-0">
                      <b className="truncate text-sm"><Ltr>{r.en}</Ltr></b>
                      <span className="truncate text-xs text-t2"><IsoNode>{r.he}</IsoNode></span>
                    </span>
                  </AppLink>
                </li>
              ))}
            </ul>
          );
        }
        const role = org.roles.get(params.id);
        if (!role) return <NotFound what="את התפקיד" />;
        const division = org.divisionById.get(role.division);
        const holders = org.people.filter((p) => p.role === role.slug);
        return (
          <article className="grid min-w-0 gap-4">
            <div className="grid gap-1.5">
              <h2 className="text-xl font-semibold">
                <IsoNode>{role.he}</IsoNode> · <Ltr>{role.en}</Ltr>
              </h2>
              {division && <Chip domain={divisionDomain(division.slug)} className="w-fit">{division.he}</Chip>}
            </div>
            {holders.length > 0 && (
              <ul className="m-0 flex list-none flex-wrap gap-3 p-0" aria-label="מי בתפקיד הזה">
                {holders.map((p) => (
                  <li key={p.id} className="flex items-center gap-2 text-sm">
                    <Avatar person={p} division={role.division} size="sm" />
                    <IsoNode>{p.name_he}</IsoNode>
                  </li>
                ))}
              </ul>
            )}
            <RoleBody role={role} org={org} />
            <AppLink to="/org" className="inline-flex items-center gap-1 text-sm text-pri-ink">
              <ArrowRight aria-hidden="true" className="size-4" /> חזרה לתרשים הארגון
            </AppLink>
          </article>
        );
      }}
    </OrgPage>
  );
}

/** The order of the roles in the list: the data team first (this is a data course), the executives last. */
const RAIL_ORDER = ['data', 'product', 'rnd', 'delivery', 'business', 'finance', 'legal', 'it', 'exec'];
/** The role family (colour tile) of a division, for the rows of the list. */
const FAMILY: Record<string, string> = { exec: 'management', product: 'product', rnd: 'engineering', data: 'data', delivery: 'management', business: 'business', finance: 'business', legal: 'management', it: 'engineering' };

/** From 1024px (round 8, T5; round 9, F6): the roles are rail 3 (data first, with search) and the picked role fills the pane: a header, then a 3x2 grid of boxes. */
function RolesWindow({ id }: { id?: string | undefined }) {
  const state = useOrg();
  return (
    <ShellData state={state} section="roles" title="תפקידים" contentLabel="כרטיס תפקיד">
      {(org) => {
        const roles = [...rolesByDivision(org)].sort((a, b) => RAIL_ORDER.indexOf(a.division) - RAIL_ORDER.indexOf(b.division));
        const slug = id ?? (org.roles.has(DEFAULT_ROLE) ? DEFAULT_ROLE : roles[0]?.slug);
        const role = slug ? org.roles.get(slug) : undefined;
        const division = role ? org.divisionById.get(role.division) : undefined;
        const ui = divisionUi(role?.division ?? '');
        const holders = role ? org.people.filter((p) => p.role === role.slug) : [];
        return {
          bar: role ? { label: role.en, crumbs: [{ label: 'תפקידים', to: '/org/roles' }] } : undefined,
          rail: (
            <ListRail
              id="org-roles"
              label="תפקידים"
              searchable
              wrapLabels
              width="17rem"
              activeId={role?.slug}
              items={roles.map((r) => ({ id: r.slug, label: r.en, sub: r.he, ...kindItem('role', FAMILY[r.division]), to: `/org/role/${r.slug}` }))}
            />
          ),
          content: !role ? (
            <NotFound what="את התפקיד" />
          ) : (
            <article key={role.slug} className="grid min-w-0 content-start gap-3">
              <PaneHeader
                as="h2"
                icon={ui.icon}
                tone={ui.tone}
                title={<Ltr>{role.en}</Ltr>}
                sub={<><IsoNode>{role.he}</IsoNode>. <IsoNode>{role.summary}</IsoNode></>}
                meta={
                  <>
                    {division && <Chip domain={divisionDomain(division.slug)}>{division.he}</Chip>}
                    {role.term && (
                      <AppLink to={`/term/${role.term}`} className="inline-flex min-h-ctl-sm items-center gap-1 rounded-sm border border-bd bg-s1 px-2 text-sm text-pri-ink no-underline hover:bg-fill-2">
                        <BookOpen aria-hidden="true" className="size-3.5" /> במילון
                      </AppLink>
                    )}
                  </>
                }
              />
              <BoxGrid cols={3} min="14rem">
                <Box title="מה עושים" icon={<Clock />} tone="blue">
                  {role.day_hours && role.day_hours.length === role.day.length ? (
                    <ul className="m-0 grid list-none gap-1.5 p-0 text-sm">
                      {role.day.map((d, i) => (
                        <li key={d} className="flex items-baseline gap-2 rounded-md border border-bd bg-s1 px-2.5 py-1.5 leading-snug">
                          <b dir="ltr" className="shrink-0 text-t2 tabular-nums">{role.day_hours?.[i]}</b>
                          <span><IsoNode>{d}</IsoNode></span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <Lines items={role.day} />
                  )}
                </Box>
                <Box title="כלים" icon={<Settings2 />} tone="navy">
                  <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                    {role.tools.map((t) => (
                      <li key={t}><Badge><IsoNode>{t}</IsoNode></Badge></li>
                    ))}
                  </ul>
                </Box>
                <Box title="עובד/ת עם" icon={<Handshake />} tone="purple">
                  <ul className="m-0 grid list-none gap-1.5 p-0">
                    {role.works_with.map((w) => (
                      <li key={w}>
                        <AppLink to={`/org/role/${w}`} className="flex min-h-ctl-sm items-center rounded-md border border-bd bg-s1 px-2.5 text-sm text-t1 no-underline hover:bg-fill-2">
                          <IsoNode>{org.roles.get(w)?.he ?? w}</IsoNode>
                        </AppLink>
                      </li>
                    ))}
                  </ul>
                </Box>
                <Box title="איפה הדאטה פוגש אותם" icon={<Lightbulb />} tone="yellow"><Calm>{role.data_meets}</Calm></Box>
                <Box title="נקודות חיכוך נפוצות" icon={<TriangleAlert />} tone="red"><Lines items={role.conflicts} /></Box>
                <Box title="שאלות ראיון" icon={<MessageSquareQuote />} tone="pink" className="min-w-0">
                  <ul className="m-0 grid list-none gap-1.5 p-0">
                    {role.questions.map((q) => (
                      <li key={q.q}>
                        <details className="rounded-md border border-bd bg-s1 px-3 py-1.5">
                          <summary className="cursor-pointer text-sm font-semibold"><IsoNode>{q.q}</IsoNode></summary>
                          <p className="mt-1.5 mb-0 text-sm text-t2"><IsoNode>{q.hint}</IsoNode></p>
                        </details>
                      </li>
                    ))}
                  </ul>
                </Box>
                {holders.length > 0 && (
                  <Box title="מי בתפקיד הזה" icon={<Users />} tone="green">
                    <ul className="m-0 grid list-none gap-2 p-0" aria-label="מי בתפקיד הזה">
                      {holders.map((p) => (
                        <li key={p.id} className="flex items-center gap-2 text-sm">
                          <Avatar person={p} division={role.division} size="sm" />
                          <span className="grid min-w-0"><b className="truncate"><IsoNode>{p.name_he}</IsoNode></b><span className="truncate text-xs text-t2"><IsoNode>{p.bio_he}</IsoNode></span></span>
                        </li>
                      ))}
                    </ul>
                  </Box>
                )}
                {role.insurance && <Box title="בחברת ביטוח" icon={<ShieldAlert />} tone="teal"><Calm>{role.insurance}</Calm></Box>}
                {role.repo_hint && (
                  <Box title="בריפו" icon={<Briefcase />} tone="indigo"><Ltr mono className="text-sm">{role.repo_hint}</Ltr></Box>
                )}
              </BoxGrid>
            </article>
          ),
        };
      }}
    </ShellData>
  );
}
