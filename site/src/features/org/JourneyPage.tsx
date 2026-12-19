import { AppLink, Callout, CardShell, IsoNode } from '@/ui';
import { LINK_PILL, LINK_PILL_BRAND, OrgPage } from './OrgFrame';

export default function JourneyPage() {
  return (
    <OrgPage title="המסע של בקשה לדאטה" lead="בקשה פשוטה כמו למה העמלות ירדו ברבעון עוברת בארגון דרך שישה שלבים. בכל שלב יש תפקיד אחר שמחזיק את הכדור, ובכל שלב אפשר להיתקע.">
      {(org) => {
        const j = org.journey;
        if (!j) return null;
        return (
          <>
            <p className="max-w-prose text-md"><IsoNode>{j.intro}</IsoNode></p>
            <ol className="m-0 grid list-none gap-3 p-0">
              {j.steps.map((s, i) => {
                const meeting = s.meeting ? org.meetings.find((m) => m.slug === s.meeting) : undefined;
                const doc = s.document ? org.documents.find((d) => d.slug === s.document) : undefined;
                return (
                  <li key={s.title}>
                    <CardShell className="gap-3 lg:gap-4">
                      <h2 className="flex items-center gap-3 text-lg font-semibold">
                        <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-pri-s text-md text-pri-ink">{i + 1}</span>
                        <IsoNode>{s.title}</IsoNode>
                      </h2>
                      {/* from 1024px the step text and its roles sit beside the "where it gets stuck" note, so the card is not one long stripe */}
                      <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-6">
                        <div className="grid min-w-0 content-start gap-3">
                          <p className="max-w-prose text-md"><IsoNode>{s.text}</IsoNode></p>
                          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="תפקידים בשלב">
                            {s.roles.map((r) => (
                              <li key={r}>
                                <AppLink to={`/org/role/${r}`} className={LINK_PILL}>
                                  <IsoNode>{org.roles.get(r)?.he ?? r}</IsoNode>
                                </AppLink>
                              </li>
                            ))}
                          </ul>
                          {(meeting || doc) && (
                            <p className="flex flex-wrap items-center gap-2 text-sm">
                              {meeting && <AppLink to={`/org/meeting/${meeting.slug}`} className={LINK_PILL_BRAND}>פגישה: <IsoNode>{meeting.he}</IsoNode></AppLink>}
                              {doc && <AppLink to={`/org/document/${doc.slug}`} className={LINK_PILL_BRAND}>מסמך: <IsoNode>{doc.he}</IsoNode></AppLink>}
                            </p>
                          )}
                        </div>
                        {s.stuck && <Callout kind="trap" title="איפה נתקעים"><IsoNode>{s.stuck}</IsoNode></Callout>}
                      </div>
                    </CardShell>
                  </li>
                );
              })}
            </ol>
          </>
        );
      }}
    </OrgPage>
  );
}
