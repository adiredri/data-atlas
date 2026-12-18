/*
  What the library looked like the last time it was on screen: its filters (the query string of /library) and the entry picked
  in the list. An entry sheet is a route of its own (/term/:id) whose address has no filters, and a sheet opened from a lesson
  has no library behind it yet, so both read this instead of the address bar. It lives for the visit only.
*/
let search = '';
let pick: { key: string; id: string } | null = null;

export const libraryMemory = {
  get search() {
    return search;
  },
  set search(v: string) {
    search = v;
  },
  get pick() {
    return pick;
  },
  set pick(v: { key: string; id: string } | null) {
    pick = v;
  },
};

/** the address the library had, for a close button or a link that goes "back to the library" */
export const libraryHref = () => (search ? `/library?${search}` : '/library');
