import { pickVoice } from '@/features/library/pronounce';
import type { Piece } from './text';

export const SPEEDS = [0.8, 1, 1.25, 1.5] as const;

export interface PlayerState {
  playing: boolean;
  /** index of the piece being said, or where the next play starts */
  at: number;
  rate: number;
}

/**
 * Reads pieces one after another with the browser's speech engine. Pause stops the engine and remembers the sentence,
 * because `speechSynthesis.pause()` does not work on Android; play says that sentence again from its start.
 */
export class Player {
  private state: PlayerState = { playing: false, at: 0, rate: 1 };
  private listeners = new Set<() => void>();
  /** an utterance that was cancelled may still report its end: only the newest one counts */
  private turn = 0;

  constructor(private readonly pieces: readonly Piece[]) {}

  get = (): PlayerState => this.state;
  subscribe = (l: () => void): (() => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  private set(next: Partial<PlayerState>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((l) => l());
  }

  private say(at: number) {
    const synth = window.speechSynthesis;
    const turn = ++this.turn;
    synth.cancel();
    const piece = this.pieces[at];
    if (!piece) return this.set({ playing: false, at: 0 });
    this.set({ playing: true, at });
    const u = new SpeechSynthesisUtterance(piece.text);
    const voice = pickVoice(synth.getVoices(), piece.lang);
    u.lang = voice?.lang ?? (piece.lang === 'he' ? 'he-IL' : 'en-US');
    if (voice) u.voice = voice;
    u.rate = this.state.rate;
    u.onend = () => turn === this.turn && this.say(at + 1);
    u.onerror = () => turn === this.turn && this.set({ playing: false });
    synth.speak(u);
  }

  play = () => this.say(this.state.at);

  /** Moves to the start of a part, unless a reading is going on or it is already inside that part. */
  startAt = (part: number) => {
    if (this.state.playing || this.pieces[this.state.at]?.part === part) return;
    this.set({ at: Math.max(0, this.pieces.findIndex((p) => p.part === part)) });
  };

  pause = () => {
    this.turn++;
    window.speechSynthesis.cancel();
    this.set({ playing: false });
  };

  /** To the first sentence of the next part; after the last part it stops at the beginning. */
  nextPart = () => {
    const part = this.pieces[this.state.at]?.part ?? 0;
    const next = this.pieces.findIndex((p) => p.part > part);
    if (this.state.playing) return this.say(next < 0 ? this.pieces.length : next);
    this.set({ at: Math.max(0, next) });
  };

  setRate = (rate: number) => {
    this.set({ rate });
    if (this.state.playing) this.say(this.state.at);
  };

  /** Silences only what this player started. */
  stop = () => {
    if (this.state.playing) this.pause();
  };
}
