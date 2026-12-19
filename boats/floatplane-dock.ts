import { across, otterBerths, station } from './government-dock.ts';

export const pontoon = 1.55,
  floatRadius = 0.51,
  rubRail = 0.14;

export const berths = otterBerths.map((b) => {
  const edge = pontoon + floatRadius + rubRail;
  const origin = station(b.station - b.width / 2 - edge, -b.reach);
  return {
    ...b,
    origin,
    edge,
    centre: origin.clone().addScaledVector(across, 6.6),
  };
});
export const dockCentre = berths[0].centre.clone().lerp(berths[1].centre, 0.5);
export const otterCentre = berths[0].centre;
