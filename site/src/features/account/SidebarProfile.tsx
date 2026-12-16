import { LogIn } from 'lucide-react';
import { AppLink, Avatar } from '@/ui';
import { avatarUrl } from '@/platform/profile';
import { useAuth } from '@/platform/auth/store';

/** The profile block at the bottom of the desktop sidebar: who is signed in and a link to the profile, or a sign-in link. */
export default function SidebarProfile() {
  const auth = useAuth();
  if (auth.status === 'loading') return <div aria-hidden="true" className="h-11" />;
  if (auth.status !== 'authed') {
    return (
      <AppLink to="/login" className="motion-press flex items-center gap-2.5 rounded-sm px-2.5 py-2 text-base font-semibold text-pri-ink no-underline hover:bg-s2">
        <LogIn className="size-4.5" aria-hidden="true" />
        התחברות או הרשמה
      </AppLink>
    );
  }
  const name = auth.profile?.display_name || auth.profile?.username || '';
  return (
    <AppLink to="/me" className="motion-press flex items-center gap-2.5 rounded-sm px-2 py-1.5 text-t1 no-underline hover:bg-s2">
      <Avatar name={name} src={avatarUrl(auth.profile?.avatar_path)} size="md" />
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="block text-xs text-t2">הפרופיל וההגדרות</span>
      </span>
    </AppLink>
  );
}
