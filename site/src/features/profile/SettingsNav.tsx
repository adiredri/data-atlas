import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { cn } from '@/ui';

type NavItem = { id: string; label: string; icon: ComponentType<{ className?: string }> };

/** One group of settings in a rounded panel (board D-09): an icon tile, a title, a short explanation, then the controls. */
export function Panel({ id, icon: Icon, title, hint, children }: { id: string; icon: NavItem['icon']; title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24 grid gap-4 rounded-xl bg-s1 p-5 shadow-1 sm:p-6">
      <div className="flex items-start gap-3.5">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-md bg-pri text-on-pri">
          <Icon className="size-5" />
        </span>
        <div className="grid min-w-0 gap-0.5">
          <h2 id={`${id}-title`} className="m-0 text-xl font-bold text-t1">
            {title}
          </h2>
          {hint && <p className="m-0 text-sm text-t2">{hint}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/**
 * The inner navigation of the settings page: a sticky list of categories on desktop, a row of chips that stays under the top bar on
 * phone. The current group follows the scroll. Links are plain anchors, so they work without scripting.
 */
export function SettingsNav({ items }: { items: NavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? '');
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (hit) setActive(hit.target.id);
      },
      { rootMargin: '-20% 0% -65% 0%' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);
  return (
    <nav aria-label="קטגוריות הגדרות" className="sticky top-0 z-10 min-w-0 -mx-4 bg-fill px-4 py-2 lg:top-6 lg:mx-0 lg:bg-transparent lg:p-0">
      <ul className="m-0 flex list-none gap-2 overflow-x-auto p-0 lg:grid lg:overflow-visible lg:gap-1">
        {items.map(({ id, label, icon: Icon }) => (
          <li key={id} className="shrink-0">
            <a
              href={`#${id}`}
              aria-current={active === id ? 'location' : undefined}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                setActive(id);
              }}
              className={cn(
                'motion-spring flex min-h-touch items-center gap-2.5 rounded-full px-3.5 text-sm font-semibold no-underline lg:rounded-md',
                active === id ? 'bg-pri text-on-pri' : 'bg-s1 text-t1 hover:bg-fill-2 lg:bg-transparent',
              )}
            >
              <Icon className="size-4.5" />
              {label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
