import type * as T from 'three';

export const WORLD_VERSION = 1 as const;

export const WORLD_LIMITS = {
  maxItems: 24,
  maxHashLength: 8192,
  maxLabelLength: 72,
  maxCoord: 18000,
  minY: -50,
  maxY: 1500,
  minScale: 0.2,
  maxScale: 5,
  minSwans: 1,
  maxSwans: 6,
  maxTotalSwans: 24,
  maxTotalInstances: 600,
  maxTotalSigns: 24,
  placeMaxXZ: 10,
  placeMinY: -1,
  placeMaxY: 15,
} as const;

export type WorldItemBase = {
  label: string;
  x: number;
  y: number;
  z: number;
  water: boolean;
  yaw: number;
  scale: number;
};

export type SwansWorldItem = WorldItemBase & {
  kind: 'swans';
  count?: number;
  buildHash?: undefined;
};

export type BuildWorldItem = WorldItemBase & {
  kind: 'build';
  buildHash: string;
  count?: undefined;
};

export type PlaceWorldItem = WorldItemBase & {
  kind: 'place';
  buildHash?: string;
  count?: undefined;
};

export type WorldItem = SwansWorldItem | BuildWorldItem | PlaceWorldItem;

export type World = {
  items: WorldItem[];
};

export type MountedWorld = {
  readonly animated: boolean;
  update(seconds: number, phase: number, reduced: boolean, tideY: number): void;
  dispose(): void;
  group: T.Group;
};
