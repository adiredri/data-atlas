import { Accessibility, Keyboard } from 'lucide-react';
import { AppLink, Button, PhoneNavBar } from '@/ui';
import { openShortcuts } from './events';
import { PrefsForm } from './PrefsForm';

/** /me/appearance: the same choices as the panel, as a page you can link to. */
export default function AppearancePage() {
  return (
    <div className="mx-auto grid max-w-2xl gap-5 py-6">
      <PhoneNavBar title="נראות ונגישות" heading to="/me/settings" />
      <header className="grid gap-1.5">
        <h1 className="m-0 hidden items-center gap-2 text-2xl lg:flex font-bold text-t1">
          <Accessibility className="size-6" aria-hidden="true" />
          נראות ונגישות
        </h1>
        <p className="m-0 text-t2">
          האתר נבנה לפי תקן WCAG 2.2 ברמה AA. כאן אפשר להתאים אותו לעיניים ולמכשיר שלך. חסר משהו? <AppLink to="/me/notebook" className="underline">רשום במחברת</AppLink>.
        </p>
      </header>
      <div className="rounded-xl border border-bd bg-s1 p-5 shadow-1">
        <PrefsForm />
      </div>
      <div>
        <Button variant="secondary" icon={<Keyboard className="size-4" />} onClick={openShortcuts}>
          קיצורי מקלדת
        </Button>
      </div>
    </div>
  );
}
