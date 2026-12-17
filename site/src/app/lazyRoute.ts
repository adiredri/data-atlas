import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/** A lazy route component that can also be fetched ahead of time (hover or focus on a link to it). */
export type PreloadableRoute<P> = LazyExoticComponent<ComponentType<P>> & { preload: () => Promise<unknown> };

/**
 * `lazy()` plus `preload()`. The loader runs once: React and the preload share the same promise, so a
 * prefetch on hover makes the later click render at once instead of showing the skeleton.
 */
export function lazyRoute<P>(load: () => Promise<{ default: ComponentType<P> }>): PreloadableRoute<P> {
  let pending: Promise<{ default: ComponentType<P> }> | undefined;
  const once = () => (pending ??= load());
  const component = lazy(once) as PreloadableRoute<P>;
  component.preload = () => once().catch(() => {
    pending = undefined; // a failed fetch (offline) may be retried on the next hover
  });
  return component;
}
