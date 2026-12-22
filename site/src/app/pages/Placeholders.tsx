import { Compass, SearchX } from 'lucide-react';
import { useBarTitle } from '@/app/barTitle';
import { AppLink, Button, EmptyState } from '@/ui';

function HomeButton() {
  return (
    <AppLink to="/" className="no-underline">
      <Button variant="secondary" size="sm" tabIndex={-1}>
        חזרה לדף הבית
      </Button>
    </AppLink>
  );
}

/** Shown for an area (or a reserved page) whose feature has not been built yet. */
export function AreaPlaceholder({ title, hint, icon }: { title: string; hint: string; icon?: React.ReactNode }) {
  return (
    <div className="grid place-items-center py-10">
      <EmptyState icon={icon ?? <Compass />} title={`${title} עוד בבנייה`} hint={hint} action={<HomeButton />} />
    </div>
  );
}

/** Shown when the path matches no route. */
export function NotFound() {
  return (
    <div className="grid place-items-center py-10">
      <EmptyState icon={<SearchX />} title="לא מצאנו את הדף הזה" hint="בדקו את הכתובת, או חזרו לדף הבית." action={<HomeButton />} />
    </div>
  );
}

/** An address that names an entry that is not there (a table, a job, a meeting): say so and lead back to its list. */
export function Missing({ what, to, back }: { what: string; to: string; back: string }) {
  useBarTitle('לא נמצא');
  return (
    <EmptyState
      icon={<SearchX />}
      title={`לא מצאנו ${what}`}
      hint="ייתכן שהקישור ישן."
      action={
        <AppLink to={to} className="no-underline">
          <Button variant="secondary" size="sm" tabIndex={-1}>
            {back}
          </Button>
        </AppLink>
      }
    />
  );
}
