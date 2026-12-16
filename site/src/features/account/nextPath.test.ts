import { describe, expect, it } from 'vitest';
import { nextPath } from './WelcomePage';

describe('nextPath', () => {
  it('keeps an internal page', () => expect(nextPath('/lesson/m05-l3')).toBe('/lesson/m05-l3'));
  it('falls back to the home page', () => {
    expect(nextPath(null)).toBe('/');
    expect(nextPath('https://evil.example/x')).toBe('/');
    expect(nextPath('//evil.example')).toBe('/');
    expect(nextPath('/welcome?next=/x')).toBe('/');
    expect(nextPath('/login')).toBe('/');
  });
});
