// The service worker may not control the first navigation. Retry the complete
// read, including failures after the headers have arrived. Keep HTTP errors
// such as missing files visible immediately.
export async function readMap<T>(url: string | URL, decode: (response: Response) => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let transient = true;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
      if (!response.ok || !response.body) {
        transient = response.status >= 500 || response.status === 408;
        throw Error('Map download failed (' + response.status + ')');
      }
      return await decode(response);
    } catch (error) {
      if (!transient || attempt === 2 || !navigator.onLine) throw error;
      await new Promise((resolve) => setTimeout(resolve, 450 * 2 ** attempt));
    }
  }
}

export function unpackMap(url: string | URL) {
  return readMap(url, (response) =>
    new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(),
  );
}
