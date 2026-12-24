// Light that three.js has no lamp for: what a sky or a room throws back, the darkness under and between things.
import * as T from "three";
import { WORLD } from "./plan";
import { shades } from "./surface";

// The sun has two shadow maps: directional light 0 casts a sharp one near you, light 1 lends it one of the whole town and does not shine itself (outdoors.ts)
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace(
  /UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS([^]*?)(RE_Direct\([^;]*;)/,
  `UNROLLED_LOOP_INDEX < 1$1
    #if UNROLLED_LOOP_INDEX == 0
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
        directionalLightShadow = directionalLightShadows[ 1 ];
        directLight.color *= receiveShadow ? getShadow( directionalShadowMap[ 1 ], directionalLightShadow.shadowMapSize, 1.0, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ 1 ] ) : 1.0;
      #endif
      $2
    #endif`,
);

const FULL = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const [WIDE, DEEP] = [WORLD.x1 - WORLD.x0, WORLD.z1 - WORLD.z0];

/** What the walls, the windows and the lamps of a room throw on the things in it. */
export function createRoomLight(bake: (scene: T.Scene) => T.WebGLRenderTarget) {
  const box = new T.Scene();
  const face = (w: number, h: number, [x, y, z]: number[], [turnX, turnY]: number[]) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ toneMapped: false, side: T.DoubleSide }));
    mesh.position.set(x, y, z);
    mesh.rotation.set(turnX, turnY, 0);
    box.add(mesh);
    return mesh.material;
  };
  const half = Math.PI / 2;
  const floor = face(10, 8, [0, -1.2, 0], [half, 0]);
  const ceiling = face(10, 8, [0, 2.6, 0], [half, 0]);
  const walls = [face(10, 4, [0, 0.7, -4], [0, 0]), face(10, 4, [0, 0.7, 4], [0, 0]), face(8, 4, [-5, 0.7, 0], [0, half]), face(8, 4, [5, 0.7, 0], [0, half])];
  const windows = [[-2.6, -3.95], [2.6, -3.95], [-3, 3.95], [0, 3.95], [3, 3.95]].map(([x, z]) => face(1.8, 2.2, [x, 0.9, z], [0, 0]));
  const lamps = [[-3.5, -3], [3.5, -2.5], [3, 3], [-3, 2.6]].map(([x, z]) => face(0.8, 0.8, [x, 1.9, z], [half, 0]));
  let last: T.WebGLRenderTarget | undefined;
  return {
    /** `glow` is the light at the windows, `dark` how much of it is gone. */
    at(glow: T.Color, dark: number) {
      const day = 1 - dark * 0.93;
      const lit = (material: T.MeshBasicMaterial, color: string, k: number) =>
        material.color.set(color).multiply(new T.Color(1, 1, 1).lerp(glow, 0.35 * day).lerp(new T.Color("#ffddb8"), dark * 0.75)).multiplyScalar(k);
      lit(floor, "#b98c68", 0.42 - 0.02 * dark);
      lit(ceiling, "#f7ecda", 0.68 - 0.03 * dark);
      for (const wall of walls) lit(wall, "#c7a29a", 0.48 - 0.03 * dark);
      for (const pane of windows) pane.color.copy(glow).multiplyScalar(4.2 * day);
      for (const lamp of lamps) lamp.color.set("#ffd6a2").multiplyScalar(1.5 + 6 * dark);
      const old = last;
      last = bake(box);
      old?.dispose();
      return last.texture;
    },
    dispose() {
      last?.dispose();
      box.traverse((node) => {
        if (!(node instanceof T.Mesh)) return;
        node.geometry.dispose();
        node.material.dispose();
      });
    },
  };
}

/** Draws passes over a whole target. */
function screen(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
  const material = new T.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const camera = new T.Camera();
  return {
    uniforms,
    draw(renderer: T.WebGLRenderer, target: T.WebGLRenderTarget | null) {
      renderer.setRenderTarget(target);
      renderer.render(quad, camera);
    },
    dispose() {
      material.dispose();
      quad.geometry.dispose();
    },
  };
}

/**
 * Looks up from under the floor once, when everything stands in its place, and keeps how close things are to the ground:
 * `surfaced` darkens there. Returns how to free it.
 */
export function bakeContact(renderer: T.WebGLRenderer, room: T.Scene, scale: number) {
  const size = [Math.round(WIDE * scale), Math.round(DEEP * scale)] as const;
  const targets = [0, 1].map(() => new T.WebGLRenderTarget(...size, { depthBuffer: true, generateMipmaps: false }));
  const paint = (leaves: boolean) =>
    new T.ShaderMaterial({
      side: T.DoubleSide,
      vertexShader: `
        varying float vHigh; varying float vDown;
        void main() {
          vec4 at = modelMatrix * vec4(position, 1.0);
          vHigh = at.y;
          vDown = ${leaves ? "-1.0" : "normalize(mat3(modelMatrix) * normal).y"};
          gl_Position = vec4((at.xz - vec2(${WORLD.x0.toFixed(1)}, ${WORLD.z0.toFixed(1)})) / vec2(${WIDE.toFixed(2)}, ${DEEP.toFixed(2)}) * 2.0 - 1.0, at.y / 2.0 - 0.5, 1.0);
        }`,
      fragmentShader: `
        varying float vHigh; varying float vDown;
        void main() {
          if (vDown > -0.4 || vHigh < -0.03 || vHigh > 1.6) discard;
          float high = max(0.0, vHigh);
          gl_FragColor = vec4(exp(-high * 16.0), exp(-high * 1.9), 0.0, 1.0);
        }`,
    });
  const [solid, leafy] = [paint(false), paint(true)];
  const copy = new T.Scene();
  room.updateMatrixWorld(true);
  room.traverse((node) => {
    if (!(node instanceof T.Mesh) || !(node.material instanceof T.MeshStandardMaterial) || node.userData.ground) return;
    const { surfaced, leaves } = node.material.userData;
    if (!surfaced && !leaves) return;
    const twin = new T.Mesh(node.geometry, leaves ? leafy : solid);
    twin.matrixAutoUpdate = false;
    twin.matrix.copy(node.matrixWorld);
    twin.frustumCulled = false;
    copy.add(twin);
  });
  const clear = renderer.getClearColor(new T.Color());
  const alpha = renderer.getClearAlpha();
  renderer.setClearColor("#000000", 0);
  renderer.setRenderTarget(targets[0]);
  renderer.clear();
  renderer.render(copy, new T.Camera());
  // Red is what touches the ground, with a sharp shadow; green what is over it, with a wide one
  const blur = screen(
    `varying vec2 vUv; uniform sampler2D map; uniform vec2 way;
    void main() {
      vec4 sum = vec4(0.0);
      for (int i = -8; i <= 8; i++) {
        float x = float(i) / 8.0;
        float k = exp(-x * x * 3.0) / 8.61;
        sum.r += texture2D(map, vUv + way * x * 0.09).r * k;
        sum.g += texture2D(map, vUv + way * x * 0.5).g * k;
      }
      gl_FragColor = sum;
    }`,
    { map: { value: null }, way: { value: new T.Vector2() } },
  );
  for (const [from, to, x, y] of [[0, 1, 1, 0], [1, 0, 0, 1]]) {
    blur.uniforms.map.value = targets[from].texture;
    blur.uniforms.way.value.set(x / WIDE, y / DEEP);
    blur.draw(renderer, targets[to]);
  }
  renderer.setRenderTarget(null);
  renderer.setClearColor(clear, alpha);
  blur.dispose();
  solid.dispose();
  leafy.dispose();
  targets[1].dispose();
  shades.contact.value = targets[0].texture;
  return () => targets[0].dispose();
}

/**
 * Darkens where surfaces come close to each other, from the depth of the finished picture. Costs three passes over the screen,
 * so it is for computers only.
 */
export function createOcclusion(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera) {
  const picture = new T.WebGLRenderTarget(1, 1, { samples: 4, depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType) });
  // Tone mapping and sRGB in the materials, as when drawing to the screen, because the sky and the boards go without the first
  picture.texture.colorSpace = T.SRGBColorSpace;
  picture.texture.internalFormat = "RGBA8"; // or the graphics card would convert it once more
  (picture as T.WebGLRenderTarget & { isXRRenderTarget: boolean }).isXRRenderTarget = true;
  const half = new T.WebGLRenderTarget(1, 1, { depthBuffer: false });
  const shared = {
    depth: { value: picture.depthTexture },
    back: { value: camera.projectionMatrixInverse },
    pixel: { value: new T.Vector2() },
  };
  const spot = `
    varying vec2 vUv; uniform sampler2D depth; uniform mat4 back; uniform vec2 pixel;
    vec3 spot(vec2 uv) {
      uv = (floor(uv / pixel + 0.25) + 0.5) * pixel; // the middle of a pixel: half the points lie just between two
      vec4 p = back * vec4(vec3(uv, texture2D(depth, uv).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w;
    }`;
  const find = screen(
    `${spot} uniform mat4 projection;
    void main() {
      vec3 p = spot(vUv);
      if (-p.z > 60.0) { gl_FragColor = vec4(1.0); return; }
      vec3 r = spot(vUv + vec2(pixel.x, 0.0)) - p, l = p - spot(vUv - vec2(pixel.x, 0.0));
      vec3 u = spot(vUv + vec2(0.0, pixel.y)) - p, d = p - spot(vUv - vec2(0.0, pixel.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      // Sixteen directions in a tile of four by four, which is just what the filter below averages
      ivec2 tile = ivec2(gl_FragCoord.xy) & 3;
      float turn = float((tile.x * 5 + tile.y * 7 + (tile.x ^ tile.y) * 3) & 15) * 0.3927 * 0.618;
      float start = (float((tile.x + tile.y * 2) & 3) + 0.5) / 4.0;
      float reach = 0.22;
      vec2 wide = min(vec2(projection[0][0], projection[1][1]) * 0.5 * reach / -p.z, vec2(0.16));
      float dark = 0.0;
      for (int i = 0; i < 12; i++) {
        float k = (float(i) + start) / 12.0;
        float a = turn + float(i) * 2.39996;
        vec3 v = spot(vUv + vec2(cos(a), sin(a)) * wide * k) - p;
        float far = dot(v, v);
        dark += max(0.0, dot(v, n) - 0.02 - 0.0012 * -p.z) / (far + 0.02) * max(0.0, 1.0 - far / (reach * reach)) * reach;
      }
      gl_FragColor = vec4(vec3(clamp(1.0 - dark * 0.09, 0.0, 1.0)), 1.0);
    }`,
    { ...shared, projection: { value: camera.projectionMatrix } },
  );
  const lay = screen(
    `${spot} uniform sampler2D picture; uniform sampler2D dark;
    void main() {
      vec4 color = texture2D(picture, vUv);
      float z = spot(vUv).z, open = 0.0, sum = 0.0;
      for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
        vec2 at = vUv + (vec2(float(x), float(y)) + 0.5) * pixel * 2.0;
        float k = max(0.001, 1.0 - abs(spot(at).z - z) * 6.0 / (1.0 - z * 0.1));
        open += texture2D(dark, at).r * k;
        sum += k;
      }
      open = mix(1.0, open / sum, 1.0 - smoothstep(25.0, 55.0, -z));
      gl_FragColor = vec4(color.rgb * mix(vec3(0.2, 0.16, 0.13), vec3(1.0), open), 1.0);
    }`,
    { ...shared, picture: { value: picture.texture }, dark: { value: half.texture } },
  );
  const size = new T.Vector2();
  return {
    render(room: T.Scene) {
      renderer.getDrawingBufferSize(size);
      if (picture.width !== size.x || picture.height !== size.y) {
        picture.setSize(size.x, size.y);
        half.setSize(size.x >> 1, size.y >> 1);
        shared.pixel.value.set(1 / size.x, 1 / size.y);
      }
      renderer.setRenderTarget(picture);
      renderer.render(room, camera);
      find.draw(renderer, half);
      lay.draw(renderer, null);
    },
    dispose() {
      for (const part of [picture, half, find, lay]) part.dispose();
      picture.depthTexture?.dispose();
    },
  };
}
