import { parse } from 'yaml';
import raw from '../../../../course/guide/areas.yaml?raw';

export interface GuidePart {
  label: string;
  to: string;
  text: string;
}

export interface GuideArea {
  id: string;
  title: string;
  what: string;
  who: string;
  start: { label: string; to: string };
  parts: GuidePart[];
}

/** The guide, written in `course/guide/areas.yaml` (one entry per area; a test fails when one is missing). */
export const GUIDE: GuideArea[] = (parse(raw) as { areas: GuideArea[] }).areas;
export const GUIDE_BY_ID = new Map(GUIDE.map((g) => [g.id, g]));
