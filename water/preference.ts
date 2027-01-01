// Phones keep the plain water until the waves have been timed on them.
// Compare the two anywhere with ?water=spectral and ?water=plain.
export function spectralWater(params: URLSearchParams, phone = false) {
  const water = params.get('water');
  return water === 'spectral' || (!phone && water !== 'plain');
}
