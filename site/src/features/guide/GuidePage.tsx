import { useRef } from 'react';
import { CircleHelp, Footprints, Users } from 'lucide-react';
import { AppLink, Page, PageHeader, PhoneNavBar, useDevice, usePhone } from '@/ui';
import { GuidePhone } from './GuidePhone';
import { BoxGrid } from '@/ui/BoxGrid';
import { CardRow, IconCard } from '@/ui/IconCard';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { Panel, WindowPane } from '@/ui/Panel';
import { AREA_BY_ID } from '@/app/areas';
import { GUIDE, GUIDE_BY_ID } from './data';

/** The first steps for someone who has no idea where to begin, in order. */
const FIRST_STEPS = ['home', 'path', 'arena', 'progress'] as const;

/** Areas that are not in the sidebar (the account area) get their own icon and colour. */
function look(id: string): React.ReactNode {
  const a = AREA_BY_ID.get(id);
  if (a) return a.icon;
  return id === 'me' ? <Users /> : <CircleHelp />;
}

/** The areas that sit under another one in the menu (SQL, Python and Git under the path), like in the sidebar. */
const NESTED = new Set(GUIDE.filter((g) => AREA_BY_ID.get(g.id)?.parent).map((g) => g.id));

export default function GuidePage() {
  const split = useDevice() !== 'phone';
  const phone = usePhone();
  const root = useRef<HTMLDivElement>(null);
  const items: SideItem[] = [
    { id: 'first-steps', label: 'ארבעה צעדים ראשונים', icon: <Footprints /> },
    ...GUIDE.filter((g) => !NESTED.has(g.id)).map((g) => {
      const kids = [
        ...g.parts.map((p, i) => ({ id: `area-${g.id}-${i}`, label: p.label })),
        ...GUIDE.filter((n) => AREA_BY_ID.get(n.id)?.parent === g.id).map((n) => ({ id: `area-${n.id}`, label: n.title })),
      ];
      return { id: `area-${g.id}`, label: g.title, icon: look(g.id), ...(kids.length > 0 ? { children: kids } : {}) };
    }),
  ];
  if (phone) return <GuidePhone first={FIRST_STEPS} look={look} />;
  const body = (
    <div className="grid min-w-0 content-start gap-3">
      <Panel as="section" title="ארבעה צעדים ראשונים" icon={<Footprints />} spy="first-steps" id="first-steps">
        <CardRow label="ארבעה צעדים ראשונים" min="9.5rem" cols={4}>
          {FIRST_STEPS.map((id, i) => {
            const g = GUIDE_BY_ID.get(id);
            if (!g) return null;
            const icon = look(id);
            return (
              <IconCard key={id} to={g.start.to} icon={icon} title={`${i + 1}. ${g.title}`}>
                {g.who}
              </IconCard>
            );
          })}
        </CardRow>
      </Panel>

      {GUIDE.map((g) => {
        const icon = look(g.id);
        return (
          <Panel as="section" key={g.id} title={g.title} icon={icon} spy={`area-${g.id}`} id={`h-${g.id}`} bodyClassName="grid gap-3">
            <p className="m-0 text-base text-t1">{g.what}</p>
            <BoxGrid cols={3} min="13rem" equal label={`מה יש ב${g.title}`}>
              {g.parts.map((p, i) => (
                <section key={p.label} data-spy={`area-${g.id}-${i}`} className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-bd bg-fill-2 p-3.5">
                  <AppLink to={p.to} className="text-base font-semibold text-t1 no-underline hover:text-pri-ink">
                    {p.label}
                  </AppLink>
                  <span className="text-sm text-t2">{p.text}</span>
                </section>
              ))}
              <section className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-bd bg-fill-2 p-3.5">
                <b className="text-base font-semibold text-t1">מתי להיכנס</b>
                <span className="text-sm text-t2">{g.who}</span>
                <AppLink to={g.start.to} className="mt-auto pt-1 text-sm font-semibold text-pri-ink no-underline hover:underline">
                  {g.start.label}
                </AppLink>
              </section>
            </BoxGrid>
          </Panel>
        );
      })}
    </div>
  );
  return split ? (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">מדריך לאתר</h1>
      <WindowPane
        contentRef={root}
        contentLabel="תוכן המדריך"
        menu={<InnerSideMenu id="guide" label="אזורי האתר" width="19rem" items={items} scrollRoot={root} />}
      >
        {body}
      </WindowPane>
    </Page>
  ) : (
    <Page kind="list" className="gap-8 pb-8">
      <PhoneNavBar title="מדריך לאתר" to="/" />
      <PageHeader title="מדריך לאתר" hideTitleOnPhone lead="מה יש בכל אזור, מתי להיכנס אליו, ואיפה ללחוץ ראשון." />
      {body}
    </Page>
  );
}
