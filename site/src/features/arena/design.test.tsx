import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceProvider, LinkProvider, ToastProvider } from '@/ui';

const CASE = {
  id: 'design-001',
  lang: 'design',
  title_he: 'פלטפורמה חדשה',
  difficulty: 'medium',
  topics: ['lakehouse'],
  interview: true,
  prompt: 'תכננו פלטפורמה.\n\nאילוצים:\n- צוות קטן\n- תקציב קבוע',
  hints: ['רמז א', 'רמז ב', 'רמז ג'],
  solution: 'תשובת הייחוס',
  explanation: 'ראו course/design_cases/architecture/01-lakehouse-from-scratch.md. זה ההסבר.',
  interviewer_checks: 'מה בודקים',
  rubric: ['שאלתי שאלות'],
  lessons: ['m01-l1'],
};
const SECOND = { ...CASE, id: 'design-002', title_he: 'מקרה שני' };

vi.mock('./content', () => ({
  loadAreaItems: vi.fn(async () => [{ id: 'sql-001', lang: 'sql' }, SECOND, CASE]),
  loadAreaItem: vi.fn(async (_area: string, id: string) => [CASE, SECOND].find((c) => c.id === id) ?? null),
  loadArenaList: vi.fn(async () => []),
  peekArenaList: vi.fn(() => null),
  loadArenaProblems: vi.fn(async () => []),
  loadTermNames: vi.fn(async () => ({})),
}));

import ArenaPage from './ArenaPage';
import { DesignProblem } from './DesignProblem';
import { loadWindowList } from './design';
import { applyFilters, filtersFromParams, filtersToParams } from './filters';
import { getRecord, resetProgressForTests } from './progress';

function Wrap({ children, path = '/', device = 'desktop' }: { children: ReactNode; path?: string; device?: 'desktop' | 'phone' }) {
  return (
    <MemoryRouter initialEntries={[path]}>
      <LinkProvider render={({ to, ...rest }) => <a href={to} {...rest} />}>
        <DeviceProvider device={device}>
          <ToastProvider>{children}</ToastProvider>
        </DeviceProvider>
      </LinkProvider>
    </MemoryRouter>
  );
}

const tab = (name: string) => fireEvent.mouseDown(screen.getByRole('tab', { name }));

beforeEach(() => {
  localStorage.clear();
  resetProgressForTests();
});

describe('design cases in the list', () => {
  it('are a choice of their own, in number order, and never part of the SQL list', async () => {
    const list = await loadWindowList();
    const f = filtersFromParams(new URLSearchParams('l=design'));
    expect(filtersToParams(f).toString()).toBe('l=design');
    expect(applyFilters(list, f, {}, {}).map((p) => p.id)).toEqual(['design-001', 'design-002']);
    expect(applyFilters(list, filtersFromParams(new URLSearchParams()), {}, {})).toEqual([]);
  });

  it('shows on the phone list with a link to each case', async () => {
    render(
      <Wrap path="/arena?l=design" device="phone">
        <ArenaPage />
      </Wrap>,
    );
    expect(await screen.findByRole('link', { name: /פלטפורמה חדשה/ })).toHaveAttribute('href', '/arena/design-001');
  });
});

describe.each(['desktop', 'phone'] as const)('a design case (%s)', (device) => {
  const open = async () => {
    render(
      <Wrap path="/arena/design-001" device={device}>
        <DesignProblem id="design-001" />
      </Wrap>,
    );
    await screen.findByRole('heading', { level: 1, name: 'פלטפורמה חדשה' });
  };

  it('keeps the answer hidden until asked for, then shows it with a GitHub link instead of a path', async () => {
    await open();
    expect(screen.getByText('צוות קטן').closest('li')).not.toBeNull();
    expect(screen.queryByRole('button', { name: /בדוק|הרצה/ })).toBeNull();
    tab('פתרון');
    expect(screen.queryByText('תשובת הייחוס')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'הצג פתרון' }));
    expect(screen.getByText('תשובת הייחוס')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'הקובץ המלא ב-GitHub' })).toHaveAttribute(
      'href',
      'https://github.com/adiredri/data-atlas/blob/main/course/design_cases/architecture/01-lakehouse-from-scratch.md',
    );
    expect(screen.queryByText(/course\/design_cases/)).toBeNull();
  });

  it('opens hints one at a time', async () => {
    await open();
    tab('רמזים');
    fireEvent.click(screen.getByRole('button', { name: 'הצג רמז ראשון' }));
    expect(screen.getByText('רמז א')).toBeInTheDocument();
    expect(screen.queryByText('רמז ב')).toBeNull();
  });

  it('is marked only by the learner, and the mark can be taken back', async () => {
    await open();
    tab('פתרון');
    fireEvent.click(screen.getByRole('button', { name: 'הצג פתרון' }));
    expect(getRecord('design-001')).toBeUndefined();
    fireEvent.click(screen.getByRole('button', { name: 'סימנתי שפתרתי' }));
    await waitFor(() => expect(getRecord('design-001')?.passed).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'בטל סימון' }));
    expect(getRecord('design-001')?.passed).toBe(false);
    expect(screen.getByRole('button', { name: 'סימנתי שפתרתי' })).toBeInTheDocument();
  });

  it('links to the next case', async () => {
    await open();
    expect(screen.getAllByRole('link', { name: 'שאלה 2' })[0]).toHaveAttribute('href', '/arena/design-002?l=design');
  });
});
