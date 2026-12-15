import { termCard } from "./srs";

/** The few glossary fields that choosing new review cards needs. */
export interface PickableTerm {
  id: string;
  tier: 1 | 2 | 3;
  domains: string[];
  lessons?: string[];
}

export interface PickOptions {
  /** only terms of this glossary domain */
  domain?: string | null;
  /** how many cards to return */
  limit?: number;
  /** terms of lessons the learner has completed come first */
  doneLessons?: ReadonlySet<string>;
}

/**
 * Chooses glossary terms that are not yet spaced-repetition cards. Order: terms taught in a lesson the learner finished,
 * then core terms (tier 1) before common (2) and advanced (3), then terms that some lesson teaches, then the id so the
 * order is stable between visits. Returns card ids (`t:<term>`).
 */
export function pickNewTerms(
  glossary: readonly PickableTerm[],
  knownCards: ReadonlySet<string>,
  opts: PickOptions = {},
): string[] {
  const { domain = null, limit = 10, doneLessons } = opts;
  const rank = (t: PickableTerm) =>
    [
      doneLessons && t.lessons?.some((l) => doneLessons.has(l)) ? 0 : 1,
      t.tier,
      t.lessons?.length ? 0 : 1,
    ] as const;
  return glossary
    .filter(
      (t) =>
        !knownCards.has(termCard(t.id)) &&
        (!domain || t.domains.includes(domain)),
    )
    .sort((a, b) => {
      const ra = rank(a);
      const rb = rank(b);
      for (let i = 0; i < ra.length; i++)
        if (ra[i] !== rb[i]) return ra[i]! - rb[i]!;
      return a.id.localeCompare(b.id);
    })
    .slice(0, limit)
    .map((t) => termCard(t.id));
}
