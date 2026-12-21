import { lazy, Suspense } from 'react';
import { SkeletonBlock } from '@/ui';
import { isGitWidget, isGithubWidget } from '@/features/arena/widgets';

const GithubSandbox = lazy(() => import('@/features/git/GithubSandbox').then((m) => ({ default: m.GithubSandbox })));
const GitSandbox = lazy(() => import('@/features/git/GitSandbox').then((m) => ({ default: m.GitSandbox })));

/** Mounts the Git terminal for lessons whose front matter says `widget: git-sandbox` or `git-sandbox-<scenario>`, and the GitHub widgets `github-pr`, `github-actions`, `github-protect`. */
export function GitLessonWidget({ widgetId, playHtml }: { widgetId: string; playHtml: string }) {
  if (isGithubWidget(widgetId)) {
    return (
      <Suspense fallback={<SkeletonBlock lines={6} />}>
        <GithubSandbox widgetId={widgetId} playHtml={playHtml} />
      </Suspense>
    );
  }
  if (!isGitWidget(widgetId)) return null;
  return (
    <Suspense fallback={<SkeletonBlock lines={6} />}>
      <GitSandbox widgetId={widgetId} playHtml={playHtml} />
    </Suspense>
  );
}
