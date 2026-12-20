import * as T from 'three';

// Follow the channel just outside the marina fingers. Distances along the track
// are measured from amidships, positive towards the bow.
export const route = new T.CatmullRomCurve3(
  [
    [150, 136],
    [129, 86],
    [126, 54],
    [144, 40],
    [168, 66],
    [202, 154],
    [216, 211],
    [198, 229],
    [175, 207],
  ].map(([x, z]) => new T.Vector3(x, 0, z)),
  true,
);
const length = route.getLength();
export const speed = (5 * 1852) / 3600;
export const fraction = (metres: number) => T.MathUtils.euclideanModulo(metres / length, 1);
