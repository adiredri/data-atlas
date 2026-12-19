const DRAFT_KEY = 'atlas.iqdraft.v1';

export const readDraft = (id: string): string => {
  try {
    return (JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Record<string, string>)[id] ?? '';
  } catch {
    return '';
  }
};

export const writeDraft = (id: string, text: string) => {
  try {
    const all = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Record<string, string>;
    if (text) all[id] = text.slice(0, 4000);
    else delete all[id];
    localStorage.setItem(DRAFT_KEY, JSON.stringify(all));
  } catch {
    /* private mode: the draft lives for this visit */
  }
};

export const LEVEL_LABEL = ['', 'בסיסי', 'בינוני', 'מתקדם', 'בכיר', 'ארכיטקט'] as const;
