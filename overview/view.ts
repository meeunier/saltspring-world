import { unpackMap } from '../network/read.ts';
import { unpackOverview } from './codec';
import * as T from 'three';
import { fir, maple } from '../foliage';
import { elevation } from '../elevation';
import { Obstacles } from '../obstacles';

export async function openingScene(url: string, renderer: { render(scene: T.Scene, camera: T.PerspectiveCamera): void }) {
  const buffer = await unpackMap(url);
  const { grid, faces, boxes, floating, trees, image: bytes } = unpackOverview(buffer);
  const image = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }));
  const streets = new T.Texture(image);
  streets.needsUpdate = true;
  const { n, axis, heights } = grid;
  const meshHeight = elevation(axis, heights, 'mesh');
  const terrain = { ground: elevation(axis, heights), meshHeight, obstacles: new Obstacles() };
  const scene = new T.Scene();
  scene.background = new T.Color('#bdd9e8');
  const tide = { value: 0 },
    light = { value: 1 };
  const material = new T.ShaderMaterial({
    uniforms: { streets: { value: streets }, tide, light },
    side: T.DoubleSide,
    vertexShader: `
    attribute vec4 centre;
    attribute vec4 sizeYaw;
    uniform float tide;
    varying vec3 world, tint;
    varying float height;
    void main() {
      world=position;
      height=world.y;
      if (centre.w<0.) {
        world.y=max(height,tide);
        tint=vec3(0.);
      } else {
        float a=sizeYaw.w*.001;
        mat2 spin=mat2(cos(a),-sin(a),sin(a),cos(a));
        // Negative widths mark hulls. Narrow the bow and keel.
        if(sizeYaw.x<0.)world.x*=(.81+.38*position.y)*(1.-max(0.,position.z)*1.46);
        world*=sizeYaw.xyz/16.;
        world.xz=spin*world.xz;
        world+=centre.xyz/8.+modelMatrix[3].xyz;
        tint=mod(floor(centre.w/vec3(1024.,32.,1.)),32.)/31.;
        height=1000.;
      }
      gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
    }`,
    fragmentShader: `
    uniform sampler2D streets;
    uniform float tide,light;
    varying vec3 world, tint;
    varying float height;
    void main(){
      vec3 normal=normalize(cross(dFdx(world),dFdy(world)));
      float sun=max(0.,dot(normal,normalize(vec3(-.82,.84,.59))));
      vec3 c=tint;
      if(height<900.){
        vec2 uv=(world.xz+vec2(680.,830.))/1700.;
        float village=smoothstep(0.,.08,min(min(uv.x,uv.y),min(1.-uv.x,1.-uv.y)));
        c=mix(vec3(.15,.29,.22),texture2D(streets,clamp(uv,0.,1.)).rgb,village);
        // Vary the exposed rocks in world space as the tide changes.
        vec2 bank=world.xz*.38;
        vec2 cell=floor(bank);
        float rock=fract(52.982*fract(dot(cell,vec2(.06711,.00584))));
        float edge=height+(rock-.5)*1.65;
        vec3 gravel=vec3(.65,.58,.46)*(.64+.68*rock);
        c=mix(gravel,c*vec3(1.11,.98,.85),smoothstep(.8,2.4,edge));
        float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        c*=.94+.12*grain;
        if(edge<tide) {
          float depth=tide-edge;
          float ripple=sin(world.z*2.7+sin(world.x*1.32)+sin(world.z*4.3+world.x*.52));
          c=mix(vec3(.23,.56,.51),vec3(.058,.275,.38),smoothstep(0.,6.,depth+ripple*.48));
          c+=vec3(.07,.052,.036)*smoothstep(.25,1.,ripple)*grain;
          c+=.18*max(0.,1.-depth*1.5)*grain;
          c+=(grain-.5)*.053;
        }
      }
      c*=.65+sun*.57;
      float haze=1.-exp(-dot(cameraPosition-world,cameraPosition-world)*.000000078);
      gl_FragColor=vec4(mix(c,vec3(.76,.87,.92),haze)*light,1.);
    }`,
  });
  const ground = new T.PlaneGeometry(1, 1, n - 1, n - 1);
  const pos = ground.attributes.position;
  for (let i = 0; i < heights.length; i++)
    pos.setXYZ(i, axis[i % n], heights[i] / 10, axis[Math.floor(i / n)]);
  // Use one program for the ground, the village triangles and dock boxes.
  // Constant attributes use one instance, so switching VAOs cannot leak
  // default attribute values between these draws.
  const flat = new T.InstancedBufferGeometry();
  flat.setAttribute('position', pos);
  flat.setIndex(ground.index);
  flat.setAttribute('centre', new T.InstancedBufferAttribute(new Int16Array([0, 0, 0, -1]), 4));
  const noScale = new T.InstancedBufferAttribute(new Int16Array(4), 4);
  flat.setAttribute('sizeYaw', noScale);
  flat.instanceCount = 1;
  const surface = new T.Mesh(flat, material);
  scene.add(surface);
  const blocks = new T.InstancedBufferGeometry();
  const vertices = new T.InterleavedBuffer(faces, 4);
  blocks.setAttribute('position', new T.InterleavedBufferAttribute(vertices, 3, 0));
  blocks.setAttribute('centre', new T.InterleavedBufferAttribute(vertices, 4, 0));
  blocks.setAttribute('sizeYaw', noScale);
  blocks.instanceCount = 1;
  const buildings = new T.Mesh(blocks, material);
  buildings.frustumCulled = false;
  scene.add(buildings);
  function batch(data: Int16Array) {
    const geo = new T.InstancedBufferGeometry();
    const cube = new T.BoxGeometry();
    geo.setAttribute('position', cube.attributes.position);
    geo.setIndex(cube.index);
    const instances = new T.InstancedInterleavedBuffer(data, 8);
    geo.setAttribute('centre', new T.InterleavedBufferAttribute(instances, 4, 0));
    geo.setAttribute('sizeYaw', new T.InterleavedBufferAttribute(instances, 4, 4));
    geo.instanceCount = data.length / 8;
    const group = new T.Mesh(geo, material);
    group.frustumCulled = false;
    scene.add(group);
    return group;
  }
  const fixed = batch(boxes);
  const docks = batch(floating);
  const forest = new T.InstancedBufferGeometry();
  forest.setAttribute('position', fir.geometry.attributes.position);
  forest.setAttribute('uv', fir.geometry.attributes.uv);
  forest.setIndex(fir.geometry.index);
  forest.setAttribute('tree', new T.InstancedBufferAttribute(trees, 4));
  forest.instanceCount = trees.length / 4;
  const leaves = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { conifer: { value: fir.material.map }, broad: { value: maple.material.map }, light },
    vertexShader: `
      attribute vec4 tree;
      varying vec2 tex;
      varying vec3 tint;
      varying float deciduous,haze;
      void main() {
        float h=floor(tree.w/128.);
        deciduous=mod(floor(tree.w/64.),2.);
        float w=h*mix(.79,1.09,deciduous);
        float a=tree.x+tree.z;
        vec3 world=tree.xyz+vec3(0.,(position.y+.45)*h,0.);
        world.xz=tree.xz+mat2(cos(a),-sin(a),sin(a),cos(a))*position.xz*w;
        tint=mix(vec3(.38,.56,.37),vec3(.81,.59,.25),deciduous)*(.68+mod(tree.w,64.)*.031);
        haze=1.-exp(-dot(cameraPosition-world,cameraPosition-world)*.000000078);
        tex=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform sampler2D conifer,broad;
      uniform float light;
      varying vec2 tex;
      varying vec3 tint;
      varying float deciduous,haze;
      void main(){
        vec4 bough=mix(texture2D(conifer,tex),texture2D(broad,tex),deciduous);
        if(bough.a<.37) discard;
        gl_FragColor=vec4(mix(tint*bough.rgb,vec3(.76,.87,.92),haze)*light,1.);
      }`,
  });
  const stand = new T.Mesh(forest, leaves);
  stand.frustumCulled = false;
  scene.add(stand);
  const boat = new T.Vector3(150, 0, 136);
  return {
    scene,
    meshes: { ground: surface, buildings, fixed, docks, stand },
    streets,
    terrain,
    tide(level: number) {
      tide.value = level;
      docks.position.y = level;
      return boat;
    },
    updateCamera() {},
    draw(camera: T.PerspectiveCamera, frame: { phase: number }) {
      light.value = 1 - frame.phase * 0.33;
      renderer.render(scene, camera);
    },
    dispose() {
      scene.traverse(node => {
        if (node instanceof T.Mesh) node.geometry.dispose();
      });
      leaves.dispose();
      scene.clear();
      material.dispose();
      streets.dispose();
      image.close();
    },
  };
}
