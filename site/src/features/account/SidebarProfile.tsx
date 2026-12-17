import { LogIn } from 'lucide-react';
import { AppLink, Avatar } from '@/ui';
import { avatarUrl } from '@/platform/profile';
import { useAuth } from '@/platform/auth/store';

/** The profile block at the bottom of the desktop sidebar: who is signed in and a link to the profile, or a sign-in link. */
export default function SidebarProfile({ collapsed = false }: { collapsed?: boolean }) {
  const auth = useAuth();
  if (auth.status === 'loading') return <div aria-hidden="true" className="h-11" />;
  if (auth.status !== 'authed') {
    if (collapsed)
      return (
        <AppLink to="/login" aria-label="התחברות או הרשמה" className="grid size-10 place-items-center rounded-full text-pri-ink hover:bg-fill-2">
          <LogIn className="size-5" aria-hidden="true" />
        </AppLink>
      );
    return (
      <AppLink to="/login" className="motion-state flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-base font-semibold text-pri-ink no-underline hover:bg-fill-2">
        <LogIn className="size-4.5" aria-hidden="true" />
        התחברות או הרשמה
      </AppLink>
    );
  }
  const name = auth.profile?.display_name || auth.profile?.username || '';
  if (collapsed)
    return (
      <AppLink to="/me" aria-label={`הפרופיל של ${name}`} className="rounded-full no-underline">
        <Avatar name={name} src={avatarUrl(auth.profile?.avatar_path)} size="md" />
      </AppLink>
    );
  return (
    <AppLink to="/me" className="motion-state flex items-center gap-2.5 rounded-sm px-1.5 py-1.5 text-t1 no-underline transition-colors hover:bg-fill-2">
      <Avatar name={name} src={avatarUrl(auth.profile?.avatar_path)} size="md" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{name}</span>
        {auth.profile?.username && <span className="block truncate text-xs text-t2 [direction:ltr] text-start">@{auth.profile.username}</span>}
      </span>
    </AppLink>
  );
}
