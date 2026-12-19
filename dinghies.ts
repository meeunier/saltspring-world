import { dinghyDock, tenders, trim, yaw } from './boats/tenders';
import * as T from 'three';
import { Model } from './model';

export { dinghyDock };

export function buildDinghyDock(floats: T.Group) {
  const root = new T.Group();
  root.name = 'Dinghy dock';
  root.position.set(dinghyDock.x, 0, dinghyDock.z);
  root.rotation.y = yaw;
  const dock = new Model();
  dock.box(0, 0.16, 0, 15, 0.54, 2.15, trim);
  dock.box(0, 0.49, 0, 15, 0.16, 2.23, '#a58a69');
  for (let i = 0; i < 75; i++)
    dock.box(i * 0.2 - 7.4, 0.577, 0, 0.192, 0.024, 2.21, i % 3 ? '#c5ac8d' : '#bda387');
  for (const side of [-1, 1]) {
    dock.box(0, 0.424, side * 1.132, 15, 0.205, 0.104, '#e8e3d6');
    for (let i = -7; i <= 7; i += 2) {
      dock.post(i, 0.646, side, 0.07, 0.111, trim);
      dock.box(i, 0.706, side, 0.31, 0.04, 0.063, trim);
    }
  }
  dock.bake(root);
  const line = new T.MeshLambertMaterial({ color: '#b99962' });
  for (const { painter } of tenders)
    root.add(new T.Mesh(new T.TubeGeometry(painter, 6, 0.017, 5), line));
  floats.add(root);
  return tenders.map(({ site }) => site);
}
