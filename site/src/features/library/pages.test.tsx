import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes, useNavigate, useParams } from 'react-router';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DeviceProvider, LinkProvider } from '@/ui';

vi.mock('./data', () => ({
  loadGlossary: vi.fn(),
  loadDomains: vi.fn(),
  loadTerm: vi.fn(),
  loadEntry: vi.fn(),
  loadLessonTitles: vi.fn(),
}));
vi.mock('@/features/progress/lib/content', () => ({
  loadRoles: async () => ({
    id: 'roles',
    skills: [],
    roles: [{ id: 'engineer', he: 'Data Engineer', en: 'Data Engineer', summary: '', modules: { m05: 3, m08: 1 } }],
  }),
}));
vi.mock('./icons', () => ({ useIcons: () => ({}), loadIcons: async () => ({}) }));

import * as data from './data';
import LibraryPage from './LibraryPage';
import LibraryRoute from './LibraryRoute';
import { libraryMemory } from './memory';
import type { GlossaryDomain, GlossaryTerm } from './types';

const DOMAINS: GlossaryDomain[] = [
  { id: 'storage', he: 'אחסון', en: 'Storage', stage: 'storage' },
  { id: 'orchestration', he: 'תזמור', en: 'Orchestration', stage: 'cross' },
];
const base: Pick<GlossaryTerm, 'icon' | 'aliases' | 'short' | 'long' | 'lessons' | 'see' | 'status'> = { icon: null, aliases: [], short: '', long: null, lessons: [], see: [], status: 'ready' };
const TERMS: GlossaryTerm[] = [
  { ...base, id: 'scd2', en: 'SCD Type 2', he: 'ממד משתנה לאט', kind: 'term', domains: ['storage'], tier: 1, short: 'כל שינוי יוצר שורה חדשה', in_project: true, has_long: true, lessons: ['m05-l3'], see: ['orchestration'] },
  { ...base, id: 'orchestration', en: 'Orchestration', he: 'תזמור', kind: 'term', domains: ['orchestration'], tier: 1, short: 'ניהול סדר הרצה', aliases: ['תזמון'] },
  { ...base, id: 'delta-lake', en: 'Delta Lake', he: 'פורמט טבלאות', kind: 'tool', domains: ['storage'], tier: 1, short: 'שכבת טבלאות מעל Parquet' },
];

function Wrap({ children, path = '/library', device = 'phone', inApp = false }: { children: ReactNode; path?: string; device?: 'phone' | 'desktop'; inApp?: boolean }) {
  // a router entry without a key is the first page of the visit (a direct link); one with a key was reached by a click inside the app
  return (
    <MemoryRouter initialEntries={[inApp ? { pathname: path, key: 'clicked' } : path]}>
      <LinkProvider render={({ to, ...rest }) => <a href={to} {...rest} />}>
        <DeviceProvider device={device}>{children}</DeviceProvider>
      </LinkProvider>
    </MemoryRouter>
  );
}

beforeEach(() => {
  window.scrollTo = vi.fn();
  vi.mocked(data.loadGlossary).mockResolvedValue(TERMS);
  vi.mocked(data.loadDomains).mockResolvedValue(DOMAINS);
  vi.mocked(data.loadLessonTitles).mockResolvedValue(new Map([['m05-l3', 'איך דימנשן זוכר את העבר']]));
  vi.mocked(data.loadTerm).mockImplementation(async (id) => TERMS.find((t) => t.id === id));
  vi.mocked(data.loadEntry).mockResolvedValue({ id: 'scd2', html: '<h2>מה זה</h2><p>הסבר מורחב</p>' });
});

describe('LibraryPage', () => {
  it('lists every entry in groups and filters by search and type', async () => {
    render(<Wrap><LibraryPage /></Wrap>);
    expect(await screen.findByText('3 ערכים')).toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(3);
    expect(screen.getByRole('heading', { name: 'כלים' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'מושגים' })).toBeInTheDocument();

    fireEvent.change(screen.getByRole('searchbox', { name: 'חיפוש במילון' }), { target: { value: 'תזמון' } });
    await waitFor(() => expect(screen.getByText('1 מתוך 3 ערכים')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: /תזמור/ })).toHaveAttribute('href', '/term/orchestration');

    fireEvent.change(screen.getByRole('searchbox', { name: 'חיפוש במילון' }), { target: { value: '' } });
    await waitFor(() => expect(screen.getByText('3 ערכים')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('radio', { name: 'כלים' }));
    await waitFor(() => expect(screen.getByText('1 מתוך 3 ערכים')).toBeInTheDocument());
    expect(screen.getByRole('link', { name: /Delta Lake/ })).toBeInTheDocument();
  });

  it('picks several domains at once in the filter sheet and shows them as removable chips', async () => {
    render(<Wrap><LibraryPage /></Wrap>);
    await screen.findByText('3 ערכים');
    fireEvent.click(screen.getByRole('button', { name: /^סינון/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('option', { name: /אחסון/ }));
    fireEvent.click(within(dialog).getByRole('option', { name: /תזמור/ }));
    expect(within(dialog).getByRole('button', { name: 'הצגת 3 ערכים' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'איפוס' }));
    await waitFor(() => expect(within(dialog).getByRole('option', { name: /אחסון/ })).toHaveAttribute('aria-selected', 'false'));
    fireEvent.click(within(dialog).getByRole('option', { name: /אחסון/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'הצגת 2 ערכים' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'הסר את התחום אחסון' }));
    expect(await screen.findByText('3 ערכים')).toBeInTheDocument();
  });

  it('narrows the domain list with its search box (accent and final-letter folding like the library search)', async () => {
    render(<Wrap><LibraryPage /></Wrap>);
    await screen.findByText('3 ערכים');
    fireEvent.click(screen.getByRole('button', { name: /^סינון/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'חיפוש תחום' }), { target: { value: 'אחס' } });
    expect(within(within(dialog).getByRole('listbox', { name: 'תחום' })).getAllByRole('option')).toHaveLength(1);
    fireEvent.keyDown(within(dialog).getByRole('combobox', { name: 'חיפוש תחום' }), { key: 'Enter' });
    expect(within(dialog).getByRole('option', { name: /אחסון/ })).toHaveAttribute('aria-selected', 'true');
  });

  it('filters by role: only entries taught in the important modules of the role', async () => {
    render(<Wrap><LibraryPage /></Wrap>);
    await screen.findByText('3 ערכים');
    fireEvent.click(screen.getByRole('button', { name: /^סינון/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'תפקיד' }), { target: { value: 'engineer' } });
    expect(within(dialog).getByRole('button', { name: 'הצגת 1 ערכים' })).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'הצגת 1 ערכים' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('link', { name: /ממד משתנה לאט/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'הסר את התפקיד Data Engineer' }));
    expect(await screen.findByText('3 ערכים')).toBeInTheDocument();
  });

  it('filters by kind and tier from the sheet', async () => {
    render(<Wrap><LibraryPage /></Wrap>);
    await screen.findByText('3 ערכים');
    fireEvent.click(screen.getByRole('button', { name: /^סינון/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'סוג ערך' }), { target: { value: 'tool' } });
    expect(within(dialog).getByRole('button', { name: 'הצגת 1 ערכים' })).toBeInTheDocument();
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'סוג ערך' }), { target: { value: 'all' } });
    fireEvent.click(within(dialog).getByRole('radio', { name: 'ליבה' }));
    await waitFor(() => expect(within(dialog).getByRole('button', { name: /^הצגת \d+ ערכים/ })).toBeInTheDocument());
  });

  it('dims letters that have no entries and filters on the Hebrew letter', async () => {
    render(<Wrap><LibraryPage /></Wrap>);
    await screen.findByText('3 ערכים');
    fireEvent.click(screen.getByRole('button', { name: /^סינון/ }));
    const strip = await screen.findByRole('group', { name: 'אותיות בעברית' });
    expect(within(strip).getByRole('button', { name: /^ב,/ })).toBeDisabled();
    fireEvent.click(within(strip).getByRole('button', { name: /^ת,/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'הצגת 1 ערכים' })).toBeInTheDocument());
  });

  it('says so, and offers to clear the filters, when nothing matches', async () => {
    render(<Wrap path="/library?q=zzzz"><LibraryPage /></Wrap>);
    expect(await screen.findByText('לא נמצא ערך שמתאים')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'נקה סינון' }));
    expect(await screen.findByText('3 ערכים')).toBeInTheDocument();
  });

  it('on a wide screen shows the entry beside the list in the inner side menu layout', async () => {
    localStorage.clear();
    render(<Wrap path="/library?d=storage" device="desktop"><LibraryPage /></Wrap>);
    await screen.findByText('2 מתוך 3 ערכים');
    const panel = await screen.findByRole('region', { name: 'פרטי הערך' });
    expect(await within(panel).findByRole('heading', { level: 1 })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Delta Lake/ }));
    expect(await within(panel).findByRole('heading', { level: 1, name: /Delta Lake/ })).toBeInTheDocument();
  });
});

describe('LibraryPage filter bar on a wide screen', () => {
  it('has one fitting control per filter: search box, chosen box, segmented tier, selects, toggles, clear all', async () => {
    localStorage.clear();
    render(<Wrap path="/library?d=storage" device="desktop"><LibraryPage /></Wrap>);
    await screen.findByText('2 מתוך 3 ערכים');
    const bar = screen.getByRole('search', { name: 'סינון המילון' });
    expect(within(bar).getByRole('searchbox', { name: 'חיפוש במילון' })).toBeInTheDocument();
    const domain = within(bar).getByRole('group', { name: 'תחום' });
    expect(within(domain).getByRole('button', { name: 'הסר את אחסון' })).toBeInTheDocument();
    expect(within(bar).getByRole('radiogroup', { name: 'רמה' })).toBeInTheDocument();
    for (const name of ['סוג ערך', 'מיון', 'תפקיד']) expect(within(bar).getByRole('combobox', { name })).toBeInTheDocument();
    for (const name of ['שמורים', 'בפרויקט', 'עם לוגו']) expect(within(bar).getByRole('button', { name })).toHaveAttribute('aria-pressed', 'false');

    // the chosen box: open it, pick a second domain, remove the first by its chip
    fireEvent.click(within(domain).getByRole('button', { name: /^תחום/ }));
    const list = await screen.findByRole('listbox', { name: 'תחום' });
    fireEvent.click(within(list).getByRole('option', { name: /תזמור/ }));
    await waitFor(() => expect(screen.getByText('3 ערכים')).toBeInTheDocument());
    fireEvent.click(within(domain).getByRole('button', { name: 'הסר את אחסון' }));
    await waitFor(() => expect(screen.getByText('1 מתוך 3 ערכים')).toBeInTheDocument());

    fireEvent.click(within(bar).getByRole('button', { name: 'נקה הכול' }));
    await waitFor(() => expect(screen.getByText('3 ערכים')).toBeInTheDocument());
  });
});

describe('TermPage', () => {
  beforeEach(() => {
    libraryMemory.search = '';
    libraryMemory.pick = null;
  });

  it('shows the definition, the extended entry, related entries and the lessons that teach it', async () => {
    render(<Wrap path="/term/scd2"><LibraryRoute params={{ id: 'scd2' }} /></Wrap>);
    expect(await screen.findByRole('heading', { level: 1, name: /ממד משתנה לאט/ })).toBeInTheDocument();
    // the entry is re-rendered with term links once the glossary has loaded, so wait for the final DOM
    await waitFor(() => expect(screen.getByText('הסבר מורחב')).toBeInTheDocument());
    expect(await screen.findByRole('link', { name: 'תזמור' })).toHaveAttribute('href', '/term/orchestration');
    expect(await screen.findByRole('link', { name: 'איך דימנשן זוכר את העבר' })).toHaveAttribute('href', '/lesson/m05-l3');
  });

  it('draws a labelled example with its cast, and nothing for an entry without one', async () => {
    const withExample: GlossaryTerm = {
      ...TERMS[1]!,
      example: 'בסטנד-אפ הראה **מתן ברק** שה-`dim_agent` מכילה שתי שורות לסוכן אחד.',
      example_people: [{ id: 'matan-barak', name: 'מתן ברק', role: 'מהנדס/ת דאטה' }],
    };
    vi.mocked(data.loadTerm).mockImplementation(async (id) => (id === 'orchestration' ? withExample : TERMS.find((t) => t.id === id)));
    const { unmount } = render(<Wrap path="/term/orchestration"><LibraryRoute params={{ id: 'orchestration' }} /></Wrap>);
    const box = await screen.findByRole('region', { name: 'דוגמה מהארגון' });
    expect(within(box).getByText('מתן ברק', { selector: 'strong *, strong' })).toBeInTheDocument();
    expect(within(box).getByText('dim_agent', { selector: 'code' })).toBeInTheDocument();
    expect(within(box).getByRole('list', { name: 'מי בדוגמה' })).toHaveTextContent('מתן ברק · מהנדס/ת דאטה');
    unmount();

    render(<Wrap path="/term/delta-lake"><LibraryRoute params={{ id: 'delta-lake' }} /></Wrap>);
    await screen.findByRole('heading', { level: 1, name: /Delta Lake/ });
    expect(screen.queryByRole('region', { name: 'דוגמה מהארגון' })).toBeNull();
  });

  it('shows a friendly message for an entry that does not exist', async () => {
    render(<Wrap path="/term/nope"><LibraryRoute params={{ id: 'nope' }} /></Wrap>);
    expect(await screen.findByText('הערך הזה לא נמצא במילון')).toBeInTheDocument();
  });

  it('on a desktop, an entry reached from inside the app floats as a sheet over the library; a direct link opens it inside the library', async () => {
    const { unmount } = render(<Wrap path="/term/scd2" device="desktop" inApp><LibraryRoute params={{ id: 'scd2' }} /></Wrap>);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('heading', { level: 1, name: /ממד משתנה לאט/ })).toBeInTheDocument();
    expect(await screen.findByRole('searchbox', { name: 'חיפוש במילון', hidden: true })).toBeInTheDocument();
    unmount();

    render(<Wrap path="/term/scd2" device="desktop"><LibraryRoute params={{ id: 'scd2' }} /></Wrap>);
    expect(await screen.findByRole('heading', { level: 1, name: /ממד משתנה לאט/ })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('searchbox', { name: 'חיפוש במילון' })).toBeInTheDocument();
  });

  it('keeps the library as it was under the sheet, and closing the sheet returns to the entry that was picked', async () => {
    function Page() {
      const params = useParams();
      const navigate = useNavigate();
      return (
        <>
          <button type="button" onClick={() => navigate('/term/scd2')}>
            open sheet
          </button>
          <LibraryRoute params={params} />
        </>
      );
    }
    localStorage.clear();
    render(
      <MemoryRouter initialEntries={['/library?d=storage']}>
        <LinkProvider render={({ to, ...rest }) => <a href={to} {...rest} />}>
          <DeviceProvider device="desktop">
            <Routes>
              <Route path="/library" element={<Page />} />
              <Route path="/term/:id" element={<Page />} />
            </Routes>
          </DeviceProvider>
        </LinkProvider>
      </MemoryRouter>,
    );
    await screen.findByText('2 מתוך 3 ערכים');
    const panel = await screen.findByRole('region', { name: 'פרטי הערך' });
    fireEvent.click(screen.getByRole('button', { name: /Delta Lake/ }));
    expect(await within(panel).findByRole('heading', { level: 1, name: /Delta Lake/ })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'open sheet' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('heading', { level: 1, name: /ממד משתנה לאט/ })).toBeInTheDocument();
    // behind the sheet: the same filters, the same list, the same pick (not the sheet's entry, and not the first one)
    expect(screen.getByText('2 מתוך 3 ערכים')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'פרטי הערך', hidden: true })).getByRole('heading', { level: 1, name: /Delta Lake/, hidden: true })).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(within(screen.getByRole('region', { name: 'פרטי הערך' })).getByRole('heading', { level: 1, name: /Delta Lake/ })).toBeInTheDocument();
    expect(screen.getByText('2 מתוך 3 ערכים')).toBeInTheDocument();
  });
});
