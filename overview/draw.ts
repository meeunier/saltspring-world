import * as T from 'three';

// The opening view has only two shader programs plus the island backdrop.
// Draw the same buffers directly until the general WebGL renderer arrives.
export function openingRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false })!;
  if (!gl) throw Error('WebGL 2 unavailable');
  const release: Array<() => void> = [];
  const programs = new Map<T.Material, WebGLProgram>();
  const bindings = new Map<T.Mesh, { vao: WebGLVertexArrayObject; shader: WebGLProgram }>();
  const textures = new Map<T.Texture, WebGLTexture>();
  const backdrop = new T.ShaderMaterial({
    vertexShader: `
      attribute vec3 color;
      varying vec3 tint;
      void main(){
        tint = color;
        gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 tint;
      uniform float light;
      void main(){
        gl_FragColor=vec4(sqrt(tint)*light,1.);
      }`,
  });
  function program(material: T.ShaderMaterial) {
    const cached = programs.get(material);
    if (cached) return cached;
    const handle = gl.createProgram()!;
    release.push(() => gl.deleteProgram(handle));
    function attach(type: number, source: string) {
      const shader = gl.createShader(type)!;
      // Use the same GLSL 3 compatibility aliases as Three's ShaderMaterial.
      const aliases =
        type === gl.VERTEX_SHADER
          ? '#define attribute in\n#define varying out'
          : '#define varying in\nout vec4 pixel;\n#define gl_FragColor pixel\n#define texture2D texture';
      gl.shaderSource(
        shader,
        '#version 300 es\nprecision highp float;\n' + aliases + '\nuniform vec3 cameraPosition;\n' + source,
      );
      gl.compileShader(shader);
      gl.attachShader(handle, shader);
      gl.deleteShader(shader);
    }
    attach(
      gl.VERTEX_SHADER,
      `
      attribute vec3 position;
      attribute vec2 uv;
      uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
    ` + material.vertexShader,
    );
    attach(gl.FRAGMENT_SHADER, material.fragmentShader);
    gl.linkProgram(handle);
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
      const errors = gl
        .getAttachedShaders(handle)
        ?.map((s) => gl.getShaderInfoLog(s))
        .join(' ');
      throw Error(errors || gl.getProgramInfoLog(handle) || 'Opening shader');
    }
    programs.set(material, handle);
    return handle;
  }
  function bind(mesh: T.Mesh, shader: WebGLProgram) {
    const cached = bindings.get(mesh);
    // Another material can number the same attributes differently.
    if (cached?.shader === shader) return gl.bindVertexArray(cached.vao);
    const vao = gl.createVertexArray()!;
    gl.bindVertexArray(vao);
    release.push(() => gl.deleteVertexArray(vao));
    const geometry = mesh.geometry;
    const buffers = new Map<T.TypedArray, WebGLBuffer>();
    function upload(target: number, array: T.TypedArray) {
      const existing = buffers.get(array);
      if (existing) return gl.bindBuffer(target, existing);
      const buffer = gl.createBuffer()!;
      buffers.set(array, buffer);
      release.push(() => gl.deleteBuffer(buffer));
      gl.bindBuffer(target, buffer);
      gl.bufferData(target, array, gl.STATIC_DRAW);
    }
    for (const [name, attr] of Object.entries(geometry.attributes)) {
      const index = gl.getAttribLocation(shader, name);
      if (index < 0) continue;
      const packed = attr instanceof T.InterleavedBufferAttribute;
      const data = packed ? attr.data : attr;
      const array = data.array;
      upload(gl.ARRAY_BUFFER, array);
      gl.enableVertexAttribArray(index);
      const type =
        array instanceof Int16Array ? gl.SHORT : array instanceof Uint8Array ? gl.UNSIGNED_BYTE : gl.FLOAT;
      gl.vertexAttribPointer(
        index,
        attr.itemSize,
        type,
        attr.normalized,
        packed ? attr.data.stride * array.BYTES_PER_ELEMENT : 0,
        packed ? attr.offset * array.BYTES_PER_ELEMENT : 0,
      );
      if (data instanceof T.InstancedInterleavedBuffer || data instanceof T.InstancedBufferAttribute)
        gl.vertexAttribDivisor(index, 1);
    }
    if (geometry.index) upload(gl.ELEMENT_ARRAY_BUFFER, geometry.index.array);
    bindings.set(mesh, { vao, shader });
  }
  function sampler(texture: T.Texture, unit: number) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    const cached = textures.get(texture);
    if (cached) return gl.bindTexture(gl.TEXTURE_2D, cached);
    const handle = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, handle);
    release.push(() => gl.deleteTexture(handle));
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, texture.flipY);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texture.image as TexImageSource);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    textures.set(texture, handle);
  }
  let ratio = 1;
  let last: { scene: T.Scene; camera: T.PerspectiveCamera } | undefined;
  function size(width: number, height: number) {
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
  }
  const tint = new T.Color();
  return {
    openingPass: true as const,
    get lastDraw() {
      return last;
    },
    shadowMap: { needsUpdate: false },
    getPixelRatio: () => ratio,
    setPixelRatio(value: number) {
      ratio = value;
      if (last) size(innerWidth, innerHeight);
    },
    setSize: size,
    render(scene: T.Scene, camera: T.PerspectiveCamera) {
      camera.updateMatrixWorld();
      scene.updateMatrixWorld();
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.CULL_FACE);
      gl.clearColor(0.74, 0.85, 0.91, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      for (const mesh of scene.children) {
        if (!(mesh instanceof T.Mesh) || !mesh.visible) continue;
        const mat = mesh.material instanceof T.ShaderMaterial ? mesh.material : backdrop;
        const shader = program(mat);
        gl.useProgram(shader);
        bind(mesh, shader);
        const location = (key: string) => gl.getUniformLocation(shader, key);
        gl.uniformMatrix4fv(location('projectionMatrix'), false, camera.projectionMatrix.elements);
        gl.uniformMatrix4fv(location('viewMatrix'), false, camera.matrixWorldInverse.elements);
        gl.uniformMatrix4fv(location('modelMatrix'), false, mesh.matrixWorld.elements);
        gl.uniform3f(location('cameraPosition'), camera.position.x, camera.position.y, camera.position.z);
        if (mat === backdrop) {
          gl.uniform1f(location('light'), 1);
          if (!mesh.geometry.hasAttribute('color')) {
            tint.copy(mesh.material.color);
            gl.vertexAttrib3f(gl.getAttribLocation(shader, 'color'), tint.r, tint.g, tint.b);
          }
        }
        let unit = 0;
        for (const [key, uniform] of Object.entries(mat.uniforms)) {
          if (uniform.value instanceof T.Texture) {
            sampler(uniform.value, unit);
            gl.uniform1i(location(key), unit++);
          } else gl.uniform1f(location(key), uniform.value);
        }
        const geometry = mesh.geometry;
        const index = geometry.index;
        const count = geometry.instanceCount ?? 1;
        if (index)
          gl.drawElementsInstanced(
            gl.TRIANGLES,
            index.count,
            index.array instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
            0,
            count,
          );
        else gl.drawArraysInstanced(gl.TRIANGLES, 0, geometry.attributes.position.count, count);
      }
      gl.bindVertexArray(null);
      last = { scene, camera };
    },
    dispose() {
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, null);
      gl.useProgram(null);
      gl.activeTexture(gl.TEXTURE0);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.disable(gl.DEPTH_TEST);
      for (const free of release) free();
      release.length = 0;
      bindings.clear();
      programs.clear();
      textures.clear();
    },
  };
}
