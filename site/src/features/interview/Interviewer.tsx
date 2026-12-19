/**
 * The illustrated interviewer (round 8, T3): a man of about forty in a suit and tie, drawn in `public/interview/interviewer.svg`.
 * Decorative: the name is written beside it. The same face is used wherever the interview room speaks, so the person you
 * practise with is recognisable.
 */
export function Interviewer({ size = 40 }: { size?: number }) {
  return <img src={`${import.meta.env.BASE_URL}interview/interviewer.svg`} alt="" width={size} height={size} decoding="async" className="shrink-0 rounded-full" />;
}
