import { fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { GitPractice } from './GitPractice';
import type { ArenaProblem } from '@/features/arena/problem';

const PROBLEM = {
  id: 'git-001',
  gitSetup: 'git init\ngit config user.name "You"\ngit config user.email "you@example.com"\necho "# x" > README.md',
  gitChecks: [{ type: 'log', ref: 'HEAD', messages: ['Add README'], hint_he: 'צרו קומיט בשם Add README.' }],
} as unknown as ArenaProblem;

function Harness({ onSubmitted }: { onSubmitted: (ok: boolean) => void }) {
  const [code, setCode] = useState('');
  return <GitPractice problem={PROBLEM} code={code} onCode={setCode} onSubmitted={onSubmitted} />;
}

function type(line: string) {
  fireEvent.change(screen.getByPlaceholderText('git status'), { target: { value: line } });
  fireEvent.click(screen.getByRole('button', { name: 'הרץ פקודה' }));
}

describe('GitPractice', () => {
  it('fails the check at the start and passes after the right commands', () => {
    const onSubmitted = vi.fn();
    render(<Harness onSubmitted={onSubmitted} />);
    fireEvent.click(screen.getByRole('button', { name: 'בדוק תשובה' }));
    expect(onSubmitted).toHaveBeenLastCalledWith(false);
    expect(screen.getByText('צרו קומיט בשם Add README.')).toBeInTheDocument();

    type('git add README.md');
    type('git commit -m "Add README"');
    fireEvent.click(screen.getByRole('button', { name: 'בדוק תשובה' }));
    expect(onSubmitted).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('נכון! הריפו נמצא במצב המבוקש')).toBeInTheDocument();
  });

  it('shows the command output in the log region', () => {
    render(<Harness onSubmitted={() => {}} />);
    type('git status');
    expect(screen.getByRole('log', { name: 'פלט הטרמינל' }).textContent).toContain('README.md');
  });

  it('grades a github problem on the simulated GitHub and shows its panels', () => {
    const gh = {
      id: 'github-003',
      github: true,
      gitSetup: '@repo commissions',
      gitChecks: [{ type: 'protection', branch: 'main', approvals: 1, hint_he: 'הגדירו אישור אחד.' }],
    } as unknown as ArenaProblem;
    const onSubmitted = vi.fn();
    function H() {
      const [code, setCode] = useState('');
      return <GitPractice problem={gh} code={code} onCode={setCode} onSubmitted={onSubmitted} />;
    }
    render(<H />);
    expect(screen.getByText('כללי הגנה על ענפים')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'בדוק תשובה' }));
    expect(onSubmitted).toHaveBeenLastCalledWith(false);
    type('gh sim protect main --approvals 1');
    fireEvent.click(screen.getByRole('button', { name: 'בדוק תשובה' }));
    expect(onSubmitted).toHaveBeenLastCalledWith(true);
  });
});
