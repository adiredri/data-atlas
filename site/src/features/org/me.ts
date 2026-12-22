// The CEO on the org map is whoever is signed in (the one person marked `learner` in course/org/people.yaml).
import type { AuthState } from '@/platform/auth/store';
import { avatarUrl } from '@/platform/profile';
import type { OrgData, Person } from './types';

/**
 * The org data as this visitor sees it: the learner's card carries their own name and uploaded photo instead of the
 * invented ones. Without a photo the avatar shows their initials, like the sidebar; a guest is "אורח".
 */
export function asMe(org: OrgData, auth: AuthState): OrgData {
  const name = auth.profile?.display_name || auth.profile?.username || (auth.status === 'anon' ? 'אורח' : 'אתם');
  const photo = avatarUrl(auth.profile?.avatar_path);
  const people = org.people.map((p): Person => {
    if (!p.learner) return p;
    const mine: Person = { ...p, name_he: name, ...(photo ? { photo } : {}) };
    delete mine.portrait;
    return mine;
  });
  return { ...org, people, personById: new Map(people.map((p) => [p.slug, p])) };
}
