// The blue roof west of the gangway. Local +Z faces the gangway and
// local -Z faces the tenant and guest spaces along the top of the bank.
export const officeSite = {
  x: -106.94,
  y: 4.036,
  z: -140.42,
  yaw: 0.655 + Math.PI / 2,
  width: 3.69,
  depth: 3.97,
};
export const iceSite = {
  x: officeSite.x - Math.sin(officeSite.yaw) * (officeSite.depth / 2 + 0.56),
  z: officeSite.z - Math.cos(officeSite.yaw) * (officeSite.depth / 2 + 0.56),
  yaw: officeSite.yaw + Math.PI,
};
export const guestLot = { x: -117.94, z: -137.6, yaw: 0.42, spacing: 2.83 };
