export const FILES_PATH = '/project/files';
export const fileHref = (path: string) => (path ? `${FILES_PATH}?p=${encodeURIComponent(path).replace(/%2F/g, '/')}` : FILES_PATH);
export const trailHref = (id: string, step: number) => `${FILES_PATH}?trail=${encodeURIComponent(id)}&step=${step}`;
