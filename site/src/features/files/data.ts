import { content } from '@/content/client';
import { sharedFetch } from '@/content/sharedFetch';
import { buildProject, type Entry, type Meta, type Project } from './model';

let cache: Promise<Project> | undefined;

export function loadProject(): Promise<Project> {
  cache ??= content
    .all<Entry | Meta>('files-tree')
    .then((records) => {
      if (!records.length) throw new Error('files: the content build holds no file tree');
      return buildProject(records);
    })
    .catch((e: unknown) => {
      cache = undefined;
      throw e;
    });
  return cache;
}

export async function loadSource(src: string): Promise<string> {
  const res = await sharedFetch(`${import.meta.env.BASE_URL}content/${src}`);
  if (!res.ok) throw new Error(`files: ${src} answered ${res.status}`);
  return ((await res.json()) as { source: string }).source;
}
