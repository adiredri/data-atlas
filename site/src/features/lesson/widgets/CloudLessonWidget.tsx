import { lazy, Suspense } from 'react';
import { SkeletonBlock } from '@/ui';
import { isCloudWidget } from '@/features/arena/widgets';

const CloudSandbox = lazy(() =>
  import('@/features/cloud/CloudSandbox').then((m) => ({
    default: m.CloudSandbox,
  })),
);

/** Mounts the cloud simulator for lessons whose front matter says `widget: cloud-<scenario>` (see course/AUTHORING-cloud.md). */
export function CloudLessonWidget({ widgetId }: { widgetId: string }) {
  if (!isCloudWidget(widgetId)) return null;
  return (
    <Suspense fallback={<SkeletonBlock lines={6} />}>
      <CloudSandbox widgetId={widgetId} />
    </Suspense>
  );
}
