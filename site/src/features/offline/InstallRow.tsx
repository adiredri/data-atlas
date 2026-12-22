import { useState } from 'react';
import { ChevronLeft, Smartphone } from 'lucide-react';
import { Ltr, Sheet, usePhone } from '@/ui';

/** True when the site already runs as an installed app. */
export function isInstalled(): boolean {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

function Steps({ title, steps }: { title: string; steps: React.ReactNode[] }) {
  return (
    <div className="grid gap-1">
      <p className="m-0 font-semibold">
        <Ltr>{title}</Ltr>
      </p>
      <ol className="m-0 grid list-decimal gap-1 ps-5">
        {steps.map((s, i) => (
          <li key={i}>{s}</li>
        ))}
      </ol>
    </div>
  );
}

/** A quiet settings row, on a phone that has not installed the site: how to put it on the home screen. Never a popup. */
export function InstallRow() {
  const phone = usePhone();
  const [open, setOpen] = useState(false);
  if (!phone || isInstalled()) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="flex min-h-touch w-full items-center gap-3 rounded-md border border-bd bg-s1 px-3 py-2 text-start text-t1">
        <Smartphone className="size-5 shrink-0 text-pri-ink" aria-hidden="true" />
        <span className="grid min-w-0 flex-1">
          <span className="font-semibold">הוספה למסך הבית</span>
          <span className="text-sm text-t2">האתר נפתח כמו אפליקציה, גם בלי קליטה</span>
        </span>
        <ChevronLeft className="size-4 shrink-0 text-t2" aria-hidden="true" />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="הוספה למסך הבית" fit>
        <div className="grid gap-4 px-4 pb-4">
          <Steps
            title="iPhone"
            steps={[
              <>
                פותחים את האתר בדפדפן <Ltr>Safari</Ltr>.
              </>,
              'לוחצים על כפתור השיתוף (ריבוע עם חץ למעלה).',
              'בוחרים "הוספה למסך הבית" ואז "הוספה".',
            ]}
          />
          <Steps
            title="Android"
            steps={[
              <>
                פותחים את האתר בדפדפן <Ltr>Chrome</Ltr>.
              </>,
              'לוחצים על תפריט שלוש הנקודות.',
              'בוחרים "התקנת האפליקציה" או "הוספה למסך הבית".',
            ]}
          />
          <p className="m-0 text-sm text-t2">באייפון ייתכן שתצטרכו להתחבר פעם אחת גם בתוך האפליקציה.</p>
        </div>
      </Sheet>
    </>
  );
}
