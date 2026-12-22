import { finishEntry, loadChallenges, measureServerOffset, reportAttempts, saveSolution } from './api';
import type { SubmitDetail } from './challenge';
import { raceClock } from './lib/race';

/** Records one answer check against my open challenges on that problem. `offset` caches the server clock difference. */
export async function recordAttempt(d: SubmitDetail, me: string, offset: { current: number | null }): Promise<void> {
  const { challenges, entries } = await loadChallenges();
  for (const ch of challenges) {
    if (ch.problem_id !== d.id || ch.status !== 'open') continue;
    const mine = entries.find((e) => e.challenge_id === ch.id && e.user_id === me);
    if (!mine || mine.status !== 'accepted') continue;
    const all = entries.filter((e) => e.challenge_id === ch.id);
    let solveMs: number | null = d.ms;
    if (ch.kind === 'race') {
      offset.current ??= await measureServerOffset();
      const clock = raceClock(ch, all, Date.now() + offset.current);
      if (clock.phase !== 'running') continue; // before the start or after the end, a check does not count
      solveMs = Math.max(0, Date.now() + offset.current - (clock.startMs ?? 0));
    }
    const attempts = mine.attempts + 1;
    if (d.passed) {
      await saveSolution(ch.id, d.code, d.lang).catch(() => undefined);
      await finishEntry(ch.id, me, { passed: true, attempts, solveMs });
    } else {
      await reportAttempts(ch.id, me, attempts);
    }
  }
}
