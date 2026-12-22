import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useAnimatedNavigate } from "@/app/transition";
import { BrandMark, Ltr, isInternalPath } from "@/ui";
import { useAuth } from "@/platform/auth/store";
import { AuthPanel, type AuthTab } from "./AuthPanel";
import "./welcome.css";
import { RecoveryCodeScreen } from "./RecoveryCodeScreen";

const AREAS = ["מסלול לימוד", "זירת תרגול", "הפרויקט", "ראיון", "ארגון ועסקים"];
// rounded down on purpose, so the launch page stays true as content grows (0.11.0: 559 lessons, 2,568 terms, 694 problems)
const STATS = [
  ["550+", "שיעורים"],
  ["2,500+", "מושגים"],
  ["690+", "תרגילים"],
] as const;

/** Where to go after signing in: the page the visitor asked for (`?next=`), never another site and never this page. */
export function nextPath(raw: string | null): string {
  if (
    !raw ||
    !isInternalPath(raw) ||
    raw.startsWith("/welcome") ||
    raw.startsWith("/login") ||
    raw.startsWith("/signup")
  )
    return "/";
  return raw;
}

/** The launch page, "The Atlas Data": the only page a signed-out visitor sees. Also served at /login and /signup. */
export function WelcomeView({
  initialTab = "login",
}: {
  initialTab?: AuthTab;
}) {
  const navigate = useAnimatedNavigate();
  const [params] = useSearchParams();
  const auth = useAuth();
  const [tab, setTab] = useState<AuthTab>(
    params.get("tab") === "signup" ? "signup" : initialTab,
  );
  const [code, setCode] = useState<string | null>(null);
  const next = nextPath(params.get("next"));
  const signing = useRef(false);

  // someone who is already signed in has no use for this page; the recovery code screen must stay until it is acknowledged
  useEffect(() => {
    if (auth.status === "authed" && !code && !signing.current)
      navigate(next, { replace: true });
  }, [auth.status, code, next, navigate]);

  if (code) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="grid min-h-dvh place-items-center bg-bg px-4 outline-none"
      >
        <RecoveryCodeScreen
          code={code}
          title="החשבון נוצר"
          onContinue={() => navigate(next, { replace: true })}
        />
      </main>
    );
  }

  return (
    <div className="grid min-h-dvh bg-fill lg:grid-cols-[minmax(0,1fr)_var(--container-auth)]">
      <section
        aria-labelledby="welcome-title"
        className="welcome-brand relative isolate hidden flex-col items-center justify-center gap-5 overflow-hidden px-10 py-12 text-center lg:flex"
      >
        <div
          aria-hidden="true"
          className="welcome-dots absolute inset-0 -z-10"
        />
        <BrandMark className="animate-float welcome-mark size-28" />
        <h1
          id="welcome-title"
          className="m-0 text-display font-extrabold leading-tight tracking-tight"
        >
          <Ltr>The Atlas Data</Ltr>
        </h1>
        <p className="m-0 max-w-md text-lg">
          לומדים את עולם הדאטה מפרויקט אמיתי: SQL, Python, Spark, ענן, ארגון
          וראיונות.
        </p>
        <ul className="m-0 mt-3 flex list-none gap-3.5 p-0">
          {STATS.map(([n, l]) => (
            <li
              key={l}
              className="rounded-xl bg-on-sys/10 px-5 py-3.5 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14)] backdrop-blur-md"
            >
              <b className="block text-3xl font-extrabold tracking-tight">
                {n}
              </b>
              <span className="text-sm">{l}</span>
            </li>
          ))}
        </ul>
        <ul
          className="m-0 mt-2 flex list-none flex-wrap justify-center gap-2 p-0"
          aria-label="תחומים"
        >
          {AREAS.map((a) => (
            <li
              key={a}
              className="rounded-full bg-on-sys/10 px-3.5 py-1.5 text-sm font-semibold"
            >
              {a}
            </li>
          ))}
        </ul>
      </section>

      <main
        id="main-content"
        tabIndex={-1}
        className="relative isolate flex items-center justify-center overflow-hidden px-5 py-8 safe-pb outline-none lg:px-10"
      >
        <div aria-hidden="true" className="welcome-aurora">
          <i />
          <i />
          <i />
        </div>
        <div className="grid w-full max-w-xl gap-6">
          <header className="grid justify-items-center gap-1.5 text-center lg:hidden">
            <BrandMark className="animate-float size-16" />
            <p className="m-0 mt-2 text-base text-t2">ברוכים הבאים</p>
            <h1 className="m-0 text-3xl font-extrabold tracking-tight text-t1">
              <Ltr>The Atlas Data</Ltr>
            </h1>
            <p className="m-0 max-w-xs text-sm text-t2">
              לומדים את עולם הדאטה, צעד אחר צעד, מהפרויקט האמיתי.
            </p>
          </header>
          <div className="lg:rounded-2xl lg:bg-s1 lg:p-8 lg:shadow-3">
            <header className="mb-5 hidden gap-1 text-center lg:grid">
              <h2 className="m-0 text-2xl font-bold text-t1">
                {tab === "login" ? "התחברות" : "פותחים חשבון"}
              </h2>
              <p className="m-0 text-sm text-t2">
                {tab === "login"
                  ? "טוב לראות אותך שוב. ההתקדמות נשמרת בכל מכשיר."
                  : "שם משתמש וסיסמה וזהו, בלי אימייל ובלי אימות."}
              </p>
            </header>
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
