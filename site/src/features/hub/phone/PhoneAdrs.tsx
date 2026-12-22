import { useEffect } from 'react';
import { Chip, IsoNode, Ltr, SegmentedControl } from '@/ui';
import { Fold } from '@/features/library/Fold';
import { CodeLink, TableChipLink } from '../HubFrame';
import { tableIndex } from '../lib';
import type { Adr, HubData } from '../types';

/** The decisions on a phone: the same switch as the desktop bar, and one folded row per decision. An address opens its decision. */
export function PhoneAdrs({ shown, d, hash, scope, setScope, scopes, icon }: { shown: Adr[]; d: HubData; hash: string; scope: string; setScope: (v: string) => void; scopes: Array<{ value: string; label: string }>; icon: (a: Adr) => React.ReactNode }) {
  const { byKey } = tableIndex(d);
  useEffect(() => {
    if (!hash) return;
    const el = document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!(el instanceof HTMLDetailsElement)) return;
    el.open = true;
    el.scrollIntoView({ block: 'start' });
  }, [hash]);
  return (
    <>
      <SegmentedControl label="סינון החלטות" items={scopes} value={scope} onValueChange={setScope} className="phone:grid phone:w-full" />
      <p role="status" className="sr-only">
        {shown.length} החלטות
      </p>
      {shown.map((a) => (
        <Fold key={a.key} id={`adr-${a.key}`} icon={icon(a)} title={<IsoNode>{a.title}</IsoNode>} hint={<Ltr>ADR {a.id}</Ltr>}>
          <div className="flex flex-wrap items-center gap-1.5">
            <Chip tone={a.status === 'Accepted' ? 'ok' : 'neutral'} dot>
              {a.status === 'Accepted' ? 'התקבלה' : a.status}
            </Chip>
            {a.scope === 'course' && <Chip>אתר הלימוד</Chip>}
            {a.date && (
              <span className="text-xs text-t2" dir="ltr">
                {a.date}
              </span>
            )}
          </div>
          <p className="m-0 text-md">
            <IsoNode>{a.summary}</IsoNode>
          </p>
          <span dir="ltr" className="min-w-0 text-start text-sm text-t2 [overflow-wrap:anywhere]">
            {a.title_en}
          </span>
          <span className="flex min-h-touch items-center">
            <CodeLink to={{ path: a.path }} label="המסמך המלא (באנגלית)" />
          </span>
          {a.tables.length > 0 && (
            <div className="flex flex-wrap gap-2 [&_a]:min-h-touch">
              {a.tables.map((t) => (
                <TableChipLink key={t} k={t} byKey={byKey} />
              ))}
            </div>
          )}
          {a.tags && a.tags.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {a.tags.map((t) => (
                <Chip key={t}>{t}</Chip>
              ))}
            </div>
          )}
        </Fold>
      ))}
    </>
  );
}
