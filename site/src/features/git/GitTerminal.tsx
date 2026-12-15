import { useEffect, useId, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { Button } from '@/ui';
import { cn } from '@/ui/cn';
import { currentBranch } from '@/engines/git/model';
import type { GitLab } from './useGitLab';

const QUICK = ['git status', 'git log --oneline --graph --all', 'git branch', 'git diff'];

/**
 * A small terminal for the Git simulator. Output is real text (a log region for screen readers), the prompt shows
 * the current branch like a shell prompt does, and on a phone the quick chips insert common commands.
 */
export function GitTerminal({ lab, label = 'טרמינל Git', onReset, quick = QUICK, disabled = false }: { lab: GitLab; label?: string; onReset?: () => void; quick?: string[]; disabled?: boolean }) {
  const [text, setText] = useState('');
  const [hist, setHist] = useState(-1);
  const input = useRef<HTMLInputElement | null>(null);
  const out = useRef<HTMLDivElement | null>(null);
  const id = useId();
  const branch = lab.session.repo.initialised ? currentBranch(lab.session.repo) : null;
  const detached = lab.session.repo.initialised && branch === null;

  useEffect(() => {
    const el = out.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lab.entries.length]);

  const submit = () => {
    const line = text.trim();
    if (!line || disabled) return;
    lab.run(line);
    setText('');
    setHist(-1);
  };

  const past = lab.entries.map((e) => e.cmd);
  const onKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    } else if (e.key === 'ArrowUp' && past.length) {
      e.preventDefault();
      const next = Math.min(hist + 1, past.length - 1);
      setHist(next);
      setText(past[past.length - 1 - next] ?? '');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const next = hist - 1;
      setHist(next);
      setText(next < 0 ? '' : (past[past.length - 1 - next] ?? ''));
    }
  };

  const prompt = lab.session.repo.initialised ? `project (${detached ? 'HEAD detached' : branch})` : 'project';

  return (
    <section aria-label={label} className="grid min-w-0 gap-2">
      <div className="overflow-hidden rounded-lg border border-code-line bg-code-bg text-code-t" dir="ltr">
        <div className="flex items-center justify-between border-b border-code-line px-3 py-1.5 text-xs text-code-mut">
          <span>bash · /project</span>
          {onReset && (
            <button type="button" onClick={onReset} className="inline-flex min-h-6 items-center gap-1 rounded px-1 text-code-mut hover:text-code-t focus-visible:outline-2 focus-visible:outline-pri">
              <RotateCcw className="size-3" aria-hidden="true" />
              <span dir="rtl">אפס</span>
            </button>
          )}
        </div>
        <div ref={out} role="log" aria-label="פלט הטרמינל" aria-live="polite" tabIndex={0} className="max-h-80 min-h-40 overflow-auto px-3 py-2 font-mono text-sm leading-relaxed">
          {lab.setupError && <p className="m-0 text-bad">Scenario setup failed: {lab.setupError}</p>}
          {lab.entries.length === 0 && !lab.setupError && <p className="m-0 text-code-mut">Type a command and press Enter. Try: git status</p>}
          {lab.entries.map((e, i) => (
            <div key={i} className="mb-1.5">
              <div className="whitespace-pre-wrap break-words">
                <span className="text-code-mut">$ </span>
                <span className="font-semibold">{e.cmd}</span>
              </div>
              {e.out && <pre className={cn('m-0 whitespace-pre-wrap break-words font-mono text-sm', e.ok ? 'text-code-t' : 'text-bad')}>{e.out}</pre>}
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex items-center gap-2 border-t border-code-line px-3 py-2"
        >
          <label htmlFor={id} className="shrink-0 font-mono text-sm text-code-mut">
            {prompt}$
          </label>
          <input
            id={id}
            ref={input}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKey}
            disabled={disabled || Boolean(lab.setupError)}
            autoComplete="off"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="send"
            placeholder="git status"
            className="min-h-touch min-w-0 flex-1 bg-transparent font-mono text-base text-code-t placeholder:text-code-mut focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pri lg:min-h-ctl lg:text-sm"
          />
          <button
            type="submit"
            aria-label="הרץ פקודה"
            disabled={disabled || !text.trim()}
            className="inline-flex size-touch shrink-0 items-center justify-center rounded-md bg-pri text-on-pri disabled:opacity-40 lg:size-ctl"
          >
            <Play className="size-4" aria-hidden="true" />
          </button>
        </form>
      </div>
      {quick.length > 0 && (
        <div role="group" aria-label="פקודות מהירות" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]" dir="ltr">
          {quick.map((q) => (
            <button
              key={q}
              type="button"
              disabled={disabled}
              onClick={() => {
                setText(q);
                input.current?.focus();
              }}
              className="min-h-touch shrink-0 rounded-full border border-bd bg-s1 px-3 font-mono text-xs text-t2 hover:text-t1 focus-visible:outline-2 focus-visible:outline-pri lg:min-h-ctl-sm"
            >
              {q}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export function ResetButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="secondary" size="sm" onClick={onClick} icon={<RotateCcw className="size-3.5" aria-hidden="true" />}>
      התחל מחדש
    </Button>
  );
}
