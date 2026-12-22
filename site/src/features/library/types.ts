/** One glossary or library entry as tools/course_ci writes it (course/glossary/terms/<id>.yaml plus `has_long`). */
export type EntryKind = 'term' | 'tool' | 'language' | 'format' | 'role';

export interface GlossaryTerm {
  id: string;
  en: string;
  he: string;
  kind: EntryKind;
  /** ids from glossary/domains.yaml; the first one sets the card colour */
  domains: string[];
  /** 1 core, 2 common, 3 advanced or niche: an editorial popularity rank (see course/glossary/README.md) */
  tier: 1 | 2 | 3;
  icon: string | null;
  /** the lucide icon drawn when there is no brand mark */
  glyph?: string;
  aliases: string[];
  short: string;
  long?: string | null;
  has_long?: boolean;
  lessons?: string[];
  see?: string[];
  /** a concrete scenario in the org (course/AUTHORING-examples.md); markdown-lite: **bold** and `code` */
  example?: string;
  /** who appears in the example, resolved by the build from course/org/people.yaml */
  example_people?: Array<{ id: string; name: string; role: string }>;
  in_project?: boolean;
  used_by_site?: boolean;
  status?: string;
  verified?: string;
}

/** The extended entry: the build renders the six Hebrew sections to sanitised HTML. */
export interface LibraryEntry {
  id: string;
  html: string;
}

export interface GlossaryDomain {
  id: string;
  he: string;
  en: string;
  /** one of the lifecycle colours: entry, source, ingestion, storage, processing, serving, career, cross */
  stage: string;
}
