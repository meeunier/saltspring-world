// Give the browser a chance to paint and process gestures while assembling
// full detail behind an active overview. Offline baking has no frame budget.
export async function yieldToInput() {
  if (typeof window === 'undefined') return;
  await new Promise<void>(resolve => setTimeout(resolve, 0));
}
