import * as T from 'three';

// Sewn panels between radial ribs. A vent at the crown, a tensioned
// perimeter hem and a dark cloth underside above the picnic tables.
export function parasol(radius: number, rise: number, ribs: number) {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  function skin(start: number, end: number, lift: number, inner: boolean) {
    const rows = 6,
      columns = 8;
    for (let side = 0; side < ribs; side++) {
      const edge = (i: number) =>
        new T.Vector3(Math.sin((i * 2 * Math.PI) / ribs), 0, Math.cos((i * 2 * Math.PI) / ribs));
      const a = edge(side),
        b = edge(side + 1);
      for (let j = 0; j <= rows; j++) {
        const t = start + ((end - start) * j) / rows;
        for (let k = 0; k <= columns; k++) {
          const fold = Math.sin((k * Math.PI) / columns);
          const p = a
            .clone()
            .lerp(b, k / columns)
            .multiplyScalar(t * radius);
          const y =
            rise * (0.5 - t) + lift - 0.068 * fold * t - 0.042 * Math.sin(t * Math.PI) + (inner ? -0.012 : 0);
          const brightness =
            (inner ? 0.47 : 1) *
            (k === 0 || k === columns ? 0.69 : 0.84 + 0.16 * fold) *
            (j === rows ? 0.71 : 1);
          positions.push(p.x, y, p.z);
          colors.push(brightness, brightness, brightness);
          if (j && k) {
            const n = positions.length / 3 - 1,
              u = n - columns - 1;
            if (!inner) indices.push(u - 1, n - 1, n, u - 1, n, u);
            else indices.push(u - 1, n, n - 1, u - 1, u, n);
          }
        }
      }
    }
  }
  for (const underside of [false, true]) {
    skin(0.115, 1, 0, underside);
    skin(0.002, 0.214, 0.066, underside);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.canvas = true;
  return geo;
}
