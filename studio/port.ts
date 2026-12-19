import * as T from 'three/webgpu';
import {
  attribute,
  cameraPosition,
  cos,
  cross,
  dot,
  dFdx,
  dFdy,
  exp,
  float,
  floor,
  fract,
  max,
  min,
  mix,
  normalize,
  positionGeometry as p,
  positionLocal,
  positionWorld,
  screenCoordinate,
  screenSize,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  varying,
  vec2,
  vec3,
  vec4,
  colorSpaceToWorking,
} from 'three/tsl';
import { fir, maple } from '../foliage';
import type { openingScene } from '../overview/view';

// The opening GLSL writes display RGB directly. Node materials use linear RGB.
function painted() {
  return new T.MeshBasicNodeMaterial({ side: T.DoubleSide });
}
const hazeColour = vec3(0.76, 0.87, 0.92);
const delta = cameraPosition.sub(positionWorld);
const haze = float(1).sub(exp(dot(delta, delta).mul(-0.000000078)));
const spin = (angle: T.Node<'float'>, point: T.Node<'vec2'>) =>
  vec2(dot(point, vec2(cos(angle), sin(angle))), dot(point, vec2(sin(angle).negate(), cos(angle))));
const hash = (point: T.Node<'vec2'>) => fract(fract(dot(point, vec2(0.06711, 0.00584))).mul(52.982));

export function portOverview(view: Awaited<ReturnType<typeof openingScene>>) {
  const { ground, buildings, fixed, docks, stand } = view.meshes;
  const tide = uniform(0),
    light = uniform(1);
  const normal = normalize(cross(dFdx(positionWorld), dFdy(positionWorld)));
  const sun = max(0, dot(normal, normalize(vec3(-0.82, 0.84, 0.59))));
  const paint = (rgb: T.Node<'vec3'>) =>
    colorSpaceToWorking(
      vec4(mix(rgb.mul(sun.mul(0.57).add(0.65)), hazeColour, haze).mul(light), 1),
      T.SRGBColorSpace,
    );

  const land = painted();
  land.positionNode = vec3(p.x, max(p.y, tide), p.z);
  const site = positionWorld.xz;
  const coord = site.add(vec2(680, 830)).div(1700);
  const extent = min(coord, coord.oneMinus());
  const village = smoothstep(0, 0.08, min(extent.x, extent.y));
  // WebGL ignores flipY for ImageBitmap. WebGPU honours it.
  const streets = view.streets.clone();
  streets.flipY = false;
  const street = mix(vec3(0.15, 0.29, 0.22), texture(streets, coord.clamp()).rgb, village);
  const rock = hash(floor(site.mul(0.38)));
  const edge = varying(p.y).add(rock.sub(0.5).mul(1.65));
  const gravel = vec3(0.65, 0.58, 0.46).mul(rock.mul(0.68).add(0.64));
  const grain = hash(vec2(screenCoordinate.x, screenSize.y.sub(screenCoordinate.y)));
  const shore = mix(gravel, street.mul(vec3(1.11, 0.98, 0.85)), smoothstep(0.8, 2.4, edge)).mul(
    grain.mul(0.12).add(0.94),
  );
  const depth = tide.sub(edge);
  const ripple = sin(
    site.y
      .mul(2.7)
      .add(sin(site.x.mul(1.32)))
      .add(sin(site.y.mul(4.3).add(site.x.mul(0.52)))),
  );
  const sea = mix(
    vec3(0.23, 0.56, 0.51),
    vec3(0.058, 0.275, 0.38),
    smoothstep(0, 6, depth.add(ripple.mul(0.48))),
  )
    .add(
      vec3(0.07, 0.052, 0.036)
        .mul(smoothstep(0.25, 1, ripple))
        .mul(grain),
    )
    .add(max(0, depth.mul(1.5).oneMinus()).mul(0.18).mul(grain))
    .add(grain.sub(0.5).mul(0.053));
  land.colorNode = paint(edge.lessThan(tide).select(sea, shore));
  (ground as T.Mesh).material = land;

  // A zero-size box represents a single baked vertex. WebGPU requires
  // aligned attributes, including the packed signed 16-bit village faces.
  const centre = attribute('centre', 'vec4');
  const tint = varying(
    floor(centre.www.div(vec3(1024, 32, 1)))
      .mod(32)
      .div(31),
  );
  const faces = painted();
  faces.positionNode = centre.xyz.div(8);
  faces.colorNode = paint(tint);
  (buildings as T.Mesh).material = faces;
  const boxes = painted();
  const size = attribute('sizeYaw', 'vec4');
  const bow = p.y.mul(0.38).add(0.81).mul(max(0, p.z).mul(1.46).oneMinus());
  const point = p.xz
    .mul(vec2(size.x.lessThan(0).select(bow, 1), 1))
    .mul(size.xz)
    .div(16);
  const rotated = spin(size.w.mul(0.001), point);
  boxes.positionNode = centre.xyz.div(8).add(vec3(rotated.x, p.y.mul(size.y).div(16), rotated.y));
  boxes.colorNode = paint(tint);
  (fixed as T.Mesh).material = (docks as T.Mesh).material = boxes;

  const leaves = painted();
  const tree = attribute('tree', 'vec4');
  const h = floor(tree.w.div(128));
  const broad = floor(tree.w.div(64)).mod(2);
  const offset = spin(tree.x.add(tree.z), p.xz)
    .mul(h)
    .mul(mix(0.79, 1.09, broad));
  leaves.positionNode = tree.xyz.add(vec3(offset.x, p.y.add(0.45).mul(h), offset.y));
  const colour = varying(
    mix(vec3(0.38, 0.56, 0.37), vec3(0.81, 0.59, 0.25), broad).mul(tree.w.mod(64).mul(0.031).add(0.68)),
  );
  const branch = mix(texture(fir.material.map!, uv()), texture(maple.material.map!, uv()), varying(broad));
  leaves.colorNode = colorSpaceToWorking(
    vec4(mix(colour.mul(branch.rgb), hazeColour, haze).mul(light), 1),
    T.SRGBColorSpace,
  );
  leaves.opacityNode = branch.a;
  leaves.alphaTest = 0.37;
  (stand as T.Mesh).material = leaves;
  return (level: number, phase: number) => {
    tide.value = level;
    light.value = 1 - phase * 0.33;
  };
}

export function portIsland(island: { relief: T.Mesh; grain: T.Texture }) {
  const material = new T.MeshLambertNodeMaterial({ vertexColors: true });
  const fine = texture(island.grain, positionLocal.xz.div(1880)).rgb;
  const coarse = texture(island.grain, positionLocal.zx.div(6924)).rgb;
  material.colorNode = fine.mul(0.85).add(coarse.mul(0.63)).add(0.24);
  island.relief.material = material;
}
