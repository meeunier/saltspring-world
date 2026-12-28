// The Netlify footer in analytics/posthog-footer.html decodes these tuples.
// Only send public stop keys resolved by the map, never the incoming hash.
type UsageTuple =
  | ['i', detailedOpening: number]
  | ['l', initialLink: number]
  | ['d', stop: string, group?: number] // -1 for mode changes, empty stop to cancel
  | ['c'] // shared view or preview resolved
  | ['r', enter: 1, riding: number]
  | ['r', progress: 2, milestone: number, pad: number]
  | ['r', exit: 3, metres: number]
  | ['R', ability: 0 | 2 | 3] // sound, wheelie, rescue
  | ['R', changeView: 1, cockpit: number]
  | ['R', mount: 4, vehicle: string, area: string, source: 0 | 6 | 7]
  | ['R', move: 5, area: string, transition: 0 | 1 | 2]
  | ['p', surface: number]
  | ['s', pin: number, native: number, outcome: string]
  | ['w', storefront: number, kindOrShop: string, count?: number]
  | ['e', failureStage: number]
  | ['g']; // requested GPU unavailable

declare global {
  interface Window {
    __ssw?: ((event: UsageTuple) => void) | UsageTuple[];
  }
}

export function usage(...event: UsageTuple) {
  try {
    const sink = (window.__ssw ??= []);
    if (typeof sink === 'function') sink(event);
    else if (sink.length < 64) sink.push(event);
  } catch { /* An unavailable analytics script must not interrupt the map. */ }
}
