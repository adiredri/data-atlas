import { Button, Callout } from '@/ui';
import { scenarioFor } from '@/engines/cloud/scenarios';
import { planSubnets } from '@/engines/cloud/cidr';
import { CloudWorkbench } from './CloudWorkbench';
import { useCloudLab } from './useCloudLab';

/**
 * The lesson widget: the files of a scenario, edited live, with what the simulator understood under them. Nothing is graded here,
 * the point is to change something and watch the table and the findings answer. It is a simulation: no account, no cloud call.
 */
export function CloudSandbox({ widgetId }: { widgetId: string }) {
  const scenario = scenarioFor(widgetId);
  if (!scenario) return null;
  return <Inner key={scenario.id} scenario={scenario} />;
}

function Inner({ scenario }: { scenario: NonNullable<ReturnType<typeof scenarioFor>> }) {
  const lab = useCloudLab(scenario.kind, scenario.setup);
  const { setup } = scenario;
  const reqs = setup.requirements;
  const showPlan = scenario.kind === 'cidr' && reqs && reqs.length > 0;
  const fillPlan = () => {
    const first = setup.files.find((f) => !f.readonly);
    if (!first) return;
    try {
      const vnet = (JSON.parse(lab.session.files[first.name] ?? '{}') as { vnet?: string }).vnet;
      const plan = vnet ? planSubnets(vnet, reqs ?? [], setup.provider ?? 'aws') : null;
      if (vnet && plan) lab.edit(first.name, `${JSON.stringify({ vnet, subnets: plan }, null, 2)}\n`);
    } catch {
      // the file is not valid JSON right now: the findings already say so
    }
  };
  return (
    <div className="grid min-w-0 gap-3">
      <div className="rounded-md border border-bd bg-s2 p-2.5 text-sm">
        <b>{scenario.title_he}.</b> {scenario.hint_he}
      </div>
      {scenario.try_he.length > 0 && (
        <Callout kind="tip" title="מה לנסות">
          <ul className="m-0 grid gap-1 ps-5">
            {scenario.try_he.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Callout>
      )}
      <CloudWorkbench
        setup={setup}
        files={lab.session.files}
        analysis={lab.analysis}
        onEdit={lab.edit}
        actions={
          <>
            {showPlan && (
              <Button size="sm" variant="secondary" onClick={fillPlan}>
                הצע חלוקה
              </Button>
            )}
            <Button size="sm" variant="secondary" onClick={lab.reset}>
              התחל מחדש
            </Button>
          </>
        }
      />
      <p className="m-0 text-xs text-t2">זו הדמיה בדפדפן. אין חשבון ענן, אין קריאה לשום שירות, ומה שכתבתם לא נשמר.</p>
    </div>
  );
}
