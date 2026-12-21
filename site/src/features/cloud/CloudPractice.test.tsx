import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CloudPractice } from './CloudPractice';
import { CloudSandbox } from './CloudSandbox';
import type { ArenaProblem } from '@/features/arena/problem';

const POLICY = (action: string) => JSON.stringify({ Version: '2012-10-17', Statement: [{ Effect: 'Allow', Action: action, Resource: 'arn:aws:s3:::commissions-reports/*' }] }, null, 2);

const PROBLEM = {
  id: 'cloud-901',
  lang: 'cloud',
  raw: {
    cloud_kind: 'iam',
    cloud_setup: {
      files: [{ name: 'policy.json', content: POLICY('s3:*') }],
      requests: [{ id: 'r1', label_he: 'מחיקה', action: 's3:DeleteObject', resource: 'arn:aws:s3:::commissions-reports/a.csv' }],
    },
    cloud_checks: [{ type: 'decision', request: 'r1', expect: 'deny', hint_he: 'המחיקה צריכה להידחות.' }],
  },
} as unknown as ArenaProblem;

function Harness({ onSubmitted }: { onSubmitted: (ok: boolean) => void }) {
  const [code, setCode] = useState('');
  return <CloudPractice problem={PROBLEM} code={code} onCode={setCode} onSubmitted={onSubmitted} />;
}

describe('CloudPractice', () => {
  it('fails at the start, and passes once the files are right', () => {
    const onSubmitted = vi.fn();
    render(<Harness onSubmitted={onSubmitted} />);
    fireEvent.click(screen.getByRole('button', { name: 'בדוק תשובה' }));
    expect(onSubmitted).toHaveBeenLastCalledWith(false);
    expect(screen.getByText('המחיקה צריכה להידחות.')).toBeInTheDocument();

    fireEvent.change(screen.getByRole('textbox'), { target: { value: POLICY('s3:GetObject') } });
    fireEvent.click(screen.getByRole('button', { name: 'בדוק תשובה' }));
    expect(onSubmitted).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('נכון! הקבצים במצב המבוקש')).toBeInTheDocument();
  });

  it('shows the decision table for the files as they are now', () => {
    render(<Harness onSubmitted={() => {}} />);
    expect(screen.getByRole('region', { name: 'החלטות הרשאה' })).toHaveTextContent('מותר');
    fireEvent.change(screen.getByRole('textbox'), { target: { value: POLICY('s3:GetObject') } });
    expect(screen.getByRole('region', { name: 'החלטות הרשאה' })).toHaveTextContent('נדחה כברירת מחדל');
  });

  it('keeps the edit as a JSON draft and restores it', () => {
    const drafts: string[] = [];
    const { unmount } = render(<CloudPractice problem={PROBLEM} code="" onCode={(c) => drafts.push(c)} onSubmitted={() => {}} />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: POLICY('s3:GetObject') } });
    unmount();
    const draft = drafts.at(-1) as string;
    expect(JSON.parse(draft)['policy.json']).toContain('s3:GetObject');
    render(<CloudPractice problem={PROBLEM} code={draft} onCode={() => {}} onSubmitted={() => {}} />);
    expect(screen.getByRole('region', { name: 'החלטות הרשאה' })).toHaveTextContent('נדחה כברירת מחדל');
  });
});

describe('CloudSandbox', () => {
  it('draws a scenario and offers a valid subnet plan for the network scenario', () => {
    render(<CloudSandbox widgetId="cloud-cidr" />);
    expect(screen.getByText('זו הדמיה בדפדפן', { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'הצע חלוקה' }));
    expect(screen.getByRole('region', { name: 'תתי-רשתות' })).toHaveTextContent('private-endpoints');
  });

  it('renders nothing for an unknown scenario', () => {
    const { container } = render(<CloudSandbox widgetId="cloud-nope" />);
    expect(container).toBeEmptyDOMElement();
  });
});
