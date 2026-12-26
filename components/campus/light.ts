// Light that three.js has no lamp for: what a sky or a room throws back, the darkness under and between things.
import * as T from "three";
import { FXAAShader } from "three/addons/shaders/FXAAShader.js";
import { HOLES, HOUSE, type Hole, WORLD } from "./plan";
import { seeded } from "./kit";
import { shades } from "./surface";

// The sun has two shadow maps: directional light 0 casts a sharp one near you, light 1 lends it one of the whole town and does not shine itself (outdoors.ts).
// What faces away from the sun or is in the wide shadow doesn't look anything up in the sharp one
const shadow = (i: number, strength: string) =>
  `getShadow( directionalShadowMap[ ${i} ], directionalLightShadows[ ${i} ].shadowMapSize, ${strength}, directionalLightShadows[ ${i} ].shadowBias, directionalLightShadows[ ${i} ].shadowRadius, vDirectionalShadowCoord[ ${i} ] )`;
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace(
  /directionalLight = directionalLights\[ i \];[^]*?(RE_Direct\([^;]*;)/,
  `#if UNROLLED_LOOP_INDEX == 0
    directionalLight = directionalLights[ 0 ];
    getDirectionalLightInfo( directionalLight, directLight );
    if ( dot( geometryNormal, directLight.direction ) > 0.0 && directLight.color != vec3( 0.0 ) ) {
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        if ( receiveShadow ) {
          float shade = 1.0;
          #if NUM_DIR_LIGHT_SHADOWS > 1
            shade = ${shadow(1, "1.0")};
          #endif
          if ( shade > 0.0 ) shade *= ${shadow(0, "directionalLightShadows[ 0 ].shadowIntensity")};
          directLight.color *= shade;
        }
      #endif
      if ( directLight.color != vec3( 0.0 ) ) $1
    }
    #endif`,
);
// Without this every graphics card would do both lookups anyway: a texture that picks its own level of detail can't be skipped
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace(/texture\( shadowMap, (vec3\( shadowCoord\.xy \+ [^;]*?shadowCoord\.z \)) \)/g, "textureLod( shadowMap, $1, 0.0 )");
// A lamp that is off, too far away or behind this spot costs nothing. All of ours have a `distance` and the usual decay of 2
T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace(
  /pointLight = pointLights\[ i \];[^]*?(RE_Direct\([^;]*;)/,
  `{
      vec3 toLamp = pointLights[ i ].position - geometryPosition;
      float far = dot( toLamp, toLamp ), reach = pow2( pointLights[ i ].distance );
      if ( far < reach && pointLights[ i ].color != vec3( 0.0 ) && dot( geometryNormal, toLamp ) > 0.0 ) {
        directLight.direction = toLamp * inversesqrt( far );
        directLight.color = pointLights[ i ].color * pow2( 1.0 - pow2( far / reach ) ) / max( far, 0.01 );
        directLight.visible = true;
        $1
      }
    }`,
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
        material.color.set(color).multiply(new T.Color(1, 1, 1).lerp(glow, 0.35 * day).lerp(new T.Color("#ffeedc"), dark * 0.75)).multiplyScalar(k);
      lit(floor, "#b98c68", 0.42 - 0.02 * dark);
      lit(ceiling, "#f7ecda", 0.68 - 0.03 * dark);
      for (const wall of walls) lit(wall, "#c7a29a", 0.48 - 0.03 * dark);
      for (const pane of windows) pane.color.copy(glow).multiplyScalar(4.2 * day);
      for (const lamp of lamps) lamp.color.set("#ffe5c6").multiplyScalar(1.5 + 6 * dark);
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

/** Sunlight you can see in the air: sheets of it from every window the sun is on, down to where it lands on the floor, with dust in them. */
export function createBeams(to: T.Object3D, sharp: number, few: boolean) {
  const random = seeded(23);
  const [sheets, dust] = [0, 1].map(() => ({ position: [] as number[], way: [] as number[], part: [] as number[] }));
  const { x0, x1, z0, z1 } = HOUSE;
  const [across, up] = few ? [4, 3] : [6, 4]; // sheets in a window
  const wall = (holes: Hole[], at: (x: number) => [x: number, z: number], way: [x: number, z: number]) => {
    for (const { x, width, low, high, kind } of holes) {
      if (kind !== "window") continue;
      /** A corner of a sheet: across and up the window, how far along the light, and which way the sheet lies. */
      const put = (into: typeof sheets, u: number, v: number, t: number, flat: number) => {
        const [px, pz] = at(x + (u - 0.5) * width);
        into.position.push(px, low + v * (high - low), pz);
        into.way.push(way[0], 0, way[1]);
        into.part.push(u, v, t, flat);
      };
      const corners = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
      for (let i = 0; i < across; i++) for (const [a, t] of corners) put(sheets, (i + 0.5) / across, a, t, 0);
      for (let i = 0; i < up; i++) for (const [a, t] of corners) put(sheets, a, (i + 0.5) / up, t, 1);
      for (let i = 0; i < 46; i++) put(dust, random(), random(), random(), random());
    }
  };
  wall(HOLES.south, (x) => [x, z1], [0, 1]);
  wall(HOLES.north, (x) => [x, z0], [0, -1]);
  wall(HOLES.west, (z) => [x0, z], [-1, 0]);
  wall(HOLES.east, (z) => [x1, z], [1, 0]);
  const uniforms = { toSun: { value: new T.Vector3(0, 1, 0) }, color: { value: new T.Color() }, time: { value: 0 }, sharp: { value: sharp } };
  const START = `
    attribute vec3 way; attribute vec4 part; uniform vec3 toSun; uniform float time; uniform float sharp;
    varying vec4 vPart; varying vec3 vHere; varying vec3 vFlat; varying float vOn;
    vec3 along(float t) { return position - toSun * t * min(position.y / max(toSun.y, 0.05), 9.0 / max(length(toSun.xz), 0.05)); }`;
  const paint = (vertex: string, fragment: string) =>
    new T.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, toneMapped: false,
      vertexShader: `${START} void main() { vPart = part; vOn = smoothstep(0.08, 0.5, dot(way, toSun)); ${vertex} if (vOn == 0.0) gl_Position = vec4(0.0, 0.0, 9.0, 1.0); }`,
      fragmentShader: `uniform vec3 color; uniform vec3 toSun; uniform float time; varying vec4 vPart; varying vec3 vHere; varying vec3 vFlat; varying float vOn;
        void main() { float k = vOn; ${fragment} gl_FragColor = vec4(color * k, 1.0); }`,
    });
  const geometry = ({ position, way, part }: typeof sheets) => {
    const g = new T.BufferGeometry();
    for (const [name, values, size] of [["position", position, 3], ["way", way, 3], ["part", part, 4]] as const) g.setAttribute(name, new T.Float32BufferAttribute(values, size));
    return g;
  };
  const beams = new T.Mesh(geometry(sheets), paint(
    `vHere = along(part.z);
     vFlat = normalize(cross(part.w > 0.5 ? cross(way, vec3(0.0, 1.0, 0.0)) : vec3(0.0, 1.0, 0.0), toSun));
     gl_Position = projectionMatrix * viewMatrix * vec4(vHere, 1.0);`,
    // Streaks where a cloud or a leaf is in the way, softer sides, and nothing of a sheet that you look along
    `vec2 side = smoothstep(vec2(0.0), vec2(0.12), vPart.xy) * smoothstep(vec2(0.0), vec2(0.12), 1.0 - vPart.xy);
     vec3 look = vHere - cameraPosition;
     float far = length(look);
     k *= ${(1.15 / (across + up)).toFixed(3)} * side.x * side.y * (1.0 - 0.7 * vPart.z) * smoothstep(0.8, 3.5, far) * smoothstep(0.02, 0.3, abs(dot(look / far, vFlat)));
     k *= mix(0.12, 1.0, smoothstep(-0.1, 0.9, dot(look / far, toSun))); // dust shines towards you, not back
     k *= 0.65 + 0.35 * sin(vPart.x * 17.0 + vPart.y * 5.0 + time * 0.11) * sin(vPart.x * 31.0 - vPart.y * 9.0 - time * 0.07);`,
  ));
  const motes = new T.Points(geometry(dust), paint(
    `float own = part.w * 40.0;
     vHere = along(fract(part.z + time * 0.004 * (part.w - 0.3))) + 0.22 * vec3(sin(time * 0.21 + own), sin(time * 0.17 + own * 1.7), cos(time * 0.19 + own * 2.3));
     vec4 seen = viewMatrix * vec4(vHere, 1.0);
     gl_Position = projectionMatrix * seen;
     gl_PointSize = sharp * clamp((0.4 + part.w) * 11.0 / -seen.z, 1.0, 4.0);`,
    `k *= 0.7 * smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)) * (0.55 + 0.45 * sin(time * 0.9 + vPart.w * 90.0)) * smoothstep(0.8, 2.5, distance(vHere, cameraPosition));`,
  ));
  for (const thing of [beams, motes]) {
    thing.frustumCulled = false;
    thing.renderOrder = 5;
    to.add(thing);
  }
  return {
    /** Towards the sun, its light, and how much of that to see, 0 to 1. */
    aim(toSun: T.Vector3, { color, intensity }: T.DirectionalLight, much: number) {
      uniforms.toSun.value.copy(toSun);
      uniforms.color.value.copy(color).multiplyScalar(Math.min(1, intensity / 3) * much);
    },
    tick(seconds: number, inside: boolean) {
      uniforms.time.value = seconds;
      beams.visible = motes.visible = inside && uniforms.color.value.r > 0.02;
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
    twin.userData = node.userData; // which piece of the list it is, see still.ts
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

/** Tone mapping and sRGB in the materials, as when drawing to the screen: the sky and the boards go without the first, and no shader has to be made twice. */
export function asScreen(target: T.WebGLRenderTarget) {
  target.texture.colorSpace = T.SRGBColorSpace;
  target.texture.internalFormat = "RGBA8"; // or the graphics card would convert it once more
  return Object.assign(target, { isXRRenderTarget: true });
}

/**
 * What happens to the picture on a computer before you see it: it gets darker where surfaces come close to each other, from its depth, and its edges are smooth.
 * `simple` is for a slow one: no dark, and the edges are smoothed afterwards, which costs far less than drawing them four times.
 */
export function createFinish(renderer: T.WebGLRenderer, camera: T.PerspectiveCamera, simple: boolean) {
  const picture = asScreen(new T.WebGLRenderTarget(1, 1, { samples: simple ? 0 : 4, depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType) }));
  // How open a spot is, and how far away: the filter below then has one place to look instead of two, and it looks sixteen times for every pixel
  const half = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, format: T.RGFormat, type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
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
      if (-p.z > 60.0) { gl_FragColor = vec4(1.0, p.z, 0.0, 1.0); return; }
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
      gl_FragColor = vec4(clamp(1.0 - dark * 0.09, 0.0, 1.0), p.z, 0.0, 1.0);
    }`,
    { ...shared, projection: { value: camera.projectionMatrix } },
  );
  const lay = screen(
    `${spot} uniform sampler2D picture; uniform sampler2D dark;
    void main() {
      vec4 color = texture2D(picture, vUv);
      float z = spot(vUv).z, open = 0.0, sum = 0.0;
      for (int x = -2; x <= 1; x++) for (int y = -2; y <= 1; y++) {
        vec2 there = texture2D(dark, vUv + (vec2(float(x), float(y)) + 0.5) * pixel * 2.0).rg;
        float k = max(0.001, 1.0 - abs(there.g - z) * 6.0 / (1.0 - z * 0.1));
        open += there.r * k;
        sum += k;
      }
      open = mix(1.0, open / sum, 1.0 - smoothstep(25.0, 55.0, -z));
      gl_FragColor = vec4(color.rgb * mix(vec3(0.2, 0.16, 0.13), vec3(1.0), open), 1.0);
    }`,
    { ...shared, picture: { value: picture.texture }, dark: { value: half.texture } },
  );
  const smooth = screen(FXAAShader.fragmentShader.replace("_SubpixelBlending = 1.0", "_SubpixelBlending = 0.6"), { tDiffuse: { value: picture.texture }, resolution: shared.pixel }); // all of it makes the picture soft
  const size = new T.Vector2();
  return {
    /** What the scene is drawn into. */
    picture,
    get simple() {
      return simple;
    },
    simplify(on: boolean) {
      simple = on;
      picture.dispose(); // it is made again, with one sample or with four
      picture.samples = on ? 0 : 4;
    },
    /** `draw` draws the scene. */
    render(draw: () => void) {
      renderer.getDrawingBufferSize(size);
      if (picture.width !== size.x || picture.height !== size.y) {
        picture.setSize(size.x, size.y);
        half.setSize(size.x >> 1, size.y >> 1);
        shared.pixel.value.set(1 / size.x, 1 / size.y);
      }
      renderer.setRenderTarget(picture);
      draw();
      if (simple) return smooth.draw(renderer, null);
      find.draw(renderer, half);
      lay.draw(renderer, null);
    },
    dispose() {
      for (const part of [picture, half, find, lay, smooth]) part.dispose();
      picture.depthTexture?.dispose();
    },
  };
}
