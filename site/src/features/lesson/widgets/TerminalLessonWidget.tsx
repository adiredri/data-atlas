import { lazy, Suspense } from 'react';
import { SkeletonBlock } from '@/ui';
import { isTerminalWidget } from '@/features/arena/widgets';

const TerminalSandbox = lazy(() => import('@/features/terminal/TerminalSandbox'));

/** Mounts the mini-terminal for lessons whose front matter says `widget: term-<scenario>` (module m58). */
export function TerminalLessonWidget({ widgetId, playHtml }: { widgetId: string; playHtml: string }) {
  if (!isTerminalWidget(widgetId)) return null;
  return (
    <Suspense fallback={<SkeletonBlock lines={6} />}>
      <TerminalSandbox widgetId={widgetId} playHtml={playHtml} />
    </Suspense>
  );
}
