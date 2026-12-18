import { fireEvent, render, renderHook, screen, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Splitter, useStoredSize } from './Splitter';

describe('Splitter', () => {
  beforeEach(() => {
    document.documentElement.dir = 'rtl';
  });
  afterEach(() => {
    document.documentElement.dir = '';
  });

  const setup = (orientation: 'columns' | 'rows', extra: Partial<Parameters<typeof Splitter>[0]> = {}) => {
    const onChange = vi.fn();
    const onReset = vi.fn();
    render(<Splitter orientation={orientation} label="גודל" min={10} max={50} getBase={() => 30} onChange={onChange} onReset={onReset} {...extra} />);
    return { sep: screen.getByRole('separator', { name: 'גודל' }), onChange, onReset };
  };

  it('is a focusable separator with the right orientation and limits', () => {
    const { sep } = setup('columns');
    expect(sep).toHaveAttribute('aria-orientation', 'vertical');
    expect(sep).toHaveAttribute('aria-valuemin', '10');
    expect(sep).toHaveAttribute('aria-valuemax', '50');
    expect(sep).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('separator', { name: 'גודל' })).toBe(sep);
  });

  it('grows the pane before it when a column bar moves toward the inline end (left in RTL)', () => {
    const { sep, onChange } = setup('columns');
    fireEvent.keyDown(sep, { key: 'ArrowLeft' });
    expect(onChange).toHaveBeenLastCalledWith(32);
    fireEvent.keyDown(sep, { key: 'ArrowRight', shiftKey: true });
    expect(onChange).toHaveBeenLastCalledWith(22);
  });

  it('mirrors in a left-to-right page', () => {
    document.documentElement.dir = 'ltr';
    const { sep, onChange } = setup('columns');
    fireEvent.keyDown(sep, { key: 'ArrowRight' });
    expect(onChange).toHaveBeenLastCalledWith(32);
  });

  it('row bars use the up and down arrows and never leave their limits', () => {
    const { sep, onChange } = setup('rows');
    fireEvent.keyDown(sep, { key: 'ArrowDown' });
    expect(onChange).toHaveBeenLastCalledWith(32);
    fireEvent.keyDown(sep, { key: 'Home' });
    expect(onChange).toHaveBeenLastCalledWith(10);
    fireEvent.keyDown(sep, { key: 'End' });
    expect(onChange).toHaveBeenLastCalledWith(50);
  });

  it('resets on Enter and on a double click', () => {
    const { sep, onReset } = setup('rows');
    fireEvent.keyDown(sep, { key: 'Enter' });
    fireEvent.doubleClick(sep);
    expect(onReset).toHaveBeenCalledTimes(2);
  });

  it('drags: a row bar follows the pointer in rem, clamped', () => {
    const { sep, onChange } = setup('rows');
    sep.setPointerCapture = vi.fn();
    fireEvent.pointerDown(sep, { button: 0, clientY: 100, pointerId: 1 });
    // jsdom has no layout: the root font is 16px, so 32px is 2rem
    fireEvent.pointerMove(sep, { clientY: 132, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(32);
    fireEvent.pointerMove(sep, { clientY: 100 + 16 * 100, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(50);
    fireEvent.pointerUp(sep, { pointerId: 1 });
    onChange.mockClear();
    fireEvent.pointerMove(sep, { clientY: 200, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('drags a column bar the opposite way in RTL', () => {
    const { sep, onChange } = setup('columns');
    sep.setPointerCapture = vi.fn();
    fireEvent.pointerDown(sep, { button: 0, clientX: 500, pointerId: 1 });
    fireEvent.pointerMove(sep, { clientX: 468, pointerId: 1 });
    expect(onChange).toHaveBeenLastCalledWith(32);
  });
});

describe('useStoredSize', () => {
  beforeEach(() => localStorage.clear());

  it('starts empty, stores a clamped value and forgets it on null', () => {
    const { result } = renderHook(() => useStoredSize('k', 10, 50));
    expect(result.current[0]).toBeNull();
    act(() => result.current[1](33.33));
    expect(result.current[0]).toBe(33.33);
    expect(localStorage.getItem('k')).toBe('33.3');
    act(() => result.current[1](null));
    expect(result.current[0]).toBeNull();
    expect(localStorage.getItem('k')).toBeNull();
  });

  it('reads what an earlier visit stored, kept inside the limits', () => {
    localStorage.setItem('k', '999');
    const { result } = renderHook(() => useStoredSize('k', 10, 50));
    expect(result.current[0]).toBe(50);
    localStorage.setItem('k', 'abc');
    expect(renderHook(() => useStoredSize('k', 10, 50)).result.current[0]).toBeNull();
  });
});
