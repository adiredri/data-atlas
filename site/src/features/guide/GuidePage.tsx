import { useRef } from 'react';
import { CircleHelp, Footprints, Users } from 'lucide-react';
import { AppLink, Button, Page, PageHeader, PhoneNavBar, useDevice } from '@/ui';
import { CardRow, IconCard } from '@/ui/IconCard';
import { NavTile, type NavTone } from '@/ui';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { Panel, WindowPane } from '@/ui/Panel';
import type { TileTone } from '@/ui/kit';
import { AREA_BY_ID } from '@/app/areas';
import { GUIDE, GUIDE_BY_ID } from './data';

/** The first steps for someone who has no idea where to begin, in order. */
const FIRST_STEPS = ['home', 'path', 'arena', 'progress'] as const;

/** Areas that are not in the sidebar (the account area) get their own icon and colour. */
function look(id: string): { icon: React.ReactNode; tone: TileTone } {
  const a = AREA_BY_ID.get(id);
  if (a) return { icon: a.icon, tone: a.tone as TileTone };
  return { icon: id === 'me' ? <Users /> : <CircleHelp />, tone: 'gray' };
}

export default function GuidePage() {
  const split = useDevice() !== 'phone';
  const root = useRef<HTMLDivElement>(null);
  const items: SideItem[] = [
    { id: 'first-steps', label: 'ארבעה צעדים ראשונים', icon: <Footprints /> },
    ...GUIDE.map((g) => ({
      id: `area-${g.id}`,
      label: g.title,
      icon: look(g.id).icon,
      ...(g.parts.length > 0 ? { children: g.parts.map((p, i) => ({ id: `area-${g.id}-${i}`, label: p.label })) } : {}),
    })),
  ];
  const body = (
    <div className="grid min-w-0 content-start gap-4">
      <Panel as="section" title="ארבעה צעדים ראשונים" icon={<Footprints />} spy="first-steps" id="first-steps">
        <div className="cq">
          <CardRow label="ארבעה צעדים ראשונים" min="9.5rem" className="@q-lg:grid-cols-4">
            {FIRST_STEPS.map((id, i) => {
              const g = GUIDE_BY_ID.get(id);
              if (!g) return null;
              const { icon, tone } = look(id);
              return (
                <IconCard key={id} to={g.start.to} icon={icon} tone={tone as NavTone} title={`${i + 1}. ${g.title}`}>
                  {g.who}
                </IconCard>
              );
            })}
          </CardRow>
        </div>
      </Panel>

      {GUIDE.map((g) => {
        const { icon, tone } = look(g.id);
        return (
          <Panel as="section" key={g.id} title={g.title} icon={icon} spy={`area-${g.id}`} id={`h-${g.id}`}>
            <div className="cq grid gap-4">
              <div className="grid justify-items-center gap-2 text-center">
                <NavTile tone={tone as NavTone} className="size-14 rounded-lg [&_svg]:size-7">{icon}</NavTile>
                <p className="m-0 text-lg font-semibold text-t1">{g.title}</p>
              </div>
              <div className="grid gap-1 text-start">
                <p className="m-0 text-base">{g.what}</p>
                <p className="m-0 text-sm text-t2">
                  <strong className="font-semibold text-t1">מתי: </strong>
                  {g.who}
                </p>
              </div>
              {g.parts.length > 0 && (
                <CardRow min="15rem">
                  {g.parts.map((p, i) => (
                    <section key={p.label} data-spy={`area-${g.id}-${i}`} className="flex min-w-0 flex-col gap-1.5 rounded-lg border border-bd bg-fill-2 p-3.5">
                      <AppLink to={p.to} className="text-base font-semibold text-t1 no-underline">
                        {p.label}
                      </AppLink>
                      <span className="text-sm text-t2">{p.text}</span>
                    </section>
                  ))}
                </CardRow>
              )}
              <div className="flex justify-center">
                <AppLink to={g.start.to} className="no-underline">
                  <Button size="sm" variant="outline" tabIndex={-1}>
                    {g.start.label}
                  </Button>
                </AppLink>
              </div>
            </div>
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
