import { CircleHelp, Users } from 'lucide-react';
import { AppLink, Display, PhoneNavBar } from '@/ui';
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
  return (
    <div className="grid min-w-0 gap-8 pb-8">
      <PhoneNavBar title="מדריך לאתר" heading to="/" />
      <header className="hidden gap-2 lg:grid">
        <Display>מדריך לאתר</Display>
        <p className="max-w-prose text-md text-t2">מה יש בכל אזור, מתי להיכנס אליו, ואיפה ללחוץ ראשון.</p>
      </header>
      <p className="m-0 text-md text-t2 lg:hidden">מה יש בכל אזור, מתי להיכנס אליו, ואיפה ללחוץ ראשון.</p>

      <section aria-labelledby="first-steps" className="grid gap-3">
        <SectionTitle id="first-steps">ארבעה צעדים ראשונים</SectionTitle>
        <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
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
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        {GUIDE.map((g) => {
          const { icon, tone } = look(g.id);
          return (
            <Surface as="section" key={g.id} aria-labelledby={`h-${g.id}`} className="grid content-start gap-4">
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
                  {g.parts.map((p) => (
                    <li key={p.label} className="grid gap-0.5 px-3.5 py-2.5">
                      <AppLink to={p.to} className="text-sm font-semibold no-underline">
                        {p.label}
                      </AppLink>
                      <span className="text-sm text-t2">{p.text}</span>
                    </li>
                  ))}
                </ul>
              )}
              <AppLink to={g.start.to} className="w-fit text-sm font-semibold">
                {g.start.label}
              </AppLink>
            </Surface>
          );
        })}
      </div>
    </div>
  );
}
