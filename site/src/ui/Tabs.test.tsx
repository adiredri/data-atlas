import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Tabs } from './Tabs';

const proto = Element.prototype as { scrollIntoView?: unknown };
const original = proto.scrollIntoView;
afterEach(() => {
  proto.scrollIntoView = original;
});

it('never scrolls the page to the tabs when the parent renders again', () => {
  const spy = vi.fn();
  proto.scrollIntoView = spy;
  const ui = () => <Tabs label="חלקים" value="a" onValueChange={() => {}} items={[{ value: 'a', label: 'א' }, { value: 'b', label: 'ב' }]} />;
  const { rerender } = render(ui());
  rerender(ui());
  expect(spy).not.toHaveBeenCalled();
});
