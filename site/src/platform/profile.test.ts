import { describe, expect, it } from 'vitest';
import { ageFromBirthYear, avatarUrl, clampInt, linkError, parseBirthYear } from './profile';

const now = new Date('2026-12-16');
describe('profile helpers', () => {
  it('builds the public photo url only when there is a path', () => {
    expect(avatarUrl(null)).toBeNull();
    expect(avatarUrl('u1/1.webp')).toMatch(/\/storage\/v1\/object\/public\/avatars\/u1\/1\.webp$/);
  });
  it('computes age from the birth year', () => {
    expect(ageFromBirthYear(1990, now)).toBe(36);
    expect(ageFromBirthYear(null, now)).toBeNull();
  });
  it('validates the birth year', () => {
    expect(parseBirthYear('', now)).toEqual({ value: null, error: null });
    expect(parseBirthYear('1990', now).value).toBe(1990);
    expect(parseBirthYear('1800', now).error).toBeTruthy();
    expect(parseBirthYear('abc', now).error).toBeTruthy();
  });
  it('accepts only https links on the right host', () => {
    expect(linkError('', 'github.com')).toBeNull();
    expect(linkError('https://github.com/adiredri', 'github.com')).toBeNull();
    expect(linkError('http://github.com/x', 'github.com')).toBeTruthy();
    expect(linkError('https://evil.com/github.com', 'github.com')).toBeTruthy();
    expect(linkError('nonsense', 'linkedin.com')).toBeTruthy();
  });
  it('clamps integers', () => {
    expect(clampInt('999', 0, 60)).toBe(60);
    expect(clampInt('x', 0, 60)).toBe(0);
  });
});
