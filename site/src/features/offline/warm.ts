import { content } from '@/features/lesson/content';
import { lessonSequence, mergeModules } from '@/features/lesson/order';
import { progress } from '@/features/lesson/progress';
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
  const next = lessonSequence(mergeModules(modules))
    .filter((l) => !progress.lesson(l.id).completed)
    .slice(0, NEXT_LESSONS)
    .map((l) => l.id);
  if (await send(worker, warmList(manifest, next))) markReady();
}
