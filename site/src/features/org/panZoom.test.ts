import { describe, expect, it } from 'vitest';
import { ZOOM_MAX, ZOOM_MIN, anchorShift, autoZoom, fitZoom, stepZoom, wheelZoom } from './panZoom';

describe('org chart zoom math', () => {
  it('steps by about 15% inside 25% to 200%', () => {
    expect(stepZoom(1, 1)).toBeCloseTo(1.15);
    expect(stepZoom(1, -1)).toBeCloseTo(1 / 1.15);
    expect(stepZoom(1.9, 1)).toBe(ZOOM_MAX);
    expect(stepZoom(0.26, -1)).toBe(ZOOM_MIN);
  });

  it('treats a mouse notch as one step and caps a large delta', () => {
    expect(wheelZoom(1, -100, false)).toBeCloseTo(1.15);
    expect(wheelZoom(1, 100, false)).toBeCloseTo(1 / 1.15);
    expect(wheelZoom(1, -4000, false)).toBeCloseTo(1.15);
    expect(wheelZoom(1, -5, true)).toBeCloseTo(Math.exp(0.05));
  });

  it('opens fitted to the width only while the cards stay readable', () => {
    expect(autoZoom(800, 1000, 0.6)).toBe(0.8);
    expect(autoZoom(800, 2000, 0.6)).toBe(1);
    expect(autoZoom(800, 400, 0.6)).toBe(1);
  });

  it('enlarges a small chart only on a big screen, until one side is full', () => {
    expect(autoZoom(2000, 800, 0.6, 1000, 500)).toBe(1.6);
    expect(autoZoom(2000, 1600, 0.6, 1000, 500)).toBeCloseTo(1.25);
    expect(autoZoom(2000, 800, 0.6, 400, 500)).toBe(1);
    expect(autoZoom(1200, 400, 0.6, 1000, 300)).toBe(1);
    expect(autoZoom(2000, 800, 0.6)).toBe(1);
  });

  it('fits the whole chart to the screen without enlarging it', () => {
    expect(fitZoom(1000, 500, 2000, 500)).toBe(0.5);
    expect(fitZoom(1000, 250, 1000, 500)).toBe(0.5);
    expect(fitZoom(1000, 500, 200, 100)).toBe(1);
    expect(fitZoom(100, 100, 5000, 5000)).toBe(ZOOM_MIN);
  });

  it('keeps the point under the pointer where it was', () => {
    // chart left edge at 100, point 200px in (at zoom 1) under a pointer at 300; after zoom 2 the edge stayed at 100
    expect(anchorShift(100, 200, 2, 300)).toBe(200);
  });
});
