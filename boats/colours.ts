const navy = '#194467';
const covers = [navy, '#244e5d', '#475971', navy, '#265c56', '#61403b', '#324d48', '#854836'];
const study = new Map([
  ['300,304', navy], ['436,220', '#244e5d'], ['473,230', '#854836'], ['359,557', navy],
  ['485,769', '#475971'], ['303,874', navy], ['331,1017', '#265c56'], ['445,1033', '#61403b'],
]);
const hulls = ['#faf8eb', '#f7f4e7', '#faf8eb', '#e0e7e3', '#f7f4e7', '#224559', '#345956', '#7d4339'];

export function colours(x: number, z: number) {
  const point = x + ',' + z;
  const seed = Math.round(Math.abs(x * 59 + z * 19)) % 997;
  const hull = study.has(point) ? hulls[0] : hulls[Math.floor(seed / 8) % hulls.length];
  const cover = study.get(point) ?? covers[seed % covers.length];
  return { hull, cover };
}
