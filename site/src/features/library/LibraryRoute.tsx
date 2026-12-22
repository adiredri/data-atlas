import { useEffect, type MouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Modal, PhoneNavBar, useDevice, usePhone } from '@/ui';
import { LibraryView } from './LibraryPage';
import { libraryHref } from './memory';
import { PhoneTerm } from './PhoneTerm';
import { BackToLibrary, TermView } from './TermPage';

/**
 * Both /library and /term/:id come here, as one page that stays mounted when you move between them (`stableKey` in the
 * manifest). On a phone, and on a direct link, an entry is a page of its own. On a desktop, reached from inside the app (a
 * lesson, a "see also" chip, the palette), it floats as a wide sheet over the library, which is still there behind it with its
 * filters, its scroll and its pick; closing the sheet goes back to where you were.
 */
export default function LibraryRoute({ params }: { params: Record<string, string | undefined> }) {
  const id = params.id;
  const device = useDevice();
  const { key } = useLocation();
  const asSheet = id !== undefined && device === 'desktop' && key !== 'default';
  // two fixed slots, so the library is the same element whether or not a sheet is open over it
  // a direct link on a desktop is the library with that entry open (no page of its own)
  const inLibrary = id !== undefined && device === 'desktop' && key === 'default';
  return (
    <>
      {id === undefined || asSheet || inLibrary ? <LibraryView {...(id !== undefined ? { sheetId: id } : {})} /> : null}
      {id === undefined || inLibrary ? null : asSheet ? <TermSheet id={id} /> : <TermPageBody id={id} device={device} />}
    </>
  );
}

function TermPageBody({ id, device }: { id: string; device: ReturnType<typeof useDevice> }) {
  // a page of its own starts at the top, wherever the list was scrolled to
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  const phone = usePhone();
  if (phone) return <PhoneTerm key={id} id={id} />;
  return (
    <div className="mx-auto grid max-w-entry gap-4 pb-8">
      {device === 'phone' ? <PhoneNavBar title="ערך במילון" to={libraryHref()} backLabel="חזרה למילון" /> : <nav aria-label="ניווט"><BackToLibrary /></nav>}
      <TermView id={id} />
    </div>
  );
}

/** One step back in history when this visit has one (the library, or the lesson it was opened from); else the library. */
function useCloseSheet() {
  const navigate = useNavigate();
  return () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx;
    if (typeof idx === 'number' && idx > 0) navigate(-1);
    else navigate(libraryHref(), { replace: true });
  };
}

function TermSheet({ id }: { id: string }) {
  const navigate = useNavigate();
  const close = useCloseSheet();
  // a link inside the sheet swaps its entry instead of stacking another sheet, so one close always leaves the sheets
  const swap = (e: MouseEvent<HTMLDivElement>) => {
    const a = (e.target as HTMLElement).closest('a');
    const href = a?.getAttribute('href') ?? '';
    if (!a || !/^\/term\/[^/?#]+/.test(href) || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    navigate(href, { replace: true });
  };
  return (
    <Modal open onOpenChange={(o) => !o && close()} title="ערך במילון" hideTitle className="term-sheet">
      <div className="term-scroll scroll-start" onClickCapture={swap}>
        <TermView id={id} />
      </div>
    </Modal>
  );
}
