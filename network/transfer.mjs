// Download a model in one request on healthy connections. When a stream
// breaks, keep the received prefix and request only the missing suffix.
// Resume only identity-encoded bytes with a strong validator or build digest.
export async function modelResponse(
  request,
  digest,
  send = fetch,
  pause = (delay) => new Promise((resolve) => setTimeout(resolve, delay)),
) {
  let chunks = [],
    offset = 0,
    length = 0,
    validator,
    headers;
  for (let attempt = 0; attempt < 4; attempt++) {
    request.signal.throwIfAborted();
    const abort = new AbortController();
    let timer;
    const arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => abort.abort(), 12000);
    };
    arm();
    try {
      const extra = new Headers(request.headers);
      if (offset) {
        extra.set('Range', 'bytes=' + offset + '-');
        if (validator) extra.set('If-Range', validator);
      }
      if (!AbortSignal.any) request.signal.addEventListener('abort', () => abort.abort(), { once: true });
      const signal = AbortSignal.any ? AbortSignal.any([abort.signal, request.signal]) : abort.signal;
      const response = await send(request, {
        headers: extra,
        signal,
        cache: attempt ? 'no-store' : request.cache,
      });
      if (response.status === 429 || response.status >= 500) {
        await response.body?.cancel();
        throw Error('Model temporarily unavailable');
      }
      if (offset && response.status === 416) {
        await response.body?.cancel();
        offset = 0;
        throw Error('Model range unavailable');
      }
      const etag = response.headers.get('etag');
      if (response.status === 206) {
        if (
          !offset ||
          (validator && etag !== validator) ||
          response.headers.has('content-encoding') ||
          response.headers.get('content-range') !== `bytes ${offset}-${length - 1}/${length}`
        ) {
          await response.body?.cancel();
          offset = 0;
          throw Error('Mismatched model range');
        }
      } else {
        if (response.status !== 200 || !response.body) return response;
        chunks = [];
        offset = 0;
        headers = new Headers(response.headers);
        length = headers.has('content-encoding') ? 0 : Number(headers.get('content-length'));
        validator = length > 0 && etag?.startsWith('"') ? etag : null;
        headers.delete('content-encoding');
        headers.delete('content-length');
      }
      const reader = response.body.getReader();
      for (;;) {
        arm();
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        offset += value.byteLength;
      }
      if (length && offset !== length) throw Error('Incomplete model');
      headers.set('content-length', String(offset));
      const model = new Blob(chunks);
      if (digest) {
        const bytes = await crypto.subtle.digest('SHA-256', await model.arrayBuffer());
        const hash = Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
        if (hash !== digest) {
          offset = 0;
          throw Error('Unexpected model revision');
        }
      }
      return new Response(model, { headers });
    } catch (error) {
      if (attempt === 3 || request.signal.aborted) throw error;
      if ((!validator && !digest) || offset >= length) offset = 0;
      clearTimeout(timer);
      await pause(400 * 2 ** attempt);
    } finally {
      clearTimeout(timer);
    }
  }
}
