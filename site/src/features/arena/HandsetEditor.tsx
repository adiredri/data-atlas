import { useLayoutEffect, useState, type ReactNode, type RefObject } from 'react';
import { PYTHON_SYMBOLS, SqlTextArea, SymbolRow, KEYWORDS, SYMBOLS, useKeyboardInset } from './SqlEditor';

const SQL_ROW = [...KEYWORDS.map((k) => ({ label: k, text: `${k} ` })), ...SYMBOLS.map((s) => ({ label: s, text: s }))];

/**
 * The code pane of a phone: it is pinned between the screen's header (`head`) and the action bar, so the editor fills
 * exactly what the keyboard leaves. Above the keyboard sits the row of keys. Text is 16px or more in both layers
 * (the textarea and the coloured copy under it), otherwise the caret drifts and iOS zooms.
 */
export function HandsetEditor({
  head,
  value,
  onChange,
  onRun,
  editorRef,
  language,
  top,
}: {
  head: RefObject<HTMLElement | null>;
  value: string;
  onChange: (v: string) => void;
  onRun: () => void;
  editorRef: RefObject<HTMLTextAreaElement | null>;
  language: 'sql' | 'python';
  /** what sits over the editor: the task in one line, loading state, the interview clock */
  top: ReactNode;
}) {
  const keyboard = useKeyboardInset(true);
  const [box, setBox] = useState({ top: 0, bar: 0 });
  useLayoutEffect(() => {
    window.scrollTo?.(0, 0);
    const measure = () => {
      const bar = document.querySelector<HTMLElement>('[data-handset-bar]')?.closest<HTMLElement>('[role=group]');
      setBox({ top: Math.round(head.current?.getBoundingClientRect().bottom ?? 0), bar: bar?.offsetHeight ?? 0 });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [head, keyboard]);
  const lines = value.split('\n');
  return (
    <div className="fixed inset-x-0 z-10 flex flex-col gap-2 bg-bg pt-2" style={{ top: box.top, bottom: keyboard + box.bar }}>
      <div className="grid gap-2 px-4">{top}</div>
      <section dir="ltr" aria-label={language === 'python' ? 'עורך קוד: solution.py' : 'עורך קוד: query.sql'} className="mx-4 flex min-h-0 flex-1 overflow-auto rounded-lg bg-code-bg font-mono leading-[1.6] text-code-t focus-ring-within text-code">
        <ol aria-hidden="true" className="m-0 shrink-0 list-none py-3 ps-3 pe-2 text-end text-code-mut select-none">
          {lines.map((_, i) => (
            <li key={i}>{i + 1}</li>
          ))}
        </ol>
        <SqlTextArea value={value} onChange={onChange} onRun={onRun} editorRef={editorRef} onFocusChange={() => undefined} language={language} label={language === 'python' ? 'עורך Python' : 'עורך SQL'} />
      </section>
      <SymbolRow editor={editorRef} onChange={onChange} symbols={language === 'python' ? PYTHON_SYMBOLS : SQL_ROW} floating />
    </div>
  );
}
