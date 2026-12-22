import { useEffect, useState } from 'react';
import type { MarkIcon } from './EntryMark';

export type IconMap = Record<string, MarkIcon>;

let pending: Promise<IconMap> | undefined;

/** The brand marks the glossary uses, as two lazy chunks. See scripts/gen-library-icons.mjs. */
export function loadIcons(): Promise<IconMap> {
  pending ??= Promise.all([import('./icons.data.json'), import('./icons.color.json')])
    .then(([mono, colour]) => ({ ...(mono.default as IconMap), ...(colour.default as IconMap) }))
    .catch(() => ({}));
  return pending;
}

/**
 * Empty until the chunk arrives; cards show a monogram meanwhile. With `start` false the chunk waits, so a page can let its
 * own data use the connection first (the library starts it once the glossary is in).
 */
export function useIcons(start = true): IconMap {
  const [icons, setIcons] = useState<IconMap>({});
  useEffect(() => {
    if (!start) return;
    let live = true;
    void loadIcons().then((m) => live && setIcons(m));
    return () => {
      live = false;
    };
  }, [start]);
  return icons;
}
