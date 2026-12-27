// Share the inlined horizon across the shop, estate and Fulford chunks.
// Resolve it lazily so geometry-only builds do not need a browser URL.
export const reflectionUrl = () => new URL('./reflection.webp', import.meta.url).href;
