type Rect = { left: number; top: number; right: number; bottom: number };
const positions = [
  'above',
  'below',
  'left',
  'right',
  'aboveLeft',
  'aboveRight',
  'belowLeft',
  'belowRight',
] as const;
export type Position = (typeof positions)[number];
type Pin = { x: number; y: number; width: number; height: number; previous?: Position };
type Placement = { label: Rect; stem: Rect; angle: number; length: number; choice: Position };
const gap = 7,
  radius = 6,
  reach = 24;

function overlaps(a: Rect, b: Rect) {
  return a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;
}

function dot({ x, y }: Pin) {
  return { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
}

function candidate(pin: Pin, choice: Position, screenWidth: number): Placement {
  const { x, y, width, height } = pin;
  // Keeping each line horizontal or vertical lets us reserve its entire length as a rectangle.
  const stem = dot(pin);
  let left, top, angle;
  if (choice === 'left' || choice === 'right') {
    top = y - height / 2;
    left = choice === 'left' ? x - reach - width : x + reach;
    angle = choice === 'left' ? 90 : -90;
    if (choice === 'left') stem.left = left + width;
    else stem.right = left;
  } else {
    const above = choice.startsWith('above');
    const offset = choice.endsWith('Left') ? width - 18 : choice.endsWith('Right') ? 18 : width / 2;
    left = Math.max(gap, Math.min(screenWidth - width - gap, x - offset));
    // The visible pill is inset 6px inside the 44px touch target.
    const distance = offset === width / 2 ? reach : reach + 8;
    top = above ? y - height - distance + 6 : y + distance - 6;
    angle = above ? 180 : 0;
    if (above) stem.top = top + height;
    else stem.bottom = top;
  }
  const length = angle % 180 === 0 ? stem.bottom - stem.top : reach;
  return { choice, length, label: { left, top, right: left + width, bottom: top + height }, stem, angle };
}

export function layoutPins<P extends Pin>(
  pins: P[],
  controls: Rect[],
  width: number,
  height: number,
  limit: number,
) {
  const placed = new Map<P, Placement>();
  const occupied = controls.slice();
  const inside = (r: Rect) =>
    r.left >= gap && r.top >= gap && r.right <= width - gap && r.bottom <= height - gap;
  const visible = pins.filter((p) => inside(dot(p)));
  for (const [i, pin] of visible.entries()) {
    if (placed.size >= limit) break;
    const { x, y, previous } = pin;
    // Leave space for adjacent destinations before choosing a side. Two
    // entrances on the same building often fit best facing away from each other.
    const neighbours = visible.slice(0, limit).filter((p) => p !== pin);
    const nearby = neighbours.find((p) => Math.abs(p.x - x) < 70 && Math.abs(p.y - y) < 32);
    const outward = nearby && (nearby.x < x ? 'right' : 'left');
    let best: Placement | undefined;
    for (const choice of [previous, outward, ...positions] as const) {
      if (!choice) continue;
      const option = candidate(pin, choice, width);
      const { label, stem, angle } = option;
      if (!inside(label) || !inside(stem)) continue;
      if (angle % 180 === 0 && (x < label.left + 16 || x > label.right - 16)) continue;
      if (occupied.some((r) => overlaps(label, r) || overlaps(stem, r))) continue;
      best ??= option;
      if (i < limit && neighbours.some((p) => overlaps(label, dot(p)) || overlaps(stem, dot(p)))) continue;
      best = option;
      break;
    }
    if (best) {
      placed.set(pin, best);
      occupied.push(best.label, best.stem);
    }
  }
  return placed;
}
