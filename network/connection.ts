// HTTP responses are left alone on the dev server. Production stores only
// assets belonging to this build, after the first interactive frame.
export async function rememberMap() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  try {
    const workers = navigator.serviceWorker;
    const first = !workers.controller;
    const registration = await workers.register('/world-worker.js');
    if (!first && !registration.installing && !registration.waiting) return;
    const active = registration.waiting ?? registration.installing ?? (await workers.ready).active;
    if (!active) return;
    let claimed = workers.controller === active ? performance.now() : Infinity;
    const onClaim = () => {
      claimed = performance.now();
    };
    workers.addEventListener('controllerchange', onClaim, { once: true });
    const paths = new Set<string>();
    function record(entries: PerformanceEntry[]) {
      for (const entry of entries) {
        const url = new URL(entry.name);
        // Cancelled boat transfers must not restart during cache warm-up.
        if (url.pathname.endsWith('.glb') && !(entry as PerformanceResourceTiming).decodedBodySize) continue;
        if (url.origin === location.origin && url.pathname.startsWith('/assets/') && !url.search)
          paths.add(url.pathname);
      }
      if (paths.size && active?.state !== 'redundant') active?.postMessage({ visited: [...paths] });
      paths.clear();
    }
    // Include requests started before claim() that finish after it.
    const observer = new PerformanceObserver((list) =>
      record(list.getEntries().filter((e) => e.startTime < claimed)),
    );
    observer.observe({ type: 'resource', buffered: true });
    setTimeout(() => {
      observer.disconnect();
      workers.removeEventListener('controllerchange', onClaim);
    }, 60000);
  } catch {
    // Private browsing or low storage must never prevent rendering.
  }
}

// Chrome can call a good line 3g for the first second. Pass false where a wrong
// guess would cost more than the download.
export function constrained(minDownlink = 2, avoid3g = true) {
  const connection = (
    navigator as Navigator & {
      connection?: { saveData?: boolean; effectiveType?: string; downlink?: number };
    }
  ).connection;
  return (
    !navigator.onLine ||
    !!connection?.saveData ||
    connection?.effectiveType === 'slow-2g' ||
    connection?.effectiveType === '2g' ||
    (avoid3g && connection?.effectiveType === '3g') ||
    (connection?.downlink ?? Infinity) < minDownlink
  );
}
