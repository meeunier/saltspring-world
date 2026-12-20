import { Group, type Scene, type Vector3 } from 'three';
import { Model } from '../model';
import { farms, standPose, type Ground } from './layout';
import { farmStand } from './model';

export function farmScenery(scene: Scene) {
  const models = new Map<number, Group>();
  return (eye: Vector3, ground: Ground) => {
    // Build only the stands approached at street level, outside the Ganges visibility group.
    farms.forEach((stand, i) => {
      let group = models.get(i);
      if ((stand.x - eye.x) ** 2 + (stand.z - eye.z) ** 2 + eye.y ** 2 > 500 ** 2) {
        if (group) group.visible = false;
        return;
      }
      if (!group) {
        const { x, y, z, angle } = standPose(stand, ground);
        const model = new Model();
        farmStand(model, stand.kind, Math.round(x * 31 + z));
        // Follow the grade under each clump, including on the coarse outer island mesh.
        const sin = Math.sin(angle), cos = Math.cos(angle);
        for (const side of [-1, 1]) {
          for (let j = 0; j < 7; j++) {
            const u = side * (1.55 + 0.22 * Math.sin(x + j));
            const v = j * 0.29 - 1;
            const h = ground(x + u * cos + v * sin, z - u * sin + v * cos) - y;
            if (j < 4) {
              model.shrub(u, h + 0.21, v, 0.74, 0.8, 0.68, j % 2 ? '#68833b' : '#476636', j);
            } else {
              model.grass(u, h + 0.11, v, 0.55, 0.42, 0.52, '#939c48', j);
              model.flower(u, h + 0.28, v, 0.13, 0.17, 0.13, j % 2 ? '#fff1da' : '#f1be51', j);
            }
          }
        }
        group = new Group();
        group.name = stand.name;
        group.position.set(x, y, z);
        group.rotation.y = angle;
        model.bake(group);
        models.set(i, group);
        scene.add(group);
      }
      group.visible = true;
    });
  };
}
