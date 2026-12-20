import { BookOpen, ListChecks, Mic, Scale, Star } from 'lucide-react';
import { AppLink, EmptyState, IsoNode, Ltr, SkeletonBlock } from '@/ui';
import { BoxGrid } from '@/ui/BoxGrid';
import { Panel as UiPanel } from '@/ui/Panel';
import { InterviewShell } from './InterviewShell';
import { useInterviewMeta } from '@/features/progress/hooks';

const PARTS = [
  ['situation', 'מצב'],
  ['task', 'משימה'],
  ['action', 'פעולה'],
  ['result', 'תוצאה'],
] as const;

/** The project as an interview story: the two-minute pitch, four STAR stories, and the limits worth admitting. */
export default function StoriesPage() {
  const meta = useInterviewMeta();
  let body;
  if (meta.status === 'loading') body = <SkeletonBlock lines={8} />;
  else if (meta.status === 'error' || !meta.data.stories) body = <EmptyState icon={<BookOpen />} title="לא הצלחנו לטעון את הסיפורים" hint="בדקו את החיבור ונסו שוב." />;
  else {
    const s = meta.data.stories;
    const adrs = [...new Set(s.stories.flatMap((st) => st.adr ?? []))];
    body = (
      <div className="grid min-w-0 content-start gap-4">
        <UiPanel title="הפיץ׳ של שתי דקות" icon={<Mic />} tone="pink" info="באנגלית, כי רוב הראיונות לתפקידי דאטה מתנהלים כך. הערות בעברית מתחת." infoLabel="על הפיץ׳">
          <div className="grid gap-2">
            <p dir="ltr" className="m-0 whitespace-pre-line text-start text-base">
              {s.pitch.en}
            </p>
            <p className="m-0 whitespace-pre-line text-sm text-t2">
              <IsoNode>{s.pitch.he_notes}</IsoNode>
            </p>
          </div>
        </UiPanel>
        <BoxGrid cols={3} min="16rem" equal>
          <UiPanel title="מה חשוב שיהיה בפיץ׳" icon={<ListChecks />} tone="orange">
            <ul className="m-0 grid gap-1.5 ps-5 text-sm">
              {s.pitch.rubric.map((r, i) => (
                <li key={i}>
                  <IsoNode>{r}</IsoNode>
                </li>
              ))}
            </ul>
          </UiPanel>
          <UiPanel title="מה אפשר להודות שחסר" icon={<Scale />} tone="blue" info="מראיין בכיר מעריך כנות. אלה המגבלות האמיתיות של הפרויקט, ומה הייתם עושים בהמשך." infoLabel="על המגבלות">
            <ul className="m-0 grid gap-1.5 ps-5 text-sm">
              {s.limits.map((l, i) => (
                <li key={i}>
                  <IsoNode>{l}</IsoNode>
                </li>
              ))}
            </ul>
          </UiPanel>
          {adrs.length > 0 && (
            <UiPanel title="החלטות שכדאי להכיר" icon={<BookOpen />} tone="green">
              <p className="m-0 text-sm text-t2">
                החלטות הארכיטקטורה שמופיעות בסיפורים:{' '}
                <AppLink to="/hub/adrs" className="font-semibold text-pri-ink">
                  ADR <Ltr>{adrs.join(', ')}</Ltr>
                </AppLink>
              </p>
            </UiPanel>
          )}
        </BoxGrid>
        <UiPanel title="ארבעה סיפורי STAR" icon={<Star />} tone="indigo" info="כל סיפור מבוסס על בעיה אמיתית שקרתה בפרויקט.">
          <BoxGrid cols={2} min="20rem" equal className="gap-3">
            {s.stories.map((st) => (
              <article key={st.id} className="grid min-w-0 content-start gap-2 rounded-md border border-bd bg-s1 p-3">
                <h3 className="m-0 text-base font-semibold">
                  <IsoNode>{st.title_he}</IsoNode>
                </h3>
                <dl className="m-0 grid gap-2">
                  {PARTS.map(([k, label]) => (
                    <div key={k} className="grid gap-0.5">
                      <dt className="text-xs font-semibold text-t2">{label}</dt>
                      <dd className="m-0 text-sm">
                        <IsoNode>{st[k]}</IsoNode>
                      </dd>
                    </div>
                  ))}
                </dl>
              </article>
            ))}
          </BoxGrid>
        </UiPanel>
      </div>
    );
  }
  return (
    <InterviewShell title="הפרויקט כסיפור" lead="איך לספר את הפרויקט בראיון: פיץ׳, סיפורי STAR והמגבלות." active="stories">
      {body}
    </InterviewShell>
  );
}
