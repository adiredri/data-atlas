export const OPEN_SEARCH = 'atlas:open-search';

/** Opens the search of the whole site. A phone screen with its own bar has no shell top bar, so its search button calls this. */
export function openSearch(): void {
  window.dispatchEvent(new Event(OPEN_SEARCH));
}
