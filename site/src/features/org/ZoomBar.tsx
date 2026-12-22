import { Maximize, Minus, Plus } from 'lucide-react';
import { cn } from '@/ui';
import { ZOOM_MAX, ZOOM_MIN } from './panZoom';
import type { PanZoom } from './usePanZoom';

const BTN =
  'motion-state inline-flex h-ctl min-w-ctl items-center justify-center rounded-sm border border-bd bg-s1 px-2 text-sm text-t1 transition-colors hover:bg-fill-2 aria-disabled:text-t3 pointer-coarse:h-touch pointer-coarse:min-w-touch [&_svg]:size-4';

/** minus, the zoom in percent (press for 100%), plus, and fit to screen */
type Props = Pick<PanZoom, 'scale' | 'zoomIn' | 'zoomOut' | 'actualSize' | 'fit'> & { className?: string };

export function ZoomBar({ scale, zoomIn, zoomOut, actualSize, fit, className }: Props) {
  const percent = `${Math.round(scale * 100)}%`;
  return (
    <div role="group" aria-label="זום בתרשים" className={cn('flex shrink-0 items-center gap-1', className)} data-org-zoom>
      {/* aria-disabled, not disabled: the focus stays on the button when the limit is reached */}
      <button type="button" className={BTN} aria-label="הקטנה" title="הקטנה (-)" aria-disabled={scale <= ZOOM_MIN} onClick={zoomOut}>
        <Minus aria-hidden="true" />
      </button>
      <button type="button" className={cn(BTN, 'w-16 tabular-nums')} aria-label={`${percent}, חזרה לגודל מלא`} title="גודל מלא (0)" onClick={actualSize}>
        <bdi dir="ltr">{percent}</bdi>
      </button>
      <button type="button" className={BTN} aria-label="הגדלה" title="הגדלה (+)" aria-disabled={scale >= ZOOM_MAX} onClick={zoomIn}>
        <Plus aria-hidden="true" />
      </button>
      <button type="button" className={BTN} aria-label="התאמה למסך" title="התאמה למסך" onClick={fit}>
        <Maximize aria-hidden="true" />
      </button>
    </div>
  );
}
