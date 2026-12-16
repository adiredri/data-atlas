import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Accessibility, ChartNoAxesColumn, CircleHelp, Keyboard, LogIn, LogOut, Settings, UserPlus, UserRound, Users } from 'lucide-react';
import { Avatar, IconButton, Menu, useDevice, type MenuEntry } from '@/ui';
import { avatarUrl } from '@/platform/profile';
import { logout, useAuth } from '@/platform/auth/store';
import { usePendingCount } from '@/platform/progress/store';
import { Dialog } from '@/features/prefs/Dialog';
import { openPrefs, openPrefsEvent, openShortcuts } from '@/features/prefs/events';
import { PrefsForm } from '@/features/prefs/PrefsForm';
import { setPref, usePrefs } from '@/features/prefs/store';

/**
 * The top-bar account slot: one round avatar that opens a menu with the profile, settings and the display choices
 * (theme, accessibility panel, keyboard shortcuts). Visitors get the same menu with sign-in instead of the profile.
 * It also mounts the accessibility panel, so the panel opens from the menu and from Alt+Shift+A.
 */
export default function AccountMenu() {
  const navigate = useNavigate();
  const device = useDevice();
  const auth = useAuth();
  const pending = usePendingCount();
  const { theme } = usePrefs();
  const [panel, setPanel] = useState(false);

  useEffect(() => {
    const h = () => setPanel(true);
    window.addEventListener(openPrefsEvent, h);
    return () => window.removeEventListener(openPrefsEvent, h);
  }, []);

  const authed = auth.status === 'authed';
  const name = auth.profile?.display_name || auth.profile?.username || '';

  const display: MenuEntry[] = [
    { type: 'label', label: 'ערכת נושא' },
    { type: 'item', label: 'יום', checked: theme === 'light', onSelect: () => setPref('theme', 'light') },
    { type: 'item', label: 'לילה', checked: theme === 'dark', onSelect: () => setPref('theme', 'dark') },
    { type: 'item', label: 'לפי המכשיר', checked: theme === 'system', onSelect: () => setPref('theme', 'system') },
    { type: 'separator' },
    { type: 'item', label: 'נראות ונגישות', icon: <Accessibility className="size-4" />, shortcut: device === 'desktop' ? 'Alt+Shift+A' : undefined, onSelect: openPrefs },
    { type: 'item', label: 'מדריך לאתר', icon: <CircleHelp className="size-4" />, onSelect: () => navigate('/guide') },
    { type: 'item', label: 'קיצורי מקלדת', icon: <Keyboard className="size-4" />, shortcut: device === 'desktop' ? '?' : undefined, onSelect: openShortcuts },
  ];

  const entries: MenuEntry[] = authed
    ? [
        { type: 'item', label: 'הפרופיל שלי', icon: <UserRound className="size-4" />, onSelect: () => navigate('/me') },
        { type: 'item', label: 'ההתקדמות שלי', icon: <ChartNoAxesColumn className="size-4" />, onSelect: () => navigate('/progress') },
        { type: 'item', label: 'חברים', icon: <Users className="size-4" />, onSelect: () => navigate('/friends') },
        { type: 'item', label: 'הגדרות אישיות', icon: <Settings className="size-4" />, onSelect: () => navigate('/me/appearance') },
        ...(pending ? [{ type: 'item' as const, label: `${pending} פעולות ממתינות לסנכרון`, onSelect: () => navigate('/me') }] : []),
        { type: 'separator' },
        ...display,
        { type: 'separator' },
        { type: 'item', label: 'התנתקות', danger: true, icon: <LogOut className="size-4" />, onSelect: () => void logout().then(() => navigate('/')) },
      ]
    : [
        { type: 'item', label: 'התחברות', icon: <LogIn className="size-4" />, onSelect: () => navigate('/login') },
        { type: 'item', label: 'הרשמה', icon: <UserPlus className="size-4" />, onSelect: () => navigate('/signup') },
        { type: 'separator' },
        ...display,
      ];

  const header = authed ? (
    <div className="flex items-center gap-3 px-2.5 pt-2 pb-2.5">
      <Avatar name={name} src={avatarUrl(auth.profile?.avatar_path)} size="lg" />
      <div className="min-w-0">
        <p className="m-0 truncate text-base font-semibold text-t1">{name}</p>
        {auth.profile?.username && <p className="m-0 truncate text-xs text-t2 [direction:ltr] text-start">@{auth.profile.username}</p>}
      </div>
    </div>
  ) : undefined;

  return (
    <>
      <Menu
        label="החשבון שלי"
        align="end"
        header={header}
        entries={entries}
        trigger={
          <IconButton label={authed ? `החשבון של ${name}` : 'התחברות והגדרות'} variant="quiet" className="rounded-full p-0">
            {authed ? <Avatar name={name} src={avatarUrl(auth.profile?.avatar_path)} size="md" /> : <UserRound />}
          </IconButton>
        }
      />
      <Dialog open={panel} onOpenChange={setPanel} title="נראות ונגישות" description="התאם את האתר לעיניים ולמכשיר שלך">
        <PrefsForm onNavigate={() => setPanel(false)} />
      </Dialog>
    </>
  );
}
