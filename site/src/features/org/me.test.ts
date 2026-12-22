import { describe, expect, it } from 'vitest';
import { indexOrg } from './data';
import { asMe } from './me';
import type { OrgItem } from './types';

const person = (slug: string, extra = {}) => ({ id: `person:${slug}`, kind: 'person', slug, order: 0, name_he: slug, role: 'ceo', reports_to: null, bio_he: '', portrait: `${slug}.webp`, ...extra });
const org = indexOrg([person('adir', { learner: true }), person('noa')] as OrgItem[]);
const profile = { id: 'u1', username: 'dana7', display_name: 'דנה לוי', avatar: 'a01', avatar_path: 'u1/1.webp' };
const ceo = (o: typeof org) => o.personById.get('adir')!;

describe('asMe', () => {
  it('gives the CEO card the signed-in name and photo, and leaves everyone else alone', () => {
    const me = asMe(org, { status: 'authed', userId: 'u1', profile });
    expect(ceo(me).name_he).toBe('דנה לוי');
    expect(ceo(me).photo).toContain('/avatars/u1/1.webp');
    expect(ceo(me).portrait).toBeUndefined();
    expect(me.people.find((p) => p.slug === 'adir')).toBe(ceo(me));
    expect(me.personById.get('noa')).toBe(org.personById.get('noa'));
    expect(ceo(org).name_he).toBe('adir');
  });

  it('falls back to the username and initials without a display name or photo', () => {
    const me = asMe(org, { status: 'authed', userId: 'u1', profile: { ...profile, display_name: '', avatar_path: null } });
    expect(ceo(me).name_he).toBe('dana7');
    expect(ceo(me).photo).toBeUndefined();
    expect(ceo(me).portrait).toBeUndefined();
  });

  it('calls a guest "אורח", never by the invented name', () => {
    expect(ceo(asMe(org, { status: 'anon', userId: null, profile: null })).name_he).toBe('אורח');
  });
});
