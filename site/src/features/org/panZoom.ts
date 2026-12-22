// The arithmetic of the org chart's zoom (T1, 0.13.0). No DOM here, so it is unit tested; usePanZoom.ts wires it up.

export const ZOOM_MIN = 0.25;
export const ZOOM_MAX = 2;
const STEP = 1.15;
/** a press has to travel this far (px) before it is a drag and not a click */
export const DRAG_SLOP = 5;

export const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/** one press of plus (1) or minus (-1) */
export const stepZoom = (z: number, dir: 1 | -1) => clampZoom(dir > 0 ? z * STEP : z / STEP);

/** One wheel event. A mouse notch (about 100px) is one step; a trackpad pinch sends small deltas, so it counts for more. */
export function wheelZoom(z: number, deltaPx: number, pinch: boolean) {
  const d = Math.max(-100, Math.min(100, deltaPx));
  return clampZoom(z * Math.exp(-d * (pinch ? 0.01 : Math.log(STEP) / 100)));
}

/** a box at least this wide (a big monitor) may show a small chart larger than real size */
export const GROW_FROM = 1400;
const GROW_MAX = 1.6;

/**
 * The first view: shrink to the box's width while the cards stay readable (not below `min`), else real size.
 * With the box's height, a chart that leaves most of a big screen empty is enlarged until one side is full.
 */
export function autoZoom(boxW: number, w: number, min: number, boxH = 0, h = 0) {
  if (w <= 0 || boxW <= 0) return 1;
  const fit = boxW / w;
  if (boxW >= GROW_FROM && boxH > 0 && h > 0 && fit > 1) return Math.max(1, Math.min(GROW_MAX, fit, boxH / h));
  return fit < 1 && fit >= min ? fit : 1;
}

/** "Fit to screen": the whole chart, never enlarged. */
export function fitZoom(boxW: number, boxH: number, w: number, h: number) {
  if (w <= 0 || h <= 0 || boxW <= 0 || boxH <= 0) return 1;
  return clampZoom(Math.min(1, boxW / w, boxH / h));
}

/**
 * How far to scroll (on one axis) so the chart point that was under `pointer` is there again.
 * `point` is in unscaled chart pixels, `edge` is the screen position of the chart's left (or top) side after the zoom.
 * Scroll offsets grow to the right and down in RTL too, so the same sum works for both directions.
 */
export const anchorShift = (edge: number, point: number, zoom: number, pointer: number) => edge + point * zoom - pointer;
