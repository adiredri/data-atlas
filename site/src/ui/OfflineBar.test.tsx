import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { OfflineBar } from './OfflineBar';

const setOnline = (v: boolean) => {
  Object.defineProperty(window.navigator, 'onLine', { value: v, configurable: true });
  window.dispatchEvent(new Event(v ? 'online' : 'offline'));
};

describe('OfflineBar', () => {
  afterEach(() => setOnline(true));
  it('shows only while offline', () => {
    render(<OfflineBar />);
    expect(screen.queryByRole('status')).toBeNull();
    act(() => setOnline(false));
    expect(screen.getByRole('status').textContent).toContain('אין חיבור');
    act(() => setOnline(true));
    expect(screen.queryByRole('status')).toBeNull();
  });
});
