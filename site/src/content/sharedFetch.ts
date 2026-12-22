/** What the content readers need of a response. */
export type SharedResponse = Pick<Response, 'ok' | 'status'> & { json: () => Promise<unknown> };

const inPage = new Map<string, Promise<SharedResponse>>();

/**
 * `fetch` for the compiled content, once per address and page load. The lesson, arena and library readers each keep their own
 * index, and without this they each downloaded the manifest and the chunks they have in common. A failure is not kept, so a
 * retry asks the server again.
 */
export function sharedFetch(url: string): Promise<SharedResponse> {
  let p = inPage.get(url);
  if (!p) {
    p = fetch(url).then((res) => {
      if (!res.ok) inPage.delete(url);
      let body: Promise<unknown> | undefined;
      const json = () =>
        (body ??= (res.json() as Promise<unknown>).catch((e: unknown) => {
          inPage.delete(url);
          throw e;
        }));
      return { ok: res.ok, status: res.status, json };
    });
    inPage.set(url, p);
    p.catch(() => inPage.delete(url));
  }
  return p;
}
