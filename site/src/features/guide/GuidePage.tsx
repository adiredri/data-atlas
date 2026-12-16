import { UserRound } from 'lucide-react';
import { AppLink, Display, Eyebrow, Rule } from '@/ui';
import { AREA_BY_ID } from '@/app/areas';
import { GUIDE, GUIDE_BY_ID } from './data';

/** The first steps for someone who has no idea where to begin, in order. */
const FIRST_STEPS = ['home', 'path', 'arena', 'progress'] as const;

export default function GuidePage() {
  return (
    <div className="grid min-w-0 gap-10 pb-8">
      <header className="grid gap-3">
        <Eyebrow>מדריך לאתר</Eyebrow>
        <Display>מאיפה מתחילים</Display>
        <p className="max-w-prose text-md text-t2">
          האתר מחולק לאזורים, וכל אחד עושה דבר אחר. כאן מסבירים מה יש בכל אזור, מתי להיכנס אליו, ואיפה ללחוץ ראשון.
        </p>
      </header>

      <section aria-labelledby="first-steps" className="grid gap-4">
        <h2 id="first-steps" className="font-display text-xl font-bold">
          ארבעה צעדים ראשונים
        </h2>
        <ol className="m-0 grid list-none gap-x-6 gap-y-4 p-0 sm:grid-cols-2 xl:grid-cols-4">
          {FIRST_STEPS.map((id, i) => {
            const g = GUIDE_BY_ID.get(id);
            if (!g) return null;
            return (
              <li key={id} className="grid content-start gap-1.5 border-t-2 border-t1 pt-2">
                <span aria-hidden="true" className="font-display text-lg font-bold text-pri-ink">
                  {i + 1}
                </span>
                <AppLink to={g.start.to} className="text-md font-bold">
                  {g.title}
                </AppLink>
                <p className="m-0 text-sm text-t2">{g.who}</p>
              </li>
            );
          })}
        </ol>
      </section>

      <nav aria-label="אזורים במדריך" className="flex flex-wrap gap-2">
        {GUIDE.map((g) => (
          <a key={g.id} href={`#area-${g.id}`} className="rounded-sm border border-bd px-3 py-1.5 text-sm text-t1 no-underline hover:bg-s2">
            {g.title}
          </a>
        ))}
      </nav>

      <div className="grid gap-10">
        {GUIDE.map((g) => {
          const area = AREA_BY_ID.get(g.id);
          return (
            <section key={g.id} id={`area-${g.id}`} aria-labelledby={`h-${g.id}`} className="grid scroll-mt-20 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:gap-10">
              <div className="grid content-start gap-3">
                <Rule />
                <div className="flex items-center gap-2 text-pri-ink [&_svg]:size-5">
                  {area?.icon ?? <UserRound />}
                  <h2 id={`h-${g.id}`} className="m-0 font-display text-xl font-bold text-t1">
                    {g.title}
                  </h2>
                </div>
                <p className="m-0 text-md">{g.what}</p>
                <p className="m-0 text-sm text-t2">
                  <strong className="text-t1">מתי: </strong>
                  {g.who}
                </p>
                <AppLink to={g.start.to} className="w-fit text-sm font-semibold">
                  {g.start.label}
                </AppLink>
              </div>
              {g.parts.length > 0 && (
                <dl className="m-0 grid content-start gap-x-6 gap-y-3 pt-0 sm:grid-cols-2 lg:pt-4">
                  {g.parts.map((p) => (
                    <div key={p.label} className="grid content-start gap-0.5 border-s-2 border-bd ps-3">
                      <dt className="text-sm font-bold">
                        <AppLink to={p.to}>{p.label}</AppLink>
                      </dt>
                      <dd className="m-0 text-sm text-t2">{p.text}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
