import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Accessibility, ChartNoAxesColumn, Keyboard, LogIn, LogOut, Monitor, Moon, Settings, Sun, UserPlus, UserRound, Users } from 'lucide-react';
import { Avatar, IconButton, Menu, cn, useDevice, type MenuEntry } from '@/ui';
import { avatarUrl, loadRoleTarget } from '@/platform/profile';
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
  const [target, setTarget] = useState<string | null>(null);

  useEffect(() => {
    const h = () => setPanel(true);
    window.addEventListener(openPrefsEvent, h);
    return () => window.removeEventListener(openPrefsEvent, h);
  }, []);

  const authed = auth.status === 'authed';
  const userId = auth.userId;
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void loadRoleTarget(userId).then((t) => live && setTarget(t));
    return () => {
      live = false;
    };
  }, [userId]);
  const name = auth.profile?.display_name || auth.profile?.username || '';

  const display: MenuEntry[] = [
    {
      type: 'choice',
      label: 'ערכת נושא',
      value: theme,
      onChange: (v) => setPref('theme', v as 'light' | 'dark' | 'system'),
      options: [
        { value: 'light', label: 'יום', icon: <Sun aria-hidden="true" /> },
        { value: 'dark', label: 'לילה', icon: <Moon aria-hidden="true" /> },
        { value: 'system', label: 'לפי המכשיר', icon: <Monitor aria-hidden="true" /> },
      ],
    },
    { type: 'item', label: 'נראות ונגישות', icon: <Accessibility className="size-4" />, shortcut: device === 'desktop' ? 'Alt+Shift+A' : undefined, onSelect: openPrefs },
    { type: 'item', label: 'קיצורי מקלדת', icon: <Keyboard className="size-4" />, shortcut: device === 'desktop' ? '?' : undefined, onSelect: openShortcuts },
  ];

  const entries: MenuEntry[] = authed
    ? [
        { type: 'item', label: 'הפרופיל שלי', icon: <UserRound className="size-4" />, onSelect: () => navigate('/me') },
        { type: 'item', label: 'ההתקדמות שלי', icon: <ChartNoAxesColumn className="size-4" />, onSelect: () => navigate('/progress') },
        { type: 'item', label: 'חברים', icon: <Users className="size-4" />, onSelect: () => navigate('/friends') },
        { type: 'item', label: 'הגדרות', icon: <Settings className="size-4" />, onSelect: () => navigate('/me/settings') },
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
    <div className={cn('flex gap-3 px-2.5 pt-2 pb-2.5', device === 'phone' ? 'flex-col items-center text-center' : 'items-center')}>
      <Avatar name={name} src={avatarUrl(auth.profile?.avatar_path)} size="lg" />
      <div className="min-w-0">
        <p className={cn('m-0 flex min-w-0 items-baseline gap-2 text-base font-semibold text-t1', device === 'phone' && 'flex-col items-center gap-1')}>
          <span className="truncate">{name}</span>
          {auth.profile?.username && <span className="shrink-0 text-xs font-normal text-t2 [direction:ltr]">@{auth.profile.username}</span>}
        </p>
        {target && <p className="m-0 truncate text-xs text-t2">בדרך ל-<span className="[direction:ltr] [unicode-bidi:isolate]">{target}</span></p>}
      </div>
    </div>
  ) : undefined;

  return (
    <>
      <Menu
        label="החשבון שלי"
        sheetFrom={0}
        align="end"
        arrow
        header={header}
        entries={entries}
        trigger={
          <IconButton label={authed ? `החשבון של ${name}` : 'התחברות והגדרות'} variant="secondary" className="rounded-full p-0 hover-pop">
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
