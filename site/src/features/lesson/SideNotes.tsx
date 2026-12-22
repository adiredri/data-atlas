import type { ReactNode } from 'react';
import { cn } from '@/ui';
import { Prose } from './Prose';

export type NoteKind = 'trap' | 'interview' | 'repo' | 'tip';
export interface Note {
  kind: NoteKind;
  html: string;
}

/** Takes the callouts out of a part's HTML, so a wide screen can set them beside the text instead of between the paragraphs. */
export function splitNotes(html: string): { rest: string; notes: Note[] } {
  const notes: Note[] = [];
  const rest = html.replace(/<aside class="callout callout-(trap|interview|repo|tip)"[^>]*>([\s\S]*?)<\/aside>/g, (_m, kind: NoteKind, inner: string) => {
    notes.push({ kind, html: inner.trim() });
    return '';
  });
  return { rest, notes };
}

const TITLE: Record<NoteKind, string> = { trap: 'מלכודת נפוצה', interview: 'בראיון', repo: 'בפרויקט שלנו', tip: 'טיפ' };
const EDGE: Record<NoteKind, string> = { trap: 'border-warn', interview: 'border-line-git', repo: 'border-line-core', tip: 'border-line-python' };

/** One note in the margin: a coloured edge, a bold name, a few lines. */
export function SideNote({ title, edge, children }: { title: string; edge: string; children: ReactNode }) {
  return (
    <aside aria-label={title} className={cn('grid min-w-0 gap-1 border-s-4 ps-4', edge)}>
      <b className="text-base">{title}</b>
      {children}
    </aside>
  );
}

export function SideNotes({ notes, children }: { notes: Note[]; children?: ReactNode }) {
  return (
    <div className="grid content-start gap-6">
      {notes.map((n, i) => (
        <SideNote key={i} title={TITLE[n.kind]} edge={EDGE[n.kind]}>
          <Prose html={n.html} className="side-note" />
        </SideNote>
      ))}
      {children}
    </div>
  );
}
