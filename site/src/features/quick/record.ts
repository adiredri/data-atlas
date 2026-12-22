/* A result of a round goes to the stores the site already has: lesson progress for quizzes and bug hunts, spaced repetition for the rest. */
import { progress } from '@/features/lesson/progress';
import { slug } from '@/features/progress/lib/bridge';
import { termCard } from '@/features/progress/lib/srs';
import { track } from '@/platform/progress/store';
import type { Item } from './round';

export function recordChoice(item: Extract<Item, { kind: 'choice' }>, option: number): void {
  const correct = item.options[option]?.correct === true;
  if (progress.lesson(item.lessonId).quiz?.[item.questionId] === undefined) progress.answer(item.lessonId, item.questionId, option, correct);
  // the lesson keeps the first answer only; a repeat still moves the meters
  else track('quiz_answer', `${item.lessonId}:${item.questionId}`, { lesson: item.lessonId, correct });
}

export const recordBug = (item: Extract<Item, { kind: 'bug' }>, picked: number[], solved: boolean): void => progress.bug(item.lessonId, picked, solved);

function review(cardId: string, correct: boolean, skill?: string, term?: string) {
  track('srs_review', cardId, { correct, ...(slug(skill) ? { skill: slug(skill) } : {}), ...(slug(term) ? { term: slug(term) } : {}) });
}
export const recordCard = (item: Extract<Item, { kind: 'card' }>, correct: boolean) => review(item.cardId, correct, item.skill, item.term);
export const recordTerm = (item: Extract<Item, { kind: 'term' }>, correct: boolean) => review(termCard(item.termId), correct, undefined, item.termId);
export const recordInterview = (item: Extract<Item, { kind: 'interview' }>, correct: boolean) => review(item.questionId, correct, item.skill, item.term);
