import { useEffect, useState } from 'react';
import { Volume2 } from 'lucide-react';
import { cn } from '@/ui/cn';
import { canPronounce, pickVoice, pronounce, stopPronouncing, useVoices, type SpeakLang } from './pronounce';
import type { GlossaryTerm } from './types';

const HAS_HEBREW = /[\u0590-\u05FF]/;

const LABEL: Record<SpeakLang, string> = { en: 'הגייה באנגלית', he: 'הגייה בעברית' };
const CAPTION: Record<SpeakLang, string> = { en: 'EN', he: 'עב' };
const WIDE: Record<SpeakLang, string> = { en: 'English', he: 'עברית' };

/**
 * Two small play buttons for a term: its English name and its Hebrew name, read by the browser's speech engine (free, offline-capable,
 * no key). When the device has no Hebrew voice the button still tries, and a short note says how to get one. Nothing is drawn in a
 * browser without speech synthesis.
 */
export function PronounceButtons({ term, className, wide }: { term: Pick<GlossaryTerm, 'en' | 'he' | 'id'>; className?: string; wide?: boolean }) {
  const voices = useVoices();
  const [playing, setPlaying] = useState<SpeakLang | null>(null);
  const [note, setNote] = useState('');
  useEffect(() => () => stopPronouncing(), [term.id]);
  if (!canPronounce()) return null;

  const play = (lang: SpeakLang) => {
    const text = lang === 'en' ? term.en : term.he;
    const voice = pickVoice(voices, lang);
    // a voice list that is still empty (some phones fill it on first use) is not proof that there is none
    setNote(lang === 'he' && voices.length > 0 && !voice ? 'אין במכשיר קול בעברית. אפשר להוסיף אחד בהגדרות הדיבור של המערכת.' : '');
    setPlaying(lang);
    pronounce(text, lang, voice, () => setPlaying((p) => (p === lang ? null : p)));
  };
  const items: SpeakLang[] = ['en', ...(HAS_HEBREW.test(term.he) ? (['he'] as const) : [])];
  return (
    <span className={cn('inline-flex flex-wrap items-center gap-1', className)}>
      {items.map((lang) => (
        <button
          key={lang}
          type="button"
          lang="he"
          // the accessible name must contain the visible caption (WCAG 2.5.3, axe label-content-name-mismatch)
          aria-label={`${(wide ? WIDE : CAPTION)[lang]} ${LABEL[lang]}: ${lang === 'en' ? term.en : term.he}`}
          title={LABEL[lang]}
          aria-pressed={playing === lang}
          onClick={() => play(lang)}
          className={cn(
            'motion-state inline-flex h-8 shrink-0 items-center gap-1 rounded-sm border-0 px-2 text-xs font-semibold transition-colors',
            playing === lang ? 'bg-pri-s text-pri-ink' : 'bg-transparent text-t2 hover:bg-fill-2 hover:text-t1',
            wide && 'h-touch flex-1 justify-center gap-2 rounded-md bg-pri-s text-md text-pri-ink',
            wide && playing === lang && 'ring-2 ring-inset ring-pri',
          )}
        >
          <Volume2 aria-hidden="true" className="size-4" />
          <span aria-hidden="true">{(wide ? WIDE : CAPTION)[lang]}</span>
        </button>
      ))}
      {note && (
        <span role="status" className="basis-full text-xs text-t2">
          {note}
        </span>
      )}
    </span>
  );
}
