import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from './cn';
import { useDevice } from './device';
import { Spinner } from './Spinner';
import { IsoNode } from './bidi';

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'brand' | 'outline';
export type ButtonSize = 'md' | 'sm';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-pri text-on-pri shadow-brand hover:bg-pri-2',
  secondary: 'bg-pri-s text-pri-ink hover:bg-pri-m',
  quiet: 'bg-transparent text-pri-ink hover:bg-pri-s',
  danger: 'bg-bad-s text-bad-ink hover:brightness-95',
  brand: 'bg-pri text-on-brand shadow-brand hover:bg-pri-2',
  /** round 7 (G10): the quiet bordered button for secondary actions in a container ("ענו בקול", "לכל החברים") instead of a tinted pill */
  outline: 'border-bd bg-s1 text-t1 shadow-1 hover:bg-fill-2',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  /** md is 36px on desktop and 44px on phone; sm is 32px, for dense desktop lists only (44px on phone) */
  size?: ButtonSize;
  /** shows a spinner and keeps the button's width, so layout never jumps */
  loading?: boolean;
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, icon, className, children, type = 'button', ...rest },
  ref,
) {
  const device = useDevice();
  // md is 36px on desktop and 44px on phone. sm (32px) is for dense desktop lists only, so on phone it is 44px too.
  const height =
    size === 'sm'
      ? device === 'phone'
        ? 'h-touch text-sm px-3 rounded-full'
        : 'h-ctl-sm text-sm px-3 rounded-full'
      : device === 'phone'
        ? 'h-touch text-base px-4 rounded-full'
        : 'h-ctl text-base px-4 rounded-full';
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'relative inline-flex select-none items-center justify-center gap-2 border border-transparent font-semibold whitespace-nowrap',
        'motion-spring hover-nudge hover-lift',
        'disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none',
        height,
        VARIANT[variant],
        className,
      )}
      {...rest}
    >
      <span className={cn('inline-flex items-center justify-center gap-2', loading && 'invisible')}>
        {icon}
        <IsoNode>{children}</IsoNode>
      </span>
      {loading && (
        <span className="absolute inset-0 inline-flex items-center justify-center">
          <Spinner />
          <span className="sr-only">טוען</span>
        </span>
      )}
    </button>
  );
});

/** A square icon-only button. `label` is required: it is the accessible name. */
export const IconButton = forwardRef<HTMLButtonElement, Omit<ButtonProps, 'children' | 'icon'> & { label: string; children: ReactNode }>(
  function IconButton({ label, children, className, variant = 'quiet', size = 'md', ...rest }, ref) {
    const device = useDevice();
    const box = device === 'phone' ? 'size-touch' : size === 'sm' ? 'size-ctl-sm' : 'size-ctl';
    return (
      <Button
        ref={ref}
        variant={variant}
        size={size}
        aria-label={label}
        title={label}
        className={cn(box, '!px-0 [&_svg]:size-5', variant === 'quiet' && 'bg-fill text-t1 hover:bg-pri-s hover-pop', className)}
        {...rest}
      >
        {children}
      </Button>
    );
  },
);
