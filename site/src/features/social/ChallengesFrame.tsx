import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { CalendarDays, Send, Timer } from 'lucide-react';
import { SegmentedControl } from '@/ui';
import { FilterBar, FilterField } from '@/ui/FilterBar';
import { ListRail, type RailItem } from '@/ui/ListRail';
import { loadChallenges } from './api';
import { SocialPage } from './Frame';
import { useQuery, useRealtime, type Friends } from './hooks';
import { displayName } from './lib/friends';
import { outcome } from './lib/race';
import { sundayOf } from './lib/weekly';
import { useProblems, type ProblemInfo } from './names';
import type { ChallengeRow, EntryRow } from './types';

export const KIND_HE = { send: 'אתגר לחבר', race: 'מרוץ', weekly: 'אתגר השבוע' } as const;

export function titleOf(problems: ProblemInfo[], id: string) {
  const p = problems.find((x) => x.id === id);
  return p ? `${p.number}. ${p.title}` : id;
}

export type ChallengeData = { challenges: ChallengeRow[]; entries: EntryRow[] };

/** All my challenges with their entries, kept fresh by realtime. */
export function useChallengeData(f: Friends) {
  const [tick, setTick] = useState(0);
  useRealtime('challenge_entries', () => setTick((n) => n + 1), undefined, f.signedIn);
  return useQuery(`challenges:${f.me ?? ''}`, loadChallenges, tick);
}

const STATES = [
  { id: 'waiting', label: 'הזמנות' },
  { id: 'active', label: 'פעילים' },
  { id: 'done', label: 'הסתיימו' },
] as const;
type StateId = (typeof STATES)[number]['id'];

/**
 * The frame of the challenge pages (round 8, T6): the list of my challenges as the third rail (this week's challenge first), a
 * filter bar for their state, and the page in the content. The state filter lives in the URL (`?s=`), so the rail and the page agree.
 */
export function ChallengesFrame({ f, data, title, lead, back, activeId, children }: { f: Friends; data: ChallengeData | undefined; title: string; lead?: string; back?: string; activeId?: string; children: ReactNode }) {
  const { problems } = useProblems();
  const [params, setParams] = useSearchParams();
  const [now] = useState(() => Date.now());
  const state = STATES.find((s) => s.id === params.get('s'))?.id ?? null;
  const week = sundayOf(new Date());

  const rows = useMemo(() => {
    if (!data) return [];
    return data.challenges.map((c) => {
      const entries = data.entries.filter((e) => e.challenge_id === c.id);
      const mine = entries.find((e) => e.user_id === f.me);
      const other = entries.find((e) => e.user_id !== f.me);
      const out = outcome(c, entries, now);
      const st: StateId = c.kind === 'weekly' ? (mine?.status === 'finished' ? 'done' : mine ? 'active' : 'waiting') : mine?.status === 'invited' ? 'waiting' : out.decided ? 'done' : 'active';
      const text =
        c.kind === 'weekly'
          ? mine?.status === 'finished'
            ? 'סיימת'
            : mine
              ? 'השבוע'
              : 'עוד לא הצטרפת'
          : st === 'waiting'
            ? 'מחכה לתשובה שלך'
            : st === 'done'
              ? out.winner
                ? out.winner === f.me
                  ? 'ניצחת'
                  : 'הוא ניצח'
                : 'ללא מנצח'
              : 'בעיצומו';
      return { c, other, st, text };
    });
  }, [data, f.me, now]);

  const shown = rows.filter((r) => (!state || r.st === state) && (r.c.kind !== 'weekly' || r.c.week_start === week || state === 'done'));
  const items: RailItem[] = shown
    .sort((a, b) => Number(b.c.kind === 'weekly') - Number(a.c.kind === 'weekly'))
    .map((r) => ({
      id: r.c.id,
      label: r.c.kind === 'weekly' ? `אתגר השבוע: ${titleOf(problems, r.c.problem_id)}` : titleOf(problems, r.c.problem_id),
      sub: r.c.kind === 'weekly' ? r.text : `${displayName(f.people.get(r.other?.user_id ?? ''))} · ${KIND_HE[r.c.kind]} · ${r.text}`,
      icon: r.c.kind === 'weekly' ? <CalendarDays /> : r.c.kind === 'race' ? <Timer /> : <Send />,
      tone: r.c.kind === 'weekly' ? 'orange' : r.c.kind === 'race' ? 'red' : 'blue',
      to: `/friends/challenges/${r.c.id}${state ? `?s=${state}` : ''}`,
    }));
  const rail = <ListRail id="challenges-list" label="האתגרים שלי" searchable wrapLabels items={items} {...(activeId ? { activeId } : {})} empty={rows.length === 0 ? 'עוד אין אתגרים' : 'אין אתגרים במצב הזה'} />;
  const setState = (next: StateId | null) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (next) n.set('s', next);
        else n.delete('s');
        return n;
      },
      { replace: true },
    );
  const bar = (
    <FilterBar id="challenges" label="סינון אתגרים" count={state ? 1 : 0} summary={STATES.find((s) => s.id === state)?.label} onClear={() => setState(null)} end={<span role="status" className="px-2 text-sm text-t2 tabular-nums">{items.length} אתגרים</span>}>
      <FilterField label="מצב">
        <SegmentedControl
          label="מצב האתגרים"
          value={state ?? 'all'}
          onValueChange={(v) => setState(v === 'all' ? null : (v as StateId))}
          items={[{ value: 'all', label: 'הכול' }, ...STATES.map((s) => ({ value: s.id, label: s.label }))]}
        />
      </FilterField>
    </FilterBar>
  );
  return (
    <SocialPage title={title} rail={rail} filters={bar} {...(lead ? { lead } : {})} {...(back ? { back } : {})}>
      {children}
    </SocialPage>
  );
}
