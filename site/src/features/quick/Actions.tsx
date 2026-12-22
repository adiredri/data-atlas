import type { ReactNode } from 'react';
import { PhoneActionBar, usePhone } from '@/ui';

/** The main buttons of a page: at the thumb on a phone, at the end of the page elsewhere. */
export function Actions({ children }: { children: ReactNode }) {
  return usePhone() ? (
    <>
      <div aria-hidden="true" className="h-20" />
      <PhoneActionBar>{children}</PhoneActionBar>
    </>
  ) : (
    <div className="flex gap-2">{children}</div>
  );
}
