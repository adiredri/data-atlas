import type { ReactNode } from 'react';
import { Briefcase, Check, ChevronDown, Flame, Lock, Target, Trophy } from 'lucide-react';
import { AppLink, Badge, Button, Chip, IsoNode, Ltr, NavTile, ProgressBar, cn, Menu, type MenuEntry, type NavTone } from '@/ui';
import { flowColumns } from '@/ui/BoxGrid';
import type { RoleDef, SkillDef, WeakRow, WeeklyRow } from './lib/types';
import { LEVEL_HE, levelProgress, missingToTarget, type Readiness } from './lib/readiness';
import { weakReasonHe } from './lib/weak';
import type { AchievementState } from './lib/achievements';

export const WEEK_GOAL_MINUTES = 90;

/** Which role the learner is aiming at: one radio group, the same on the path page, the progress page and the interview room. */
export function RolePicker({
  roles,
  value,
  onChange,
  label = 'התפקיד שאני מכוון אליו',
  variant = 'radios',
}: {
  roles: RoleDef[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
  /** `menu`: one pill button with a menu (the same as the path page), for pages with many roles */
  variant?: 'radios' | 'menu';
}) {
  if (variant === 'menu') {
    const current = roles.find((r) => r.id === value) ?? roles[0];
    const entries: MenuEntry[] = roles.map((r) => ({
      type: 'item',
      label: r.he,
      icon: r.id === value ? <Check className="size-4" aria-hidden="true" /> : <span className="size-4" aria-hidden="true" />,
      onSelect: () => onChange(r.id),
    }));
    return (
      <Menu
        label={label}
        entries={entries}
        trigger={
          <button
            type="button"
            aria-label={`${label}: ${current?.he ?? ''}`}
            className="motion-spring inline-flex h-ctl items-center gap-2 justify-self-start rounded-full border-0 bg-fill px-4 text-base font-semibold text-t1"
          >
            <Briefcase className="size-4 text-t2" aria-hidden="true" />
            <span>
              <IsoNode>{current?.he ?? ''}</IsoNode>
            </span>
            <ChevronDown className="size-4 text-t2" aria-hidden="true" />
          </button>
        }
      />
    );
  }
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {roles.map((r) => (
        <button
          key={r.id}
          type="button"
          role="radio"
          aria-checked={r.id === value}
          onClick={() => onChange(r.id)}
          className={cn(
            'min-h-touch rounded-full border px-3.5 text-sm font-semibold lg:min-h-ctl-sm',
            r.id === value ? 'border-pri bg-pri-s text-pri-ink' : 'border-bd bg-s1 text-t2',
          )}
        >
          <IsoNode>{r.he}</IsoNode>
        </button>
      ))}
    </div>
  );
}

export function SkillBars({ readiness, limit }: { readiness: Readiness; limit?: number }) {
  const items = [...readiness.items].sort((a, b) => b.loss - a.loss || a.skill.he.localeCompare(b.skill.he)).slice(0, limit ?? readiness.items.length);
  return (
    <ul className="m-0 grid list-none gap-2.5 p-0">
      {items.map((i) => (
        <li key={i.skill.id} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-2 text-sm">
            <span className="min-w-0 font-semibold">
              <IsoNode>{i.skill.he}</IsoNode>
            </span>
            <span className="shrink-0 text-t2">
              {LEVEL_HE[i.level]} · נדרש {LEVEL_HE[i.required]}
            </span>
          </div>
          <ProgressBar value={i.met * 100} label={`${i.skill.he}: ${LEVEL_HE[i.level]}, נדרש ${LEVEL_HE[i.required]}`} />
        </li>
      ))}
    </ul>
  );
}

/** Skills at any level, with a thin bar for the way to the next level: the mastery meter's body. */
export function MasteryList({ skills, xp, levels }: { skills: SkillDef[]; xp: Record<string, number>; levels: Record<string, number> }) {
  const shown = skills.filter((s) => (xp[s.id] ?? 0) > 0);
  if (shown.length === 0) return <p className="text-sm text-t2">עוד אין מיומנויות. כל שיעור שתשלימו ותשובה נכונה בחידון מוסיפים נקודות.</p>;
  return (
    <ul className="m-0 grid list-none gap-2 p-0">
      {shown
        .sort((a, b) => (xp[b.id] ?? 0) - (xp[a.id] ?? 0))
        .map((s) => (
          <li key={s.id} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 font-semibold">
                <IsoNode>{s.he}</IsoNode>
              </span>
              <span className="shrink-0 text-t2">{LEVEL_HE[levels[s.id] ?? 0]}</span>
            </div>
            <ProgressBar value={levelProgress(xp[s.id] ?? 0) * 100} label={`${s.he}: ${LEVEL_HE[levels[s.id] ?? 0]}`} />
          </li>
        ))}
    </ul>
  );
}

export function MissingList({ role, readiness }: { role: RoleDef; readiness: Readiness }) {
  const target = role.target ?? 80;
  if (readiness.percent >= target) {
    return (
      <p className="flex items-center gap-2 text-sm font-semibold text-ok-ink">
        <Trophy className="size-4" aria-hidden="true" />
        עברתם את יעד המוכנות ({target}%) לתפקיד הזה.
      </p>
    );
  }
  const { steps, reachable, percentAfter } = missingToTarget(role, readiness, target);
  return (
    <div className="grid gap-2">
      <h4 className="text-sm font-semibold">מה חסר כדי להגיע ל-{target}%</h4>
      <ol className="m-0 grid list-none gap-1.5 p-0">
        {steps.slice(0, 6).map((s) => (
          <li key={s.skill.id} className="flex items-center justify-between gap-2 rounded-md bg-s2 px-3 py-2 text-sm">
            <span className="min-w-0">
              <IsoNode>{s.skill.he}</IsoNode>: מ{LEVEL_HE[s.from]} ל{LEVEL_HE[s.to]}
            </span>
            <Badge tone="brand" className="shrink-0 whitespace-nowrap">
              <Ltr>+{s.gain}%</Ltr>
            </Badge>
          </li>
        ))}
      </ol>
      {!reachable && <p className="text-sm text-t2">גם אחרי כל הצעדים האלה תישארו מתחת ליעד: חלק מהמודולים של התפקיד עוד לא נבנו.</p>}
      {reachable && steps.length > 6 && (
        <p className="text-sm text-t2">
          ועוד {steps.length - 6} צעדים. אחרי כולם: {percentAfter}%.
        </p>
      )}
    </div>
  );
}

export function WeeklyChart({ weeks, goalMinutes }: { weeks: WeeklyRow[]; goalMinutes: number }) {
  const max = Math.max(goalMinutes, ...weeks.map((w) => w.minutes), 1);
  if (weeks.every((w) => w.minutes === 0))
    return (
      <div className="grid h-full min-h-28 content-center justify-items-center gap-1 text-center">
        <b>עוד אין פעילות להציג</b>
        <p className="text-xs text-t2">אחרי השיעור הראשון יופיע כאן הקצב השבועי. יעד שבועי: {goalMinutes} דקות.</p>
      </div>
    );
  return (
    <div className="grid gap-2">
      <ul className="m-0 grid h-28 list-none grid-flow-col auto-cols-fr items-end gap-1.5 p-0" aria-label={`דקות לימוד ב-${weeks.length} השבועות האחרונים`}>
        {weeks.map((w, i) => (
          <li key={w.week_start} className="grid h-full min-w-0 items-end gap-1" title={`${w.minutes} דקות`}>
            <span className="sr-only">
              שבוע {w.week_start}: {w.minutes} דקות
            </span>
            <i
              aria-hidden="true"
              className={cn('block min-h-0.5 w-full rounded-sm', i === weeks.length - 1 ? 'bg-pri' : 'bg-pri-s')}
              style={{ height: `${Math.max(2, (w.minutes / max) * 100)}%` }}
            />
          </li>
        ))}
      </ul>
      <p className="text-xs text-t2">{weeks.length} שבועות. השבוע האחרון מסומן בצבע מלא. יעד שבועי: {goalMinutes} דקות.</p>
    </div>
  );
}

export function StreakBadge({ days, best }: { days: number; best: number }) {
  return (
    <div className="flex items-center gap-3">
      <span aria-hidden="true" className={cn('grid size-11 place-items-center rounded-md', days > 0 ? 'bg-warn-s text-warn' : 'bg-s2 text-t2')}>
        <Flame className="size-5" />
      </span>
      <div className="grid">
        <b className="text-xl font-semibold leading-tight">
          <Ltr>{days}</Ltr> ימים ברצף
        </b>
        <span className="text-sm text-t2">השיא שלכם: {best}</span>
      </div>
    </div>
  );
}

export function AchievementGrid({ items }: { items: AchievementState[] }) {
  return (
    <ul className="m-0 grid-auto list-none p-0 card-md">
      {items.map((a) => (
        <li key={a.def.id} className={cn('grid gap-1 rounded-lg border p-3', a.done ? 'border-pri bg-pri-s' : 'border-dashed border-bd bg-s1')}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            {a.done ? <Trophy className="size-4 text-pri-ink" aria-hidden="true" /> : <Lock className="size-4 text-t2" aria-hidden="true" />}
            <IsoNode>{a.def.title}</IsoNode>
            <span className="sr-only">{a.done ? 'הושג' : 'עוד לא הושג'}</span>
          </div>
          <span className="text-xs text-t2">
            <IsoNode>{a.def.hint}</IsoNode>
          </span>
          {!a.done && <ProgressBar value={(a.value / a.goal) * 100} label={`${a.def.title}: ${a.value} מתוך ${a.goal}`} />}
        </li>
      ))}
    </ul>
  );
}

/** Shown to a visitor who is not signed in: what an account adds. Nothing is hidden or locked, it is a hint. */
export function SignInNotice() {
  return (
    <div role="note" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-bd bg-warn-s px-3.5 py-3 text-sm">
      <span className="min-w-0 flex-1 basis-60">
        <IsoNode>ההתקדמות נשמרת רק בדפדפן הזה. התחברו כדי להמשיך מאיפה שעצרתם בכל מכשיר, ולקבל חזרות מרווחות ונקודות חולשה.</IsoNode>
      </span>
      <span className="flex gap-2">
        <AppLink to="/login" className="no-underline">
          <Button size="sm" tabIndex={-1}>
            התחברות
          </Button>
        </AppLink>
        <AppLink to="/signup" className="no-underline">
          <Button size="sm" variant="secondary" tabIndex={-1}>
            הרשמה
          </Button>
        </AppLink>
      </span>
    </div>
  );
}

export function GoalLine({ minutes, lessons, problems, goal }: { minutes: number; lessons: number; problems: number; goal: number }) {
  const ratio = Math.min(100, Math.round((minutes / goal) * 100));
  return (
    <div className="grid gap-2">
      <div className="flex items-center gap-2 text-sm">
        <Target className="size-4 text-pri-ink" aria-hidden="true" />
        <span>
          השבוע: {minutes} מתוך {goal} דקות · {lessons} שיעורים · {problems} בעיות
        </span>
      </div>
      <ProgressBar value={ratio} label={`יעד שבועי: ${ratio}%`} />
    </div>
  );
}

export function PillRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap gap-2">{children}</div>;
}
export { Chip };

/** A number card of the overview row (round 8): a colour tile on top, the number, the label. The cards of a row are the same size. */
export function StatBox({ icon, tone, value, label }: { icon: ReactNode; tone: NavTone; value: ReactNode; label: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5 rounded-lg border border-bd bg-s1 px-3 py-4 text-center shadow-1">
      <NavTile tone={tone} className="size-10 rounded-md [&_svg]:size-5">
        {icon}
      </NavTile>
      <b dir="ltr" className="text-2xl leading-none font-semibold tabular-nums">
        {value}
      </b>
      <span className="text-sm text-t2">{label}</span>
    </div>
  );
}

/** A label, a thin bar and a number on one row: the compact way to show a few percentages. */
export function BarRow({ label, value, ariaLabel, caption }: { label: ReactNode; value: number; ariaLabel: string; caption?: string }) {
  return (
    <div className="grid gap-1">
      <div className="flex items-center gap-3 text-sm">
        <span className="w-36 shrink-0 font-semibold leading-snug">{label}</span>
        <ProgressBar value={value} label={ariaLabel} className="min-w-0 flex-1" />
        <b dir="ltr" className="w-12 shrink-0 text-end tabular-nums text-t2">
          {Math.round(value)}%
        </b>
      </div>
      {caption && <p className="m-0 text-xs text-t2">{caption}</p>}
    </div>
  );
}

/** Weak spots as small cards in a row that wraps (round 8): the name, why, and a way to practise. */
export function WeakCards({ spots, names, to = '/progress/weak', empty }: { spots: WeakRow[]; names: Map<string, { he: string }>; to?: string; empty?: string }) {
  if (spots.length === 0)
    return <p className="m-0 text-sm text-t2">{empty ?? 'אין נקודות חולשה פתוחות. טעות בחידון או בחזרה תופיע כאן, ונסגרת אחרי 3 תשובות נכונות בימים שונים.'}</p>;
  const top = Math.max(1, ...spots.map((w) => w.score));
  return (
    <ul style={flowColumns('14rem', 3)} className="m-0 grid auto-rows-fr list-none p-0">
      {spots.map((w) => {
        const pct = Math.max(8, Math.round((w.score / top) * 100));
        return (
          <li key={`${w.skill}/${w.term}`} className="flex min-w-0 flex-col gap-2 rounded-lg border border-bd bg-s1 px-3 py-2.5">
            <div className="flex items-start justify-between gap-2">
              <b className="min-w-0 text-sm">
                <IsoNode>{w.term ? (names.get(w.term)?.he ?? w.term) : w.skill}</IsoNode>
              </b>
              {w.term && (
                <Badge>
                  <IsoNode>{w.skill}</IsoNode>
                </Badge>
              )}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-fill" role="img" aria-label={`חולשה יחסית: ${pct}%`}>
              <i className="block h-full rounded-full bg-sys-red" style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs text-t2">
              <IsoNode>{weakReasonHe(w)}</IsoNode>
            </span>
            <AppLink to={to} className="mt-auto text-sm font-semibold text-pri-ink no-underline">
              לתרגל
            </AppLink>
          </li>
        );
      })}
    </ul>
  );
}
