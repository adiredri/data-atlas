import { useEffect } from 'react';

/** A phone screen with its own header row (no PhoneNavBar): the shell's top bar steps aside while the screen is shown. */
export function useHideTopBar() {
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-phone-bar', '');
    return () => root.removeAttribute('data-phone-bar');
  }, []);
}
