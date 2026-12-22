import { memo, useEffect, useMemo, useRef } from 'react';
import { TOKEN_CLASS } from '@/ui/highlight';
import { cn } from '@/ui';
import { codeLines, hasHebrew, splitComment, type Lang } from './code';

/** The code panel: always dark, left to right, with line numbers. Hebrew comments read right to left inside their line. */
export const CodeView = memo(function CodeView({
  source,
  lang,
  hebrewComments,
  wrap,
  marked = [],
  label,
  className,
}: {
  source: string;
  lang: Lang;
  hebrewComments: boolean;
  wrap: boolean;
  /** lines a trail station points at */
  marked?: number[];
  label: string;
  className?: string;
}) {
  const lines = useMemo(() => codeLines(source, lang, hebrewComments), [source, lang, hebrewComments]);
  const ref = useRef<HTMLDivElement>(null);
  const first = marked[0];
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const line = first ? box.querySelector<HTMLElement>(`[data-line="${first}"]`) : null;
    box.scrollTop = line ? Math.max(0, line.offsetTop - box.clientHeight / 4) : 0;
  }, [source, first]);

  return (
    <div
      ref={ref}
      dir="ltr"
      tabIndex={0}
      role="group"
      aria-label={label}
      className={cn('relative min-h-0 min-w-0 flex-1 overflow-auto bg-code-bg py-2 text-start font-mono text-sm leading-relaxed text-code-t lg:text-code', className)}
    >
      <ol className={cn('m-0 list-none p-0', !wrap && 'w-max min-w-full')}>
        {lines.map((l) => {
          const hit = marked.includes(l.n);
          return (
            <li key={l.n} data-line={l.n} className={cn('flex', hit && 'bg-code-line shadow-[inset_3px_0_0_var(--color-syn-kw)]')}>
              <span aria-hidden="true" className="w-11 shrink-0 select-none pe-3 text-end text-code-mut">
                {l.n}
              </span>
              {/* prose files (Markdown, text) take each line's direction from its first letter */}
              <span dir={lang === 'text' ? 'auto' : undefined} className={cn('min-w-0 flex-1 pe-3', wrap ? 'whitespace-pre-wrap [overflow-wrap:anywhere]' : 'whitespace-pre')}>
                {l.tokens.map((t, i) => {
                  if (t.kind === 'cm' && hasHebrew(t.text)) {
                    const [mark, words] = splitComment(t.text);
                    return (
                      <span key={i} className="text-syn-cm">
                        {mark}
                        <bdi dir="rtl" lang="he" className="font-sans">
                          {words}
                        </bdi>
                      </span>
                    );
                  }
                  return (
                    <span key={i} className={TOKEN_CLASS[t.kind]}>
                      {t.text}
                    </span>
                  );
                })}
                {!l.tokens.length && '\n'}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
});
