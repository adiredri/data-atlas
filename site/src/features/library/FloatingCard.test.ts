import { describe, expect, it } from 'vitest';
import { placeFloating } from './FloatingCard';

const view = { width: 1000, height: 700 };
const card = { width: 288, height: 120 };

describe('placeFloating', () => {
  it('goes above the anchor when there is room, centred on it', () => {
    const p = placeFloating({ top: 400, bottom: 416, left: 480, right: 520 }, card, view);
    expect(p.below).toBe(false);
    expect(p.top).toBe(400 - 10 - 120);
    expect(p.left).toBe(500 - 144);
    expect(p.arrow).toBe(144);
  });

  it('flips under the anchor when the space above is too small (the link sits right under the filter bar)', () => {
    const p = placeFloating({ top: 90, bottom: 106, left: 480, right: 520 }, card, view);
    expect(p.below).toBe(true);
    expect(p.top).toBe(106 + 10);
  });

  it('stays inside the window at both side edges and the arrow still points at the anchor', () => {
    const start = placeFloating({ top: 400, bottom: 416, left: 2, right: 30 }, card, view);
    expect(start.left).toBe(8);
    expect(start.arrow).toBe(14);
    const end = placeFloating({ top: 400, bottom: 416, left: 970, right: 998 }, card, view);
    expect(end.left + card.width).toBe(view.width - 8);
    expect(end.arrow).toBeGreaterThan(card.width - 40);
    expect(end.arrow).toBeLessThanOrEqual(card.width - 14);
  });

  it('uses the larger side and clamps into the window when neither side fits', () => {
    const p = placeFloating({ top: 60, bottom: 80, left: 400, right: 440 }, { width: 288, height: 650 }, view);
    expect(p.below).toBe(true);
    expect(p.top).toBe(view.height - 650 - 8);
  });
});
