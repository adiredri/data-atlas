import { cn } from './cn';

/** First letter of the name (or `?`), for the avatar when there is no picture. Latin letters are upper-cased. */
export function initialOf(name: string): string {
  const ch = Array.from(name.trim())[0];
  return ch ? ch.toUpperCase() : '?';
}

const SIZES = { sm: 'size-7 text-xs', md: 'size-9 text-sm', lg: 'size-14 text-xl' } as const;

/**
 * A round profile picture. With `src` it shows the image; otherwise the person's initial on navy.
 * The image is decorative: the name is always written next to it or on the button that holds it.
 */
export function Avatar({ name, src, size = 'md', className }: { name: string; src?: string | null; size?: keyof typeof SIZES; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-pri font-display font-bold text-on-pri', SIZES[size], className)}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initialOf(name)}
    </span>
  );
}
