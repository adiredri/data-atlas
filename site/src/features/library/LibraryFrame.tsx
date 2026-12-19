import { useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { LayoutGrid } from 'lucide-react';
import { Page } from '@/ui';
import { RailPane } from '@/ui/ListRail';
import { loadDomains, loadGlossary } from './data';
import { LibraryRail, NOTEBOOK_ROW, type CategoryRow } from './LibraryParts';
import { useAsync } from './useAsync';

/**
 * The frame of the library's other pages (the missing-terms notebook): the same category rail as the library, `filters` on top of
 * the white content pane. A category or a search sends the reader to the library.
 */
export function LibraryFrame({ filters, children, label, activeExtra }: { filters?: ReactNode; children: ReactNode; label: string; activeExtra?: string }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const data = useAsync('library-frame', async () => ({ terms: await loadGlossary(), domains: await loadDomains() }));
  const categories = useMemo<CategoryRow[]>(() => {
    if (data.status !== 'ready') return [{ id: 'all', label: 'כל המונחים', count: 0, icon: <LayoutGrid />, tone: 'navy' }];
    const { terms, domains } = data.value;
    const counts = new Map<string, number>();
    for (const t of terms) for (const d of t.domains) counts.set(d, (counts.get(d) ?? 0) + 1);
    return [{ id: 'all', label: 'כל המונחים', count: terms.length, icon: <LayoutGrid />, tone: 'navy' }, ...domains.map((d) => ({ id: d.id, label: d.he, count: counts.get(d.id) ?? 0, glyph: d.id }))];
  }, [data]);
  return (
    <Page kind="split" className="pb-6 lg:pb-0">
      <h1 className="sr-only">{label}</h1>
      <RailPane
        contentLabel={label}
        filters={filters}
        menu={
          <LibraryRail
            query={q}
            onQuery={setQ}
            onSubmitQuery={() => q.trim() && navigate(`/library?q=${encodeURIComponent(q.trim())}`)}
            categories={categories}
            activeId=""
            onPick={(id) => navigate(id === 'all' ? '/library' : `/library?d=${id}`)}
            extra={[NOTEBOOK_ROW]}
            activeExtra={activeExtra ?? NOTEBOOK_ROW.id}
          />
        }
      >
        {children}
      </RailPane>
    </Page>
  );
}
