import type { ReactNode } from 'react';
import { Eyebrow, Rule } from '@/ui';

/** One part of a long form: a hairline, a small label, a title and a short explanation. No box, so the page does not turn into stacked cards. */
export function Section({ eyebrow, title, hint, children }: { eyebrow: string; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`sec-${eyebrow}`} className="grid gap-5 lg:grid-cols-[14rem_1fr] lg:gap-10">
      <div className="grid content-start gap-1.5">
        <Rule className="mb-3 lg:hidden" />
        <Eyebrow>{eyebrow}</Eyebrow>
        <h2 id={`sec-${eyebrow}`} className="m-0 font-display text-xl text-t1">
          {title}
        </h2>
        {hint && <p className="m-0 text-sm text-t2">{hint}</p>}
      </div>
      <div className="grid content-start gap-4">{children}</div>
    </section>
  );
}
