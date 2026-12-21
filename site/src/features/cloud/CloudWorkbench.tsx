import { useState, type ReactNode } from 'react';
import { CodePanel, SegmentedControl } from '@/ui';
import { Panel } from '@/ui/Panel';
import type { Analysis, CloudSetup } from '@/engines/cloud/types';
import { analysisSummary, CloudView, FindingsList } from './CloudView';

const VIEW_TITLE = {
  iam: 'החלטות',
  cidr: 'תוכנית הרשת',
  cost: 'העלות החודשית',
  iac: 'מה ישתנה (plan)',
  k8s: 'מה במניפסט',
  ci: 'הצינור',
} as const;

/**
 * Files on top (tabs when there are several; a read-only file says so), and under them what the simulator understood:
 * a table for the kind, then the findings. The same box serves the lesson widget and the arena.
 */
export function CloudWorkbench({
  setup,
  files,
  analysis,
  onEdit,
  actions,
  children,
}: {
  setup: CloudSetup;
  files: Record<string, string>;
  analysis: Analysis;
  onEdit: (name: string, text: string) => void;
  actions?: ReactNode;
  /** rendered between the editor and the analysis (the verdict, the instructions) */
  children?: ReactNode;
}) {
  const names = setup.files.map((f) => f.name);
  const [active, setActive] = useState(() => (setup.files.find((f) => !f.readonly) ?? setup.files[0])?.name ?? '');
  const file = setup.files.find((f) => f.name === active) ?? setup.files[0];
  if (!file) return null;
  const readOnly = Boolean(file.readonly);
  return (
    <div className="grid min-w-0 gap-3">
      {names.length > 1 && (
        <SegmentedControl
          label="קבצים"
          value={file.name}
          onValueChange={setActive}
          items={setup.files.map((f) => ({
            value: f.name,
            label: f.readonly ? `${f.name} (לקריאה)` : f.name,
          }))}
        />
      )}
      <CodePanel
        filename={readOnly ? `${file.name} (לקריאה בלבד)` : file.name}
        value={files[file.name] ?? ''}
        lang="text"
        readOnly={readOnly}
        {...(readOnly ? {} : { onChange: (v: string) => onEdit(file.name, v) })}
        actions={actions}
        bodyClassName="min-h-40"
      />
      {children}
      <Panel title={VIEW_TITLE[analysis.kind]} bodyClassName="grid gap-3">
        <CloudView view={analysis.view} />
      </Panel>
      <Panel title="ממצאים" info={analysisSummary(analysis)} infoLabel="סיכום הממצאים">
        <FindingsList findings={analysis.findings} />
      </Panel>
    </div>
  );
}
