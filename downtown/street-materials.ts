import * as T from 'three';

// Reuse the plank maps loaded for the boardwalk. Three plane batches cover
// the village. UVs follow each instance's dimensions in metres.
export const sidingPanel = new T.PlaneGeometry();
export const deckBoards = new T.PlaneGeometry();
export const paving = new T.PlaneGeometry();
for (const layer of [sidingPanel, deckBoards, paving]) layer.userData.ignoreObstacle = true;

function streetMaterial(kind: 'wall' | 'deck' | 'paving') {
  const material = new T.MeshStandardMaterial({
    roughness: 1,
    color: kind === 'deck' ? '#a99675' : '#ffffff',
    normalScale: new T.Vector2().setScalar(kind === 'wall' ? 0.38 : 0.88),
    polygonOffset: true,
    polygonOffsetUnits: -1,
  });
  material.defines = { ...material.defines, USE_PACKED_NORMALMAP: '' };
  material.customProgramCacheKey = () => 'street-' + kind;
  material.onBeforeCompile = (shader) => {
    const varying = 'varying vec2 metres, span;\n';
    shader.vertexShader =
      varying +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
      #include <uv_vertex>
      span = vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
      metres = uv * span;
      vec2 grain = ${kind === 'wall' ? 'metres.yx / vec2(.94, 2.65)' : 'metres / vec2(.825, 1.8)'};
      #ifdef USE_MAP
        vMapUv = grain;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv = grain;
        vRoughnessMapUv = grain;
      #endif
    `,
      );
    const finish = {
      wall: `
        #ifdef USE_MAP
          float fibre = texture2D(map, vMapUv).g;
          diffuseColor.rgb *= .78 + fibre * .47;
        #endif
        float row = metres.y / .188;
        float relief = 1. - smoothstep(.08, .65, fwidth(row));
        float lip = smoothstep(.84, 1., fract(row));
        // Shadow under each lap, and a narrow highlight along its lower edge.
        float course = .94 + .15 * fract(row) - .4 * lip;
        diffuseColor.rgb *= mix(1., course, relief);
        float eaves = smoothstep(0., .78, span.y - metres.y);
        float skirt = smoothstep(0., .52, metres.y);
        float porch = smoothstep(2.3, 2.74, metres.y) + 1. - smoothstep(.6, 2.3, metres.y);
        diffuseColor.rgb *= (.69 + .31 * eaves) * (.81 + .19 * skirt) * (.83 + .17 * porch);
      `,
      deck: `
        #include <map_fragment>
        diffuseColor.rgb *= .69 + .31 * smoothstep(0.,1.6,span.y - metres.y);
      `,
      paving: `
        vec2 slab = metres / (span / max(vec2(1.), round(span / vec2(1.8, 1.35))));
        vec2 seams = abs(fract(slab + .5) - .5);
        vec2 edge = smoothstep(vec2(0.), vec2(.008) + fwidth(slab), seams);
        float fade = 1. - smoothstep(.012, .12, length(fwidth(slab)));
        float variation = fract(sin(dot(floor(slab), vec2(21.4, 4.2))) * 123.45);
        float shade = .55 + .42 * smoothstep(.0, 1.9, span.y - metres.y);
        diffuseColor.rgb *= shade * (.91 + .12 * variation) * mix(1., .56 + .44 * min(edge.x, edge.y), fade);
      `,
    };
    shader.fragmentShader =
      varying +
      shader.fragmentShader
        .replace('#include <map_fragment>', finish[kind])
        .replace(
          '#include <roughnessmap_fragment>',
          T.ShaderChunk.roughnessmap_fragment.replace('texelRoughness.g', 'texelRoughness.b'),
        );
  };
  return material;
}

export function streetMaterials(scene: T.Scene) {
  const wall = streetMaterial('wall'),
    deck = streetMaterial('deck'),
    stone = streetMaterial('paving');
  const bounds: T.Box3[] = [];
  scene.traverse((o) => {
    if (!(o instanceof T.InstancedMesh)) return;
    const mat =
      o.geometry === deckBoards
        ? deck
        : o.geometry === sidingPanel
          ? wall
          : o.geometry === paving
            ? stone
            : null;
    if (!mat) return;
    o.material = mat;
    o.castShadow = false;
    o.userData.ignorePick = true;
    if (mat !== stone) bounds.push(new T.Box3().setFromObject(o));
  });
  return {
    near: (eye: T.Vector3) => bounds.some((box) => box.distanceToPoint(eye) < 100),
    colour(texture: T.Texture) {
      deck.color.set('#ffffff');
      wall.map = deck.map = texture;
      wall.needsUpdate = deck.needsUpdate = true;
    },
    relief(texture: T.Texture) {
      for (const mat of [wall, deck]) {
        mat.roughnessMap = mat.normalMap = texture;
        mat.needsUpdate = true;
      }
    },
  };
}
