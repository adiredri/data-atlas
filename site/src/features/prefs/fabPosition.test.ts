import { describe, expect, it } from 'vitest';
import { defaultFabPos, nudgeFab, parseFabPos, placeFab, snapFab, type FabBounds } from './fabPosition';

const B: FabBounds = { left: 10, top: 70, right: 1010, bottom: 770 }; // a 1000 x 700 box
const S = 40;

describe('floating button position', () => {
  it('defaults to the bottom-left corner in Hebrew and the bottom-right in English', () => {
    expect(defaultFabPos(true)).toEqual({ edge: 'left', t: 1 });
    expect(defaultFabPos(false)).toEqual({ edge: 'right', t: 1 });
    expect(placeFab(defaultFabPos(true), S, B)).toEqual({ x: 10, y: 730 });
    expect(placeFab(defaultFabPos(false), S, B)).toEqual({ x: 970, y: 730 });
  });

  it('snaps to the nearest edge and keeps how far along it was dropped', () => {
    expect(snapFab(30, 400, S, B)).toEqual({ edge: 'left', t: (400 - 70) / 660 });
    expect(snapFab(900, 300, S, B)).toEqual({ edge: 'right', t: (300 - 70) / 660 });
    expect(snapFab(500, 80, S, B)).toEqual({ edge: 'top', t: (500 - 10) / 960 });
    expect(snapFab(500, 700, S, B)).toEqual({ edge: 'bottom', t: (500 - 10) / 960 });
  });

  it('never leaves the box, even when dropped outside it', () => {
    const p = snapFab(-500, 5000, S, B);
    const { x, y } = placeFab(p, S, B);
    expect(x).toBeGreaterThanOrEqual(B.left);
    expect(y).toBeLessThanOrEqual(B.bottom - S);
  });

  it('survives a box smaller than the button', () => {
    const tiny: FabBounds = { left: 0, top: 0, right: 20, bottom: 20 };
    expect(placeFab({ edge: 'left', t: 0.5 }, S, tiny)).toEqual({ x: 0, y: 0 });
    expect(snapFab(5, 5, S, tiny).t).toBe(1);
  });

  it('arrows slide along the edge, jump across, and do nothing away from the screen', () => {
    const left = { edge: 'left', t: 1 } as const;
    expect(nudgeFab(left, 'ArrowUp', 66, S, B)).toEqual({ edge: 'left', t: 0.9 });
    expect(nudgeFab(left, 'ArrowDown', 66, S, B)).toEqual(left);
    expect(nudgeFab(left, 'ArrowLeft', 16, S, B)).toEqual(left);
    expect(nudgeFab(left, 'ArrowRight', 16, S, B)).toEqual({ edge: 'right', t: 1 });
    expect(nudgeFab({ edge: 'right', t: 0.2 }, 'ArrowLeft', 16, S, B)).toEqual({ edge: 'left', t: 0.2 });
    expect(nudgeFab({ edge: 'top', t: 0.5 }, 'ArrowDown', 16, S, B)).toEqual({ edge: 'bottom', t: 0.5 });
    expect(nudgeFab({ edge: 'bottom', t: 0.5 }, 'ArrowRight', 96, S, B)).toEqual({ edge: 'bottom', t: 0.6 });
  });

  it('ignores a broken stored value', () => {
    expect(parseFabPos(null)).toBeNull();
    expect(parseFabPos('nope')).toBeNull();
    expect(parseFabPos('{"edge":"middle","t":1}')).toBeNull();
    expect(parseFabPos('{"edge":"top","t":7}')).toEqual({ edge: 'top', t: 1 });
  });
});
