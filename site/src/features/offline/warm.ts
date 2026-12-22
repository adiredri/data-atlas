import { content } from '@/features/lesson/content';
import { mergeModules, orderForTrack, type PathModule } from '@/features/lesson/order';
import { progress, type ProgressState } from '@/features/lesson/progress';
import type { Manifest } from '@/features/lesson/types';
import { markReady } from './ready';

/** How many of the next lessons are kept on the phone. */
export const NEXT_LESSONS = 5;
/** Kept whole: review cards (terms and interview questions), the library list, search and the path map. */
const WHOLE_AREAS = ['modules', 'roles', 'progress-index', 'interview-meta', 'interview', 'glossary-index', 'glossary', 'library', 'search'];

/** The addresses to store: the manifest, the areas above and the chunks of the next lessons, each with its `?v=hash`. */
export function warmList(manifest: Manifest, nextLessons: readonly string[]): string[] {
  const url = (f: { name: string; hash: string }) => `/content/${f.name}?v=${f.hash}`;
  const whole = WHOLE_AREAS.flatMap((a) => manifest.areas[a]?.files ?? []).map(url);
  const path = manifest.areas.path;
  const lessons = nextLessons.flatMap((id) => path?.files.filter((f) => f.name === path.lookup[id]) ?? []).map(url);
  return [...new Set(['/content/manifest.json', ...whole, ...lessons])];
}

/**
 * The lessons "continue" can lead to: started and not finished ones, then the open ones in the order of the learner's track
 * (the same order as features/progress/ContinueCard).
 */
export function nextLessons(modules: PathModule[], state: ProgressState): string[] {
  const track = orderForTrack(modules, state.track ?? 'bi_de').flatMap((m) => m.lessons.map((l) => l.id));
  const open = track.filter((id) => !state.lessons[id]?.completed);
  const started = open.filter((id) => (state.lessons[id]?.reached ?? 0) > 0);
  return [...new Set([...started, ...open])].slice(0, NEXT_LESSONS);
}

function send(worker: ServiceWorker, urls: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (e: MessageEvent<{ ok?: boolean }>) => resolve(e.data?.ok === true);
    worker.postMessage({ type: 'warm', urls }, [channel.port2]);
  });
}

/** Asks the worker to store the whole app and the material of the next few sessions. */
export async function keepReady(registration: ServiceWorkerRegistration): Promise<void> {
  const worker = registration.active;
  if (!worker) return;
  const [manifest, modules] = await Promise.all([content.manifest(), content.modules()]);
  const next = nextLessons(mergeModules(modules), progress.get());
  if (await send(worker, warmList(manifest, next))) markReady();
}
