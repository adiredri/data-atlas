import { lazy, Suspense } from "react";
import { SkeletonBlock } from "@/ui";
import { isGitWidget } from "@/features/arena/widgets";

const GitSandbox = lazy(() =>
  import("@/features/git/GitSandbox").then((m) => ({ default: m.GitSandbox })),
);

/** Mounts the Git terminal for lessons whose front matter says `widget: git-sandbox` or `git-sandbox-<scenario>`. */
export function GitLessonWidget({
  widgetId,
  playHtml,
}: {
  widgetId: string;
  playHtml: string;
}) {
  if (!isGitWidget(widgetId)) return null;
  return (
    <Suspense fallback={<SkeletonBlock lines={6} />}>
      <GitSandbox widgetId={widgetId} playHtml={playHtml} />
    </Suspense>
  );
}
