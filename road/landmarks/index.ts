import type * as T from 'three';
import { car } from '../../downtown/car.ts';
import type { Model } from '../../model.ts';
import type { Point } from '../../roads/network.ts';
import { frame } from '../places.ts';
import type { Setting } from '../scenery.ts';
import { burgoyne } from './burgoyne.ts';
import { fire } from './fire.ts';
import { hall } from './hall.ts';
import { Joinery } from './joinery.ts';
import { mary } from './mary.ts';
import { paul } from './paul.ts';
import type { Here, Landmark } from './site.ts';

export const places: Landmark[] = [hall, fire, mary, paul, burgoyne];

export function landmarks({ ground, obstacles, line }: Setting) {
  const pieces: [number, number, (m: Model, group: T.Group) => void][] = [];
  const yards: Point[][] = [], stretches: [number, number][] = [];
  for (const place of places) {
    const to = frame(place), [cx, cz] = to(place.view.x, place.view.z);
    const y: Here['y'] = (x, z) => ground(...to(x, z)) - place.ground;
    const mine = place.yards.map((yard) => yard.map(([x, z]) => to(x, z)));
    yards.push(...mine);
    const along = mine.flat().map(([x, z]) => line.nearest(x, z).s);
    stretches.push([Math.min(...along) - 4, Math.max(...along) + 4]);
    pieces.push([cx, cz, (m, group) => {
      const j = new Joinery();
      place.build({
        j, y,
        shrub(x, z, w, h, colour) {
          const [u, v] = to(x, z);
          m.shrub(u, ground(u, v) + h * 0.38, v, w, h, w, colour, x * 7 + z);
        },
        car(x, z, colour, yaw, model) {
          const [u, v] = to(x, z);
          car(m, u, ground(u, v), v, colour, place.yaw + yaw, { noseIn: true, model });
        },
        solid(x0, z0, x1, z1, h) {
          const [a, b, c, d] = [to(x0, z0), to(x1, z0), to(x1, z1), to(x0, z1)];
          obstacles.roof(a, b, c, place.ground + h);
          obstacles.roof(a, c, d, place.ground + h);
        },
      });
      const [ox, oz] = place.at, built = j.bake(group, ox, place.ground, oz, place.yaw);
      built.name = place.name;
      place.finish?.(built, y);
    }]);
  }
  return { yards, stretches, pieces };
}
