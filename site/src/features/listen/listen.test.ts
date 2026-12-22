import { afterEach, describe, expect, it, vi } from 'vitest';
import { Player } from './player';
import { blocks, lessonPieces, sentences, SKIPPED_CODE, SKIPPED_TABLE } from './text';

describe('what is read aloud', () => {
  it('reads text and replaces code and tables with one sentence', () => {
    expect(blocks('<p>שלום <code>merge</code> לכולם.</p><pre><code>SELECT 1</code></pre><pre>x</pre><table><tr><td>1</td></tr></table><ul><li>אחת</li></ul>')).toEqual([
      'שלום merge לכולם.',
      SKIPPED_CODE,
      SKIPPED_TABLE,
      'אחת',
    ]);
  });

  it('picks a voice by the language of each piece and keeps pieces short', () => {
    const pieces = lessonPieces([{ heading: 'פתיחה', html: '<p>זו פסקה. Medallion architecture.</p>' }]);
    expect(pieces.map((p) => p.lang)).toEqual(['he', 'he', 'en']);
    expect(sentences('מילה '.repeat(100)).every((s) => s.length <= 181)).toBe(true);
  });
});

describe('player', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('pauses, resumes the same sentence and jumps to the next part', () => {
    const said: Array<{ text: string; onend?: () => void }> = [];
    vi.stubGlobal(
      'SpeechSynthesisUtterance',
      class {
        constructor(public text: string) {}
      },
    );
    vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => [], speak: (u: { text: string; onend?: () => void }) => said.push(u) });
    const player = new Player([
      { text: 'a', lang: 'en', part: 0 },
      { text: 'b', lang: 'en', part: 0 },
      { text: 'c', lang: 'en', part: 1 },
    ]);
    player.startAt(1);
    expect(player.get().at).toBe(2);
    player.startAt(0);
    player.play();
    said.at(-1)!.onend!();
    player.pause();
    said.at(-1)!.onend!(); // the cancelled sentence reports its end: ignored
    player.play();
    expect(said.map((u) => u.text)).toEqual(['a', 'b', 'b']);
    player.nextPart();
    expect(said.at(-1)!.text).toBe('c');
    player.nextPart();
    expect(player.get()).toMatchObject({ playing: false, at: 0 });
  });
});
