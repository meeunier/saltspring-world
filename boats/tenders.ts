import { fleet } from '@boat-catalog/map-fleet';
import * as T from 'three';

import { dinghyDock } from './dinghy-dock.ts';
export { dinghyDock };
export const yaw = -0.65,
  trim = '#283941';

const positions: [number, number, string, number][] = [
  [-5.94, -1, '#d3d6d3', 0.12],
  [-3.45, -1, '#faf7e9', -0.13],
  [0.81, -1, '#bd4836', 0.06],
  [3.1, -1, '#dadcd8', -0.05],
  [5.77, -1, '#c4cbd0', -0.21],
  [-4.86, 1, '#354c58', 1.53],
  [4.9, 1, '#edeee9', 0.06],
];

// The painters use local coordinates on the dock. The hulls share the
// same world-space instancing batch as the rest of the harbour.
export const tenders = positions.map(([x, side, hull, angle]) => {
  const { length, stem } = fleet.tender;
  const heading = (side < 0 ? 0 : Math.PI) + angle;
  const reach = Math.abs(Math.cos(heading)) * length / 2 + Math.abs(Math.sin(heading)) * fleet.tender.beam / 2;
  const centre = new T.Vector3(x, 0, side * (1.35 + reach));
  const world = centre.clone().applyEuler(new T.Euler(0, yaw, 0));
  const site = {
    key: 'tender' as const,
    x: world.x + dinghyDock.x,
    z: world.z + dinghyDock.z,
    yaw: yaw + heading,
    hull,
    cover: trim,
  };
  const bowX = x + Math.sin(heading) * length / 2;
  const cleat = Math.round((bowX + 7) / 2) * 2 - 7;
  const painter = new T.QuadraticBezierCurve3(
    new T.Vector3(cleat, 0.695, side),
    new T.Vector3(bowX, 0.29, side * 1.22),
    new T.Vector3(0, stem, length / 2 - 0.05).applyEuler(new T.Euler(0, heading, 0)).add(centre),
  );
  return { site, painter };
});
