import { useEffect } from 'react';

/** A phone screen that draws its own first row (search and filter) takes the place of the shell's top bar (tokens.css). */
export function useOwnTopRow() {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-phone-bar', '');
    return () => root.removeAttribute('data-phone-bar');
  }, []);
}
