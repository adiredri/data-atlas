import { useEffect, useState } from 'react';

/**
 * Free pronunciation of a term name, with the browser's own speech engine (Web Speech API, `speechSynthesis`): no server, no key, no cost.
 * English uses an en-US voice (any English one as a fallback); Hebrew uses a he-IL voice. A device may have no Hebrew voice (some
 * desktops): then `voiceFor` returns undefined, the caller says so, and the browser is still asked to read the text in `he-IL`.
 */
export type SpeakLang = 'en' | 'he';

const LANG_TAG: Record<SpeakLang, string> = { en: 'en-US', he: 'he-IL' };

export const canPronounce = (): boolean => typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

const norm = (lang: string): string => lang.toLowerCase().replace('_', '-');

/** The best installed voice of a language: the exact region first, then any voice of the language; `iw` is the old code of Hebrew. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], lang: SpeakLang): SpeechSynthesisVoice | undefined {
  const base = lang === 'he' ? ['he', 'iw'] : ['en'];
  const exact = LANG_TAG[lang].toLowerCase();
  const of = voices.filter((v) => base.includes(norm(v.lang).split('-')[0]!));
  return of.find((v) => norm(v.lang) === exact) ?? of.find((v) => v.localService) ?? of[0];
}

/** The installed voices; they load late in some browsers, so this follows `voiceschanged`. */
export function useVoices(): readonly SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState<readonly SpeechSynthesisVoice[]>(() => (canPronounce() ? window.speechSynthesis.getVoices() : []));
  useEffect(() => {
    if (!canPronounce()) return;
    const synth = window.speechSynthesis;
    const read = () => setVoices(synth.getVoices());
    read();
    synth.addEventListener?.('voiceschanged', read);
    return () => synth.removeEventListener?.('voiceschanged', read);
  }, []);
  return voices;
}

/** Reads `text` aloud and stops whatever was being read. Returns false when the browser cannot speak at all. */
export function pronounce(text: string, lang: SpeakLang, voice?: SpeechSynthesisVoice, onEnd?: () => void): boolean {
  if (!canPronounce() || text.trim() === '') return false;
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.lang || LANG_TAG[lang];
  if (voice) u.voice = voice;
  u.rate = 0.85;
  if (onEnd) {
    u.onend = onEnd;
    u.onerror = onEnd;
  }
  synth.speak(u);
  return true;
}

export const stopPronouncing = (): void => {
  if (canPronounce()) window.speechSynthesis.cancel();
};
