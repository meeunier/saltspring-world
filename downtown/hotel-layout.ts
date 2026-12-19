export const yaw = 1.142,
  east = Math.sin(yaw),
  south = Math.cos(yaw);

export function hotelCourt(x: number, z: number) {
  const across = (x + 197) * south - (z + 169) * east;
  const depth = (x + 197) * east + (z + 169) * south;
  return across > -29 && across < 21 && depth > 13 && depth < 46;
}

export function hotelFootprint(x: number, z: number) {
  return Math.hypot(x + 210, z + 162) < 9;
}
