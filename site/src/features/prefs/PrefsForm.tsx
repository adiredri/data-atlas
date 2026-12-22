import { BookOpenText, Contrast, Eye, Link2, MessageSquareText, Monitor, Moon, Move, RotateCcw, Rows3, Sun, Type } from 'lucide-react';
import type { ReactNode } from 'react';
import { AppLink, Button, useDevice } from '@/ui';
import { Choice } from './Choice';
import { resetFabPos, useSavedFabPos } from './fabPosition';
import { isDefaultPrefs, type ThemeChoice } from './prefs';
import { TextSize } from './TextSize';
import { resetPrefs, setPref, usePrefs } from './store';
import { Toggle } from './Toggle';

const THEMES: Array<{ value: ThemeChoice; label: string; icon: ReactNode }> = [
  { value: 'system', label: 'לפי המכשיר', icon: <Monitor /> },
  { value: 'light', label: 'יום', icon: <Sun /> },
  { value: 'dark', label: 'לילה', icon: <Moon /> },
];

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-1.5">
      <h3 className="m-0 text-sm font-semibold text-t2">{title}</h3>
      {children}
    </section>
  );
}

/** All appearance and accessibility choices. Every change applies immediately and is saved on the device and the account. */
export function PrefsForm({ onNavigate, inPage = false }: { onNavigate?: () => void; /** on the profile and settings page itself the link to that page is left out */ inPage?: boolean }) {
  const p = usePrefs();
  const fabMoved = useSavedFabPos() !== null;
  const desktop = useDevice() === 'desktop';
  return (
    <div className="grid gap-5">
      <Group title="ערכת נושא">
        <Choice label="ערכת נושא" items={THEMES} value={p.theme} onValueChange={(v) => setPref('theme', v)} />
      </Group>

      <Group title="גודל טקסט">
        <TextSize value={p.textScale} onValueChange={(v) => setPref('textScale', v)} />
      </Group>

      <Group title="קריאות">
        <div className="grid divide-y divide-bd phone:rounded-lg phone:border phone:border-bd phone:bg-s1 phone:px-3">
          <Toggle icon={<Rows3 />} label="ריווח שורות ואותיות" hint="רווחים גדולים יותר בין שורות, מילים ואותיות" checked={p.spacing === 'wide'} onCheckedChange={(v) => setPref('spacing', v ? 'wide' : 'normal')} />
          <Toggle icon={<Type />} label="גופן קריא" hint="גופן המערכת של המכשיר במקום הגופן של האתר" checked={p.font === 'system'} onCheckedChange={(v) => setPref('font', v ? 'system' : 'site')} />
          <Toggle icon={<BookOpenText />} label="מצב קריאה לשיעור" hint="עמודה צרה, בלי סרגלי ניווט, בעמודי שיעור" checked={p.reading} onCheckedChange={(v) => setPref('reading', v)} />
          <Toggle icon={<MessageSquareText />} label="הסבר מונחים בריחוף" hint="כשהעכבר נח על מונח מהמילון, בכל מקום באתר, נפתח כרטיס קצר" checked={p.termHover} onCheckedChange={(v) => setPref('termHover', v)} />
        </div>
      </Group>

      <Group title="ראייה ותנועה">
        <div className="grid divide-y divide-bd phone:rounded-lg phone:border phone:border-bd phone:bg-s1 phone:px-3">
          <Toggle icon={<Contrast />} label="ניגודיות גבוהה" hint="צבעים חדים וקווי מסגרת ברורים" checked={p.contrast === 'high'} onCheckedChange={(v) => setPref('contrast', v ? 'high' : 'normal')} />
          <Toggle icon={<Eye />} label="מצב לעיוורי צבעים" hint="סטטוסים גם עם סמל וצורה, ולא רק בצבע" checked={p.colorblind} onCheckedChange={(v) => setPref('colorblind', v)} />
          <Toggle icon={<Move />} label="הפחתת תנועה" hint="בלי אנימציות, גם אם המכשיר לא מבקש זאת" checked={p.motion === 'reduce'} onCheckedChange={(v) => setPref('motion', v ? 'reduce' : 'system')} />
          <Toggle icon={<Link2 />} label="הדגשת קישורים וטבעת פוקוס עבה" hint="קישורים עם קו תחתון, והמקום בו אתה נמצא במקלדת בולט" checked={p.links === 'strong'} onCheckedChange={(v) => setPref('links', v ? 'strong' : 'normal')} />
        </div>
      </Group>

      {desktop && (
        <Group title="הכפתור הצף">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="m-0 min-w-0 flex-1 text-sm text-t2">«חסר לי כאן» נגרר לכל קצה מסך (או עם מקשי החיצים כשהוא בפוקוס) והמיקום נשמר במכשיר הזה.</p>
            <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={resetFabPos} disabled={!fabMoved}>
              איפוס מיקום
            </Button>
          </div>
        </Group>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" icon={<RotateCcw className="size-4" />} onClick={resetPrefs} disabled={isDefaultPrefs(p)}>
          איפוס הגדרות
        </Button>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <AppLink to="/accessibility" className="underline phone:inline-flex phone:min-h-11 phone:items-center" onClick={onNavigate}>הצהרת נגישות</AppLink>
          {!inPage && (
            <AppLink to="/me/settings#appearance" className="underline" onClick={onNavigate}>
              עמוד הגדרות
            </AppLink>
          )}
        </div>
      </div>
      <p className="m-0 text-xs text-t2">ההגדרות נשמרות במכשיר, ואם אתה מחובר גם בחשבון, כדי שיופיעו בכל מכשיר.</p>
    </div>
  );
}
