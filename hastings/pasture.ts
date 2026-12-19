import * as T from 'three';

type Height = (x: number, z: number) => number;

// Project the sheep silhouettes from the sun onto a copy
// of the pasture triangles instead of refreshing the entire island shadow map.
export function sunlight(animals: T.Scene, axis: Int16Array, height: Height) {
  const xs = axis.filter((x) => x >= -120 && x <= -66);
  const zs = axis.filter((z) => z >= -408 && z <= -336);
  const ground = new T.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1);
  const { position, uv } = ground.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = xs[i % xs.length],
      z = zs[Math.floor(i / xs.length)];
    position.setXYZ(i, x, height(x, z), z);
  }
  const mask = new T.WebGLRenderTarget(1024, 1024, { depthBuffer: false });
  const native = new T.RenderTarget(1024, 1024, { depthBuffer: false });
  const shade = new T.MeshBasicMaterial({
    alphaMap: mask.texture,
    color: '#16251d',
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new T.Mesh(ground, shade);
  const camera = new T.OrthographicCamera(-36, 36, 36, -36, 1, 150);
  const centre = new T.Vector3(-93, 16, -373);
  const point = new T.Vector3();
  const white = new T.MeshBasicMaterial();
  animals.background = new T.Color(0);
  return {
    mesh,
    mask: mask.texture,
    projection: new T.Matrix4(),
    update(renderer: T.WebGLRenderer | import('three/webgpu').WebGPURenderer, sun: T.Vector3, phase: number, distance: number) {
      camera.position.copy(centre).addScaledVector(sun, 75);
      camera.lookAt(centre);
      const target = renderer.getRenderTarget();
      const webgpu = 'isWebGPURenderer' in renderer;
      if (webgpu) renderer.setRenderTarget(native);
      else renderer.setRenderTarget(mask);
      this.mask = shade.alphaMap = webgpu ? native.texture : mask.texture;
      animals.overrideMaterial = white;
      try {
        renderer.render(animals, camera);
      } finally {
        animals.overrideMaterial = null;
        renderer.setRenderTarget(target as T.WebGLRenderTarget | null);
      }
      this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      shade.opacity = (0.52 - phase * 0.18) * (1 - T.MathUtils.smoothstep(distance, 30, 42));
      for (let i = 0; i < uv.count; i++) {
        point.fromBufferAttribute(position, i).project(camera);
        uv.setXY(i, 0.5 + point.x * 0.5, 0.5 + point.y * (webgpu ? -0.5 : 0.5));
      }
      uv.needsUpdate = true;
    },
  };
}
