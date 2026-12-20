import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { pickVoice } from './pronounce';
import { PronounceButtons } from './PronounceButtons';

const voice = (lang: string, name = lang, localService = true) => ({ lang, name, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

describe('pickVoice', () => {
  it('prefers the exact region, then any voice of the language', () => {
    const vs = [voice('en-GB'), voice('en-US'), voice('he-IL')];
    expect(pickVoice(vs, 'en')?.lang).toBe('en-US');
    expect(pickVoice([voice('en-GB')], 'en')?.lang).toBe('en-GB');
    expect(pickVoice(vs, 'he')?.lang).toBe('he-IL');
  });
  it('knows the old Hebrew code and returns nothing when there is no voice', () => {
    expect(pickVoice([voice('iw_IL')], 'he')?.lang).toBe('iw_IL');
    expect(pickVoice([voice('en-US')], 'he')).toBeUndefined();
  });
});

describe('PronounceButtons', () => {
  const speak = vi.fn();
  const cancel = vi.fn();
  let voices: SpeechSynthesisVoice[] = [];
  beforeEach(() => {
    speak.mockClear();
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak, cancel, getVoices: () => voices } });
    (globalThis as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      lang = '';
      voice: unknown = null;
      rate = 1;
      constructor(public text: string) {}
    };
  });
  afterEach(() => {
    Reflect.deleteProperty(window, 'speechSynthesis');
    Reflect.deleteProperty(globalThis, 'SpeechSynthesisUtterance');
  });

  it('reads the English name in en-US and the Hebrew name in he-IL', () => {
    voices = [voice('en-US'), voice('he-IL')];
    render(<PronounceButtons term={{ id: 'orchestration', en: 'Orchestration', he: 'תזמור' }} />);
    fireEvent.click(screen.getByRole('button', { name: /EN הגייה באנגלית/ }));
    expect(speak.mock.calls[0]![0]).toMatchObject({ text: 'Orchestration', lang: 'en-US' });
    fireEvent.click(screen.getByRole('button', { name: /עב הגייה בעברית/ }));
    expect(speak.mock.calls[1]![0]).toMatchObject({ text: 'תזמור', lang: 'he-IL' });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('still tries Hebrew without a Hebrew voice, and says so', () => {
    voices = [voice('en-US')];
    render(<PronounceButtons term={{ id: 'x', en: 'X', he: 'איקס' }} />);
    fireEvent.click(screen.getByRole('button', { name: /עב הגייה בעברית/ }));
    expect(speak).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('status')).toHaveTextContent('אין במכשיר קול בעברית');
  });

  it('has no Hebrew button for a Latin-only Hebrew name, and nothing without speech support', () => {
    voices = [];
    const { unmount } = render(<PronounceButtons term={{ id: 'k', en: 'Kafka', he: 'Kafka' }} />);
    expect(screen.queryByRole('button', { name: /עב הגייה בעברית/ })).toBeNull();
    expect(screen.getByRole('button', { name: /EN הגייה באנגלית/ })).toBeInTheDocument();
    unmount();
    Reflect.deleteProperty(window, 'speechSynthesis');
    const { container } = render(<PronounceButtons term={{ id: 'k', en: 'Kafka', he: 'Kafka' }} />);
    expect(container).toBeEmptyDOMElement();
  });
});
