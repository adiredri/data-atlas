import { IsoNode, Ltr } from '@/ui';

/** Hebrew text with `code words` between backticks: each is shown in the code font, left to right. */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/`([^`]+)`/).map((part, i) =>
        i % 2 ? (
          <Ltr key={i} mono>
            {part}
          </Ltr>
        ) : (
          <IsoNode key={i}>{part}</IsoNode>
        ),
      )}
    </>
  );
}
