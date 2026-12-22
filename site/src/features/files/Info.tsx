import { useState, type ReactNode } from 'react';
import { BookOpen, Check, Map as MapIcon, Route } from 'lucide-react';
import { AppLink, Button, Ltr, cn, type ButtonSize } from '@/ui';
import { Rich } from './Rich';
import { toggleLearned } from './learned';
import { nameOf, type Entry, type LocalName, type Project, type Station, type Trail } from './model';
import { trailHref } from './href';

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-1.5 border-b border-bd py-3 last:border-b-0">
      <h3 className="m-0 text-sm font-bold text-t2">{title}</h3>
      {children}
    </section>
  );
}

const P = ({ text }: { text: string }) => (
  <p className="m-0 text-base leading-relaxed text-pretty">
    <Rich text={text} />
  </p>
);

/** A line with stations, top to bottom; the filled one is where the reader is. */
function Flow({ stations }: { stations: Station[] }) {
  return (
    <ol className="m-0 grid list-none p-0">
      {stations.map((s, i) => (
        <li key={s.name} aria-current={s.here ? 'step' : undefined} className="relative flex gap-2.5 pb-2 last:pb-0">
          {i < stations.length - 1 && <span aria-hidden="true" className="absolute bottom-0 inset-s-1.25 top-3 w-0.75 bg-pri-m" />}
          <span aria-hidden="true" className={cn('relative mt-1.5 size-3.25 shrink-0 rounded-full border-3 border-pri', s.here ? 'bg-pri ring-3 ring-pri-s' : 'bg-s1')} />
          <span className="grid min-w-0">
            <Ltr mono className={cn('justify-self-start text-sm', s.here && 'font-bold')}>
              {s.name}
            </Ltr>
            {s.text && (
              <span className="text-xs text-t2">
                <Rich text={s.text} />
              </span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Question({ q, a }: { q: string; a: string }) {
  const [shown, setShown] = useState<string | null>(null);
  const open = shown === q;
  return (
    <div className="grid justify-items-start gap-2 rounded-md border border-bd p-3">
      <p className="m-0 text-base font-semibold">
        <Rich text={q} />
      </p>
      {open && <P text={a} />}
      <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setShown(open ? null : q)}>
        {open ? 'להסתיר' : 'להציג תשובה'}
      </Button>
    </div>
  );
}

const CHIP = 'inline-flex min-h-ctl-sm min-w-0 max-w-full items-center gap-1.5 rounded-sm border-0 bg-fill px-2.5 text-sm font-semibold text-t1 no-underline hover:bg-pri-s phone:min-h-touch';

function Chips({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>;
}

/** What is on the learner's computer and not in Git; a press says where each folder comes from. */
function LocalNames({ items }: { items: LocalName[] }) {
  const [open, setOpen] = useState<string>();
  const shown = items.find((i) => i.name === open);
  return (
    <Section title="במחשב שלך ולא ב-Git">
      <Chips>
        {items.map((i) => (
          <button key={i.name} type="button" aria-expanded={open === i.name} onClick={() => setOpen(open === i.name ? undefined : i.name)} className={cn(CHIP, open === i.name && 'sel-mark bg-pri-s text-pri-ink')}>
            <Ltr mono>{i.name}</Ltr>
          </button>
        ))}
      </Chips>
      {shown ? <P text={shown.text} /> : <p className="m-0 text-sm text-t2">לחיצה על שם מסבירה מאיפה התיקייה נוצרה.</p>}
    </Section>
  );
}

export function LearnButton({ path, done, size = 'sm', className }: { path: string; done: boolean; size?: ButtonSize; className?: string }) {
  return (
    <Button variant={done ? 'secondary' : 'primary'} size={size} aria-pressed={done} onClick={() => toggleLearned(path)} icon={<Check className="size-4" aria-hidden="true" />} className={className}>
      {done ? 'נלמד' : 'סימון שלמדתי'}
    </Button>
  );
}

function RootText({ project }: { project: Project }) {
  return (
    <>
      <Section title="מה רואים כאן">
        <P text="כל התיקיות והקבצים של פרויקט הנתונים (`atlas-platform`), כמו ב-`Explorer` של `VS Code`. בוחרים תיקייה או קובץ ורואים את הקוד ואת ההסבר." />
      </Section>
      {project.meta.trails.map((t) => (
        <Section key={t.id} title="מסלול בתוך הקבצים">
          <Chips>
            <AppLink to={trailHref(t.id, 1)} className={CHIP}>
              <Route aria-hidden="true" className="size-4 shrink-0" />
              {t.title}
            </AppLink>
          </Chips>
        </Section>
      ))}
    </>
  );
}

/** The explanation of one file or folder. What is not written yet is simply absent, with one line that says so. */
export function InfoBody({ project, entry }: { project: Project; entry: Entry }) {
  const written = entry.name || entry.what || entry.place || entry.without || entry.question;
  const links = entry.links ?? [];
  const lessons = entry.lessons ?? [];
  return (
    <div className="grid grid-cols-1 content-start">
      {entry.id === '' && <RootText project={project} />}
      {entry.id !== '' && !written && (
        <Section title="ההסבר">
          {entry.summary && <P text={entry.summary} />}
          <p className="m-0 text-sm text-t2">ההסבר המלא ל{entry.dir ? 'תיקייה' : 'קובץ'} הזה עוד לא נכתב.</p>
        </Section>
      )}
      {entry.name && (
        <Section title="השם">
          <P text={entry.name} />
        </Section>
      )}
      {entry.what && (
        <Section title="מה יש בפנים ולמה זה קיים">
          <P text={entry.what} />
        </Section>
      )}
      {entry.place && (
        <Section title="המקום בארכיטקטורה">
          {entry.place.text && <P text={entry.place.text} />}
          {entry.place.stations && <Flow stations={entry.place.stations} />}
        </Section>
      )}
      {entry.without && (
        <Section title="מה היה קורה בלעדיו">
          <P text={entry.without} />
        </Section>
      )}
      {entry.question && (
        <Section title="שאלת ראיון">
          <Question {...entry.question} />
        </Section>
      )}
      {(links.length > 0 || lessons.length > 0) && (
        <Section title="קשרים">
          <Chips>
            {links.map((l) => (
              <AppLink key={l.to} to={l.to} className={CHIP}>
                <BookOpen aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">
                  <Rich text={l.label} />
                </span>
              </AppLink>
            ))}
            {lessons.map((l) => (
              <AppLink key={l.id} to={`/lesson/${l.id}`} className={CHIP}>
                <MapIcon aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate">
                  <Rich text={`שיעור: ${l.title}`} />
                </span>
              </AppLink>
            ))}
          </Chips>
        </Section>
      )}
      {(entry.id === '' || nameOf(entry.id) === '.gitignore') && project.meta.local.length > 0 && <LocalNames items={project.meta.local} />}
    </div>
  );
}

/** The explanation side of a trail station. */
export function TrailBody({ trail, step }: { trail: Trail; step: number }) {
  const s = trail.stations[step - 1]!;
  return (
    <div className="grid grid-cols-1 content-start">
      <Section title={`תחנה ${step} מתוך ${trail.stations.length}: ${s.title}`}>
        <P text={s.text} />
      </Section>
      {s.io && (
        <Section title="מה נכנס ומה יוצא">
          <Flow stations={s.io} />
        </Section>
      )}
      {s.why && (
        <Section title="למה זה חשוב לתחנה הבאה">
          <P text={s.why} />
        </Section>
      )}
      {s.question && (
        <Section title="עצרו וחשבו">
          <Question {...s.question} />
        </Section>
      )}
      <div className="flex items-center justify-between gap-2 pt-3">
        {step > 1 ? (
          <AppLink to={trailHref(trail.id, step - 1)} className={CHIP}>
            תחנה {step - 1}
          </AppLink>
        ) : (
          <span />
        )}
        {step < trail.stations.length && (
          <AppLink to={trailHref(trail.id, step + 1)} className={cn(CHIP, 'bg-pri text-on-pri hover:bg-pri-2')}>
            לתחנה {step + 1}
          </AppLink>
        )}
      </div>
    </div>
  );
}
