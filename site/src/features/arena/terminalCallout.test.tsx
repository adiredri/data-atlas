import { MemoryRouter } from 'react-router';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeviceProvider, LinkProvider, ToastProvider } from '@/ui';
import { normalizeProblem } from './problem';

const TERM = normalizeProblem({
  id: 'term-001',
  lang: 'git',
  title_he: 'תרגיל מסוף',
  difficulty: 'easy',
  topics: ['shell'],
  interview: false,
  prompt: 'צרו תיקייה.',
  terminal_checks: [{ type: 'exists', path: 'reports' }] as never,
  hints: ['א', 'ב', 'ג'],
  solution: 'mkdir reports',
  explanation: 'הסבר',
});

vi.mock('./content', () => ({
  loadArenaProblems: async () => [TERM],
  peekArenaProblems: () => [TERM],
  loadArenaList: async () => [TERM],
  peekArenaList: () => [TERM],
  loadAreaItems: async () => [],
  loadTermNames: async () => ({}),
}));
vi.mock('@/features/terminal/TerminalPractice', () => ({ default: () => null }));

import ProblemPage from './ProblemPage';

describe('a terminal exercise', () => {
  it('explains the terminal, not Git', async () => {
    render(
      <MemoryRouter>
        <LinkProvider render={({ to, ...rest }) => <a href={to} {...rest} />}>
          <DeviceProvider device="desktop">
            <ToastProvider>
              <ProblemPage params={{ id: 'term-001' }} />
            </ToastProvider>
          </DeviceProvider>
        </LinkProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/זה מסוף מדומה בדפדפן/)).toBeInTheDocument();
    expect(screen.queryByText(/פקודות Git/)).toBeNull();
  });
});
