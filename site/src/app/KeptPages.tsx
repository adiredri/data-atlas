import { Activity, Suspense, useContext, useState } from 'react';
import { UNSAFE_LocationContext as LocationContext } from 'react-router';
import { SkeletonBlock } from '@/ui';
import { PageErrorBoundary } from './PageErrorBoundary';
import type { Matched } from './router';

interface Kept {
  slot: string;
  matched: Matched;
  /** the address this page was last shown at; a hidden page must not see the address of the page in front of it */
  at: React.ContextType<typeof LocationContext>;
}

/**
 * The pages of the phone's tab bar stay mounted once opened (ADR 0038): going back to a tab shows it at once, with its state, instead of
 * building it again. React's Activity hides the others and stops their effects. `slot` is the tab page on screen, or null for a deeper page,
 * which the shell renders itself.
 */
export function KeptPages({ slot, matched }: { slot: string | null; matched: Matched | null }) {
  const live = useContext(LocationContext);
  const [kept, setKept] = useState<Kept[]>([]);
  const current = kept.find((k) => k.slot === slot);
  if (slot && matched && (!current || current.at.location !== live.location)) {
    const next = { slot, matched, at: live };
    setKept(current ? kept.map((k) => (k.slot === slot ? next : k)) : [...kept, next]);
  }
  return kept.map((k) => {
    const Page = k.matched.def.component;
    return (
      <Activity key={k.slot} mode={k.slot === slot ? 'visible' : 'hidden'}>
        <LocationContext.Provider value={k.slot === slot ? live : k.at}>
          <PageErrorBoundary>
            <Suspense fallback={<SkeletonBlock lines={4} className="py-6" onRetry={() => window.location.reload()} />}>
              <Page params={k.matched.params} />
            </Suspense>
          </PageErrorBoundary>
        </LocationContext.Provider>
      </Activity>
    );
  });
}
