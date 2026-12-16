import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { BrandMark, Display, Eyebrow, Ltr, Rule, isInternalPath } from '@/ui';
import { useAuth } from '@/platform/auth/store';
import { AuthPanel, type AuthTab } from './AuthPanel';
import { MapBackdrop, TransitLine } from './MapBoard';
import { RecoveryCodeScreen } from './RecoveryCodeScreen';

const AREAS = ['מסלול לימוד', 'זירת תרגול', 'הפרויקט', 'ראיון', 'ארגון ועסקים'];

/** Where to go after signing in: the page the visitor asked for (`?next=`), never another site and never this page. */
export function nextPath(raw: string | null): string {
  if (!raw || !isInternalPath(raw) || raw.startsWith('/welcome') || raw.startsWith('/login') || raw.startsWith('/signup')) return '/';
  return raw;
}

/** The launch page, "The Atlas Data": the only page a signed-out visitor sees. Also served at /login and /signup. */
export function WelcomeView({ initialTab = 'login' }: { initialTab?: AuthTab }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const auth = useAuth();
  const [tab, setTab] = useState<AuthTab>(params.get('tab') === 'signup' ? 'signup' : initialTab);
  const [code, setCode] = useState<string | null>(null);
  const next = nextPath(params.get('next'));
  const signing = useRef(false);

  // someone who is already signed in has no use for this page; the recovery code screen must stay until it is acknowledged
  useEffect(() => {
    if (auth.status === 'authed' && !code && !signing.current) navigate(next, { replace: true });
  }, [auth.status, code, next, navigate]);

  if (code) {
    return (
      <main id="main-content" tabIndex={-1} className="grid min-h-dvh place-items-center bg-bg px-4 outline-none">
        <RecoveryCodeScreen code={code} title="החשבון נוצר" onContinue={() => navigate(next, { replace: true })} />
      </main>
    );
  }

  return (
    <div className="grid min-h-dvh bg-bg lg:grid-cols-[minmax(0,1.2fr)_var(--container-auth)]">
      <section aria-labelledby="welcome-title" className="relative isolate flex flex-col justify-between gap-10 overflow-hidden border-b border-bd px-6 safe-pt pb-8 lg:border-b-0 lg:border-e lg:px-14 lg:py-12">
        <MapBackdrop className="absolute inset-0 -z-10 size-full opacity-60 lg:opacity-100" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-bg/70 lg:bg-transparent" />
        <div className="flex items-center gap-2.5 pt-3 text-t1">
          <BrandMark className="size-8" />
          <span className="font-display text-lg">אטלס הדאטה</span>
        </div>
        <div className="grid max-w-xl gap-5 rounded-xl bg-bg/80 py-2 lg:bg-transparent">
          <Eyebrow>מפת דרכים להנדסת נתונים</Eyebrow>
          <Display as="h1" className="text-pretty">
            <span id="welcome-title">
              <Ltr>The Atlas Data</Ltr>
            </span>
          </Display>
          <p className="m-0 max-w-prose text-md text-t2">
            לומדים את עולם הנתונים כמו שמסתכלים על מפה: יודעים איפה אתם, לאן ממשיכים, ומה יש בכל תחנה. שיעורים, תרגול, פרויקט אמיתי והכנה לראיונות, במקום אחד.
          </p>
          <Rule />
          <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1.5 p-0 text-sm font-semibold text-t1">
            {AREAS.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
        <TransitLine className="hidden w-full max-w-xl md:block" />
      </section>

      <main id="main-content" tabIndex={-1} className="flex items-center justify-center px-5 py-8 safe-pb outline-none lg:px-10">
        <div className="grid w-full max-w-md gap-5">
          <header className="grid gap-1">
            <h2 className="m-0 font-display text-2xl text-t1">{tab === 'login' ? 'ברוך שובך' : 'מצטרפים למפה'}</h2>
            <p className="m-0 text-sm text-t2">{tab === 'login' ? 'ההתקדמות שלך נשמרת בכל מכשיר.' : 'ההרשמה בהזמנה בלבד, בלי אימייל ובלי אימות.'}</p>
          </header>
          <div className="rounded-xl border border-bd bg-s1 p-5 shadow-1">
            <AuthPanel
              tab={tab}
              onTab={setTab}
              onSignedIn={() => navigate(next, { replace: true })}
              onCode={setCode}
              onSignupPending={(pending) => {
                signing.current = pending;
              }}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

/** The /welcome route. */
export default function WelcomePage() {
  return <WelcomeView />;
}
