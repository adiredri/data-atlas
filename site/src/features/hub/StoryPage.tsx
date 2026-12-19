import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Clock, History, Route } from 'lucide-react';
import { SegmentedControl } from '@/ui';
import { HubPage } from './HubFrame';
import { StoryBody } from './StoryParts';
import { DayBody } from './DayParts';
import { HISTORY_STATUS, HistoryBody } from './HistoryParts';

const PARTS = [
  { id: 'story', path: '/hub/story', title: 'הסיפור', icon: <Route /> },
  { id: 'day', path: '/hub/day', title: 'יום בחיי הצינור', icon: <Clock /> },
  { id: 'history', path: '/hub/history', title: 'היסטוריה', icon: <History /> },
] as const;

function PartHead({ id, title, icon, actions }: { id: string; title: string; icon: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <div id={`part-${id}`} className="flex scroll-mt-2 flex-wrap items-center gap-2 pt-2 first:pt-0">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-sm bg-pri-s text-pri-ink [&_svg]:size-4.5">
        {icon}
      </span>
      <h2 className="m-0 min-w-0 flex-1 text-lg font-semibold">{title}</h2>
      {actions}
    </div>
  );
}

/**
 * The simple pages of the project on one page (round 8, Adir's note on "day"): the story of one commission, one evening of the
 * pipeline and the project's history, as containers one after another. The hub menu shows them as one row with a chevron; each
 * sub-row (and each old address, /hub/day and /hub/history) scrolls to its part.
 */
export default function StoryPage() {
  const { pathname } = useLocation();
  const [status, setStatus] = useState('all');
  const target = PARTS.find((p) => pathname.startsWith(p.path))?.id ?? 'story';
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    const el = document.getElementById(`part-${target}`);
    // the first part sits at the top already; the others are scrolled to inside the pane
    if (el && target !== 'story') el.scrollIntoView({ block: 'start' });
    else el?.closest('[role=region]')?.scrollTo({ top: 0 });
  }, [target, ready]);
  return (
    <HubPage title="הסיפור" phoneTitle="הסיפור, היום וההיסטוריה" lead="עסקה אחת מהחתימה ועד הדשבורד, ערב אחד בחיי הצינור, ואיך הפרויקט גדל שלב אחרי שלב.">
      {(d) => (
        <>
          <Ready onReady={() => setReady(true)} />
          <PartHead {...PARTS[0]} />
          <StoryBody d={d} />
          <PartHead {...PARTS[1]} />
          <DayBody d={d} />
          <PartHead {...PARTS[2]} actions={<SegmentedControl label="סטטוס שלב" items={HISTORY_STATUS} value={status} onValueChange={setStatus} />} />
          <HistoryBody d={d} status={status} />
        </>
      )}
    </HubPage>
  );
}

/** Tells the page that the data is on screen, so it can scroll to the part the address names. */
function Ready({ onReady }: { onReady: () => void }) {
  useEffect(() => onReady(), [onReady]);
  return null;
}
