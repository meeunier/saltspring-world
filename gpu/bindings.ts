import type { Color, Material, Matrix3, Matrix4, Object3D, Texture, Uniform } from 'three';
import type { Network } from '../roads/network.ts';

type Channel<T> = { value: T };
type Image = Channel<Texture>;
export type Finish =
  | { type: 'road'; index: () => Texture; streets: Network; turf: Texture }
  | { type: 'foliage'; tree: boolean }
  | { type: 'fern' | 'grass' | 'car' | 'hotel' | 'coat' | 'halo' | 'flag' }
  | {
      type: 'pasture';
      time: Channel<number>;
      growth: Channel<number>;
      shadowStrength: Channel<number>;
      shadow: Channel<Texture | null>;
      projection: Channel<Matrix4>;
    }
  | { type: 'otter-hair'; wet: Channel<number> }
  | { type: 'otter-eye'; light: Channel<number> }
  | { type: 'otter-drop' | 'otter-nose' }
  | { type: 'sash'; light: Color }
  | { type: 'facade'; baked: Texture; wood: Texture; sky: Texture; phase: Channel<number>; yard: number }
  | {
      type: 'fulford';
      kind: string;
      root: Object3D;
      ground: boolean;
      timber: boolean;
      mapped: boolean;
      shore: Image;
      cladding: Image;
      floor: Image;
      faces: Image;
    }
  | { type: 'bank'; tide: Channel<number> }
  | { type: 'trawler'; shadeMap: Texture; projection: Matrix3 };

// Keep live texture and uniform references out of serialised material.userData.
// Importing these descriptions does not download the WebGPU renderer.
export const waterline = { value: 0 };
export const finishes = new WeakMap<Material, Finish>();
export const coverageByMaterial = new WeakMap<Material, Uniform<number>>();
export const paintByMaterial = new WeakMap<Material, 'land' | 'facade' | 'detail' | 'shore'>();
