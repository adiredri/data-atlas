import { useRef } from 'react';
import { CircleHelp, Footprints, Users } from 'lucide-react';
import { AppLink, Page, PageHeader, PhoneNavBar, useDevice } from '@/ui';
import { InnerSideMenu, type SideItem } from '@/ui/InnerSideMenu';
import { WindowPane } from '@/ui/Panel';
import { SectionTitle, Surface, Tile, type TileTone } from '@/ui/kit';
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
    <div className="grid min-w-0 content-start gap-6">
      <section aria-labelledby="first-steps" data-spy="first-steps" className="grid gap-3">
        <SectionTitle id="first-steps">ארבעה צעדים ראשונים</SectionTitle>
        <div className="cq">
          <ol className="m-0 grid list-none grid-cols-1 items-stretch gap-4 p-0 @q-sm:grid-cols-2 @q-lg:grid-cols-4">
            {FIRST_STEPS.map((id, i) => {
              const g = GUIDE_BY_ID.get(id);
              if (!g) return null;
              const { icon, tone } = look(id);
              return (
                <Surface as="li" key={id} className="flex items-start gap-3">
                  <Tile icon={icon} tone={tone} size="m" />
                  <div className="grid min-w-0 gap-0.5">
                    <AppLink to={g.start.to} className="text-base font-semibold text-t1 no-underline">
                      <span className="text-t2">{i + 1}. </span>
                      {g.title}
                    </AppLink>
                    <p className="m-0 text-sm text-t2">{g.who}</p>
                  </div>
                </Surface>
              );
            })}
          </ol>
        </div>
      </section>

      <div className="cq">
        <div className={split ? 'grid items-start gap-4 @q-md:grid-cols-2' : 'grid-auto items-stretch [--card-min:var(--card-w-l)]'}>
          {GUIDE.map((g) => {
            const { icon, tone } = look(g.id);
            return (
              <Surface as="section" key={g.id} data-spy={`area-${g.id}`} aria-labelledby={`h-${g.id}`} className="flex flex-col gap-4">
                <div className="flex items-start gap-3">
                  <Tile icon={icon} tone={tone} size="l" />
                  <div className="grid min-w-0 gap-1">
                    <h2 id={`h-${g.id}`} className="m-0 text-md font-semibold">
                      {g.title}
                    </h2>
                    <p className="m-0 text-sm">{g.what}</p>
                    <p className="m-0 text-sm text-t2">
                      <strong className="font-semibold text-t1">מתי: </strong>
                      {g.who}
                    </p>
                  </div>
                </div>
                {g.parts.length > 0 && (
                  <ul className="m-0 grid list-none divide-y divide-bd overflow-hidden rounded-md bg-fill p-0">
                    {g.parts.map((p, i) => (
                      <li key={p.label} data-spy={`area-${g.id}-${i}`} className="grid gap-0.5 px-3.5 py-2.5">
                        <AppLink to={p.to} className="text-sm font-semibold no-underline">
                          {p.label}
                        </AppLink>
                        <span className="text-sm text-t2">{p.text}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <AppLink to={g.start.to} className="mt-auto w-fit pt-1 text-sm font-semibold">
                  {g.start.label}
                </AppLink>
              </Surface>
            );
          })}
        </div>
      </div>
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
