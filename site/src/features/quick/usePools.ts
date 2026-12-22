import { useMemo } from 'react';
import { loadArenaList } from '@/features/arena/content';
import { useProgress as useArenaProgress } from '@/features/arena/progress';
import { content } from '@/features/lesson/content';
import { useAsync } from '@/features/lesson/hooks';
import { useProgress } from '@/features/lesson/progress';
import type { Lesson } from '@/features/lesson/types';
import { loadGlossary } from '@/features/library/data';
import { useIndex, useQuestions, useRoles, useTermsState } from '@/features/progress/hooks';
import { useProgressData } from '@/features/progress/lib/data';
import { resolveCard, termIdsOf } from '@/features/progress/lib/review';
import { dueCards, termCard } from '@/features/progress/lib/srs';
import { emptyPools, shuffle, termItem, type Item, type Pools } from './round';

/** How many learned lessons are read for one round: enough questions, few files. */
const LESSONS = 8;

/** Everything a round can be made of, from the stores and content the site already has. `null` while loading. */
export function usePools(now: Date, seed: number): Pools | null {
  const data = useProgressData();
  const local = useProgress();
  const arena = useArenaProgress();
  const roles = useRoles();
  const index = useIndex();
  const bank = useQuestions();
  const glossary = useAsync(loadGlossary, 'quick-glossary');
  const problems = useAsync(loadArenaList, 'quick-problems');

  const due = useMemo(() => dueCards(data.srs, now, 20).map((c) => c.card_id), [data.srs, now]);
  const { terms, ready: termsReady } = useTermsState(termIdsOf(due));

  const learned = useMemo(() => {
    const ids = new Set(Object.entries(local.lessons).filter(([, l]) => l.completed || l.reached > 1).map(([id]) => id));
    for (const [id, r] of Object.entries(data.results)) if (r.completed) ids.add(id);
    return [...ids].sort();
  }, [local, data.results]);
  const key = `${seed}:${learned.join('|')}`;
  const lessons = useAsync(
    () => Promise.all(shuffle(learned).slice(0, LESSONS).map((id) => content.lesson(id).catch(() => null))).then((xs) => xs.filter((l): l is Lesson => !!l)),
    key,
  );

  const settled = data.status !== 'loading' && termsReady && [roles, index, bank, glossary, problems, lessons].every((r) => r.status !== 'loading');

  return useMemo(() => {
    if (!settled) return null;
    const pools = emptyPools();

    if (roles.status === 'ready' && index.status === 'ready' && bank.status === 'ready') {
      const ctx = { lessons: new Map(index.data.lessons.map((l) => [l.id, l])), skills: roles.data.skills, bank: new Map(bank.data.map((q) => [q.id, q])), terms };
      // lesson and bank questions need a self-check against a full answer; the daily review handles them, a short round takes term cards
      for (const id of due) {
        const c = id.startsWith('t:') ? resolveCard(id, ctx) : null;
        if (c) pools.card.push({ id: `card:${c.id}`, kind: 'card', cardId: c.id, front: c.front, sub: c.sub, back: c.back, skill: c.skill, term: c.term, link: c.link });
      }
    }

    if (lessons.status === 'ready') {
      const fresh: Item[] = [];
      const again: Item[] = [];
      for (const l of lessons.data) {
        for (const q of l.quiz) {
          const item: Item = { id: `choice:${l.id}:${q.id}`, kind: 'choice', lessonId: l.id, questionId: q.id, question: q.q, options: q.options.map((o) => ({ text: o.text, correct: o.correct, explain: o.explain })) };
          (local.lessons[l.id]?.quiz?.[q.id] === undefined ? fresh : again).push(item);
        }
        if (l.bug_hunt?.code && !local.lessons[l.id]?.bug?.solved) {
          const h = l.bug_hunt;
          pools.bug.push({ id: `bug:${l.id}`, kind: 'bug', lessonId: l.id, title: l.title_he, language: h.language, code: h.code.replace(/\n$/, ''), culprits: h.culprit_lines, explanation: h.explanation });
        }
      }
      pools.choice = [...shuffle(fresh), ...shuffle(again)];
      pools.bug = shuffle(pools.bug);
    }

    if (glossary.status === 'ready') {
      const all = glossary.data;
      const known = new Set(data.srs.map((c) => c.card_id));
      const read = new Set(learned);
      const candidates = all.filter((t) => t.tier === 1 && t.short && !known.has(termCard(t.id)));
      // terms of lessons already read come first
      const ordered = [...shuffle(candidates.filter((t) => t.lessons?.some((l) => read.has(l)))), ...shuffle(candidates.filter((t) => !t.lessons?.some((l) => read.has(l))))];
      for (const t of ordered) {
        const item = termItem(t, all);
        if (item) pools.term.push(item);
        if (pools.term.length >= 40) break;
      }
    }

    if (bank.status === 'ready') {
      pools.interview = shuffle(bank.data.filter((q) => q.level <= 3))
        .slice(0, 10)
        .map((q) => ({ id: `interview:${q.id}`, kind: 'interview', questionId: q.id, question: q.q, answer: q.model_answer, skill: q.skills[0], term: q.terms?.[0] }));
    }

    if (problems.status === 'ready') {
      pools.exercise = shuffle(problems.data.filter((p) => !arena[p.id]?.passed && p.difficulty === 'easy'))
        .slice(0, 3)
        .map((p) => ({ id: `exercise:${p.id}`, kind: 'exercise', problemId: p.id, title: p.title, lang: p.lang }));
    }
    return pools;
    // `local` and `arena` change with every answer; a round is picked once per load and seed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, seed, due, terms]);
}
