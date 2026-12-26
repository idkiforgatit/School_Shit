// The underground railway: the ride through the tunnels with its cart, gates and stations, the old station you can walk in,
// the tracks beside the basement, and the way down on the lawn. The rules of the ride are in rail.ts.
import * as T from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { Hide, Lamp } from "./basement";
import { add, ball, block, box, breathe, drawn, group, merge, mergeGently, onPaper, rod, seeded, type Vec3 } from "./kit";
import { PLATFORMS, RAILS, STREET } from "./plan";
import { prop } from "./props";
import type { Stage } from "./stage";
import { finishOf, read, surfaced } from "./surface";
import type { Solid } from "./walk";
import { isHebrew } from "./questions";
import { later, t } from "./say";

export type Look = "brick" | "rock" | "cavern" | "pipes" | "crystal" | "lava";
/** What is on the line: a block shuts a track, a light is a paper lantern to collect, a train comes towards you and meets you at `at`. */
export type Item = { at: number; lane: 0 | 1 | 2; kind: "block" | "light" | "train"; gone?: boolean };
/** Where the tracks are missing: from `at` on, `long` metres. */
export type Jump = { at: number; long: number };

const STEP = 6; // how long a piece of tunnel is
const BEHIND = 7; // pieces that you see in the mirror
const HALL = 6; // half of how long a station is
const GAUGE = 0.45; // from the middle of a track to its rails
const LANES = [-1, 0, 1].map((lane) => lane * RAILS.gap);
const FLOOR = -RAILS.y; // of a platform, over the rails

const BRICK = "brick #7b6154";
const RIB = "brick #66534a";
const STONE = "stone #978a76";
const IRON = "dull #3b3a3a";
const RUST = "dull #5a4336";
const STEEL = "metal #cfd2d4";
const SLEEPER = "wood #4a3a2e";
const GRAVEL = "soil #6e675e";
const TILE = "ceramic #d9d0b8";
const GREEN = "ceramic #2f5a4b";

type Line = [x: number, y: number][];
const arc = (x: number, y: number, a: number, b: number, from: number, till: number, count: number): Line =>
  Array.from({ length: count + 1 }, (_, i) => {
    const angle = from + ((till - from) * i) / count;
    return [x + Math.cos(angle) * a, y + Math.sin(angle) * b];
  });
const SPRING = 1.95; // where the walls end and the vault begins
const VAULT = arc(0, SPRING, 3.8, 2.55, Math.PI, 0, 22);
/** The doorways of a gate: half their width, and where they become round. */
const DOOR = { half: 0.85, spring: 1.55 };

/* ---------- the course of the line ---------- */

const EACH = 1.5; // metres from one station of the course to the next
const COLUMNS = 124; // stations that the graphics card knows
const AFTER = 48; // metres of it behind the cart
const BEFORE = 72; // metres of it before the first station
const RAMP = { long: 4.5, high: 0.4 }; // up to where the tracks are missing
const { smoothstep, lerp } = T.MathUtils;

/** From 0 to 1, as the heading of a curve goes that begins and ends softly. It is never steeper than 4/3. */
const swing = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.25 ? (8 / 3) * t * t : t < 0.75 ? (4 / 3) * (t - 0.125) : 1 - (8 / 3) * (1 - t) ** 2);

/**
 * Where the line really goes: how it turns, climbs and dives, how its tracks lean, and the ramps before the gaps. Everything else thinks that
 * it is straight. The frame is that of the cart, so what is at the cart stays where it is.
 */
function createCourse(calm: boolean) {
  const table = new Float32Array(COLUMNS * 12);
  const picture = (data: Float32Array<ArrayBuffer>) => {
    const texture = new T.DataTexture(data, COLUMNS, 3, T.RGBAFormat, T.FloatType);
    texture.needsUpdate = true;
    return texture;
  };
  const bent = picture(table);
  const level = new Float32Array(COLUMNS * 12);
  for (let i = 0; i < COLUMNS; i++) {
    level[i * 4 + 2] = -i * EACH;
    level[(COLUMNS + i) * 4] = level[(COLUMNS * 2 + i) * 4 + 1] = 1;
  }
  const straight = picture(level); // for the mirror
  const map = { value: bent };
  const stand = { value: new T.Vector4() };
  let count = COLUMNS;
  let [turn, climb, lift, x, y, z] = Array.from({ length: 6 }, () => new Float32Array(COLUMNS));
  let gaps: Jump[] = [];
  /** How high the tracks are over their bed: they rise before a gap, and come down again behind it. */
  const ramp = (at: number) => {
    for (const { at: from, long } of gaps) {
      const t = 1 - Math.max(from - at, at - from - long, 0) / RAMP.long;
      if (t > 0) return RAMP.high * t * t;
    }
    return 0;
  };
  const read = (list: Float32Array, at: number) => {
    const k = T.MathUtils.clamp((at + BEFORE) / EACH, 0, count - 1.001);
    return lerp(list[Math.floor(k)], list[Math.floor(k) + 1], k % 1);
  };
  /** How much it curves on the next metres. */
  const curve = (list: Float32Array, at: number, long = 9) => (read(list, at + long) - read(list, at)) / long;

  /**
   * `still` are the parts where it is straight and level, because you read an answer there or jump. `blocked` is what must be seen in time:
   * before it the line curves less.
   */
  function plan(long: number, still: [from: number, till: number][], jumps: Jump[], blocked: number[]) {
    count = Math.ceil((long + BEFORE + 170) / EACH);
    [turn, climb, lift, x, y, z] = Array.from({ length: 6 }, () => new Float32Array(count));
    const bow = (list: Float32Array, from: number, till: number, by: number) => {
      for (let i = Math.max(0, Math.floor((from + BEFORE) / EACH)); i < count; i++) list[i] += by * swing((i * EACH - BEFORE - from) / (till - from)) * (calm ? 0.4 : 1);
    };
    const sees = (from: number, till: number) => !blocked.some((at) => at > from && at < till);
    const free: [number, number][] = [];
    let open = -BEFORE;
    for (const [from, till] of still.toSorted((a, b) => a[0] - b[0])) {
      if (from > open) free.push([open, from]);
      open = Math.max(open, till);
    }
    let [ups, sides] = [0, 0];
    for (const [from, till] of free) {
      // Down and up: a plunge, or over a hump. The crest is what you can't see over
      const crest = (a: number, b: number, by: number) => {
        const k = sees(a - 2, b + 24) ? 1 : 0.5;
        bow(climb, a, b, -by * k);
        return k;
      };
      let rest = till - from;
      for (let a = from; rest >= 38; ) {
        const long = rest > 96 ? 48 : rest > 62 ? rest / 2 : rest;
        if (ups++ % 3 === 1 && long > 44) {
          bow(climb, a, a + 13, 0.3);
          const k = crest(a + 11, a + long - 15, 0.74);
          bow(climb, a + long - 16, a + long, 0.74 * k - 0.3);
        } else {
          const k = crest(a, a + long * 0.48, 0.56);
          bow(climb, a + long * 0.48, a + long, 0.56 * k);
        }
        a += long;
        rest -= long;
      }
      // Left and right, in curves of their own length
      const curves = Math.floor((till - from) / 44);
      for (let i = 0; i < curves; i++) {
        const long = (till - from) / curves;
        const a = from + i * long;
        const round = sees(a, a + long + 12) ? 46 : 70; // metres
        bow(turn, a, a + long, ((sides++ % 2 ? -1 : 1) * 0.75 * long) / round);
      }
    }
    gaps = jumps;
    for (let i = 0; i < count; i++) lift[i] = ramp(i * EACH - BEFORE);
    for (let i = 1; i < count; i++) {
      const [a, b] = [(turn[i] + turn[i - 1]) / 2, (climb[i] + climb[i - 1]) / 2];
      x[i] = x[i - 1] + EACH * Math.sin(a) * Math.cos(b);
      y[i] = y[i - 1] + EACH * Math.sin(b);
      z[i] = z[i - 1] - EACH * Math.cos(a) * Math.cos(b);
    }
  }

  /** Works out what is to be seen from here. */
  function set(at: number) {
    const first = T.MathUtils.clamp(Math.floor((at - AFTER + BEFORE) / EACH), 0, count - COLUMNS);
    stand.value.w = first * EACH - BEFORE;
    const [a, b] = [read(turn, at), read(climb, at)];
    const [x0, y0, z0] = [read(x, at), read(y, at), read(z, at)];
    const [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
    const put = (row: number, i: number, px: number, py: number, pz: number, w: number) => {
      const n = (row * COLUMNS + i) * 4;
      table[n] = px * ca + pz * sa;
      table[n + 1] = -px * sa * sb + py * cb + pz * ca * sb;
      table[n + 2] = -px * sa * cb - py * sb + pz * ca * cb;
      table[n + 3] = w;
    };
    for (let i = 0; i < COLUMNS; i++) {
      const n = first + i;
      const [st, ct, sc, cc] = [Math.sin(turn[n]), Math.cos(turn[n]), Math.sin(climb[n]), Math.cos(climb[n])];
      const bend = n > 1 && n < count - 2 ? (turn[n + 2] - turn[n - 2]) / EACH / 4 : 0;
      put(0, i, x[n] - x0, y[n] - y0, z[n] - z0, bend * 8.5);
      table[i * 4 + 2] += stand.value.w - at;
      put(1, i, ct, 0, st, lift[n]);
      put(2, i, -st * sc, cc, ct * sc, 0);
    }
    bent.needsUpdate = true;
  }

  const spot = new T.Vector3();
  const axes = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  return {
    map,
    stand,
    plan,
    set,
    /** Straight, for the mirror: whoever is behind you is looked for on a straight line. */
    level(on: boolean) {
      map.value = on ? straight : bent;
    },
    /** Which way it curves on the next metres, to the right and up. */
    bend: (at: number): [number, number] => [curve(turn, at), curve(climb, at)],
    ramp,
    /** What moves a stiff thing that stands on the straight tracks at `at` to where the line really goes. */
    carry(at: number, to: T.Matrix4) {
      if (map.value === straight) return to.identity();
      // Beyond what is worked out it goes straight on
      const k = T.MathUtils.clamp((at - stand.value.w) / EACH, 0, COLUMNS - 1.001);
      const i = Math.floor(k);
      at = stand.value.w + k * EACH;
      const at3 = (row: number, c: number) => lerp(table[(row * COLUMNS + i) * 4 + c], table[(row * COLUMNS + i + 1) * 4 + c], k - i);
      const [right, up, back] = axes;
      right.set(at3(1, 0), at3(1, 1), at3(1, 2)).normalize();
      up.set(at3(2, 0), at3(2, 1), at3(2, 2)).normalize();
      back.crossVectors(right, up);
      const lean = at3(0, 3);
      spot.copy(right);
      right.multiplyScalar(Math.cos(lean)).addScaledVector(up, -Math.sin(lean));
      up.multiplyScalar(Math.cos(lean)).addScaledVector(spot, Math.sin(lean));
      to.makeBasis(right, up, back);
      spot.set(at3(0, 0), at3(0, 1), at3(0, 2) - stand.value.w).addScaledVector(back, at);
      return to.setPosition(spot);
    },
    dispose() {
      bent.dispose();
      straight.dispose();
    },
  };
}

/* ---------- light, in the materials ---------- */

/**
 * One row of lamps along z: x and y of all of them, z of one, and how far to the next; and what they give. `round` is what the walls throw
 * back near a lamp, or with a 1 in w what comes down from the roof of a cavern.
 */
type Row = { lamps: T.Vector4; color: T.Color; haze: T.Color; round: T.Vector4 };
type Way = ReturnType<typeof createWay>;

/**
 * Everything is built straight, and put where the line really goes by the graphics card: `course` has the line for every metre and a half,
 * from `stand.w` metres on. What has a `stuck` of 1 leans with the tracks, with -1 it never does; else what is near them does: 0 in a tunnel,
 * 0.5 on a trestle.
 */
const FOLLOW = `
  uniform sampler2D course;
  uniform vec4 stand;
  varying float vFar;
  vec3 follow(vec3 spot, float stuck) {
    vec3 p = spot - stand.xyz;
    float k = (-p.z - stand.w) / ${EACH.toFixed(2)};
    int i = int(clamp(floor(k), 0.0, ${COLUMNS.toFixed(1)} - 2.0));
    float t = k - float(i);
    vec4 middle = mix(texelFetch(course, ivec2(i, 0), 0), texelFetch(course, ivec2(i + 1, 0), 0), t);
    vec4 right = mix(texelFetch(course, ivec2(i, 1), 0), texelFetch(course, ivec2(i + 1, 1), 0), t);
    vec4 up = mix(texelFetch(course, ivec2(i, 2), 0), texelFetch(course, ivec2(i + 1, 2), 0), t);
    float edge = 3.1 + 2.6 * stuck; // half on the ground there is a bank beside the tracks, a trestle leans as a whole
    float on = stuck < 0.0 ? 0.0 : stuck > 0.9 ? 1.0 : (1.0 - smoothstep(edge, edge + 0.6, abs(p.x))) * (1.0 - smoothstep(1.7, 3.0, p.y)) * smoothstep(-8.0, -1.0, p.y);
    float lean = middle.w * on;
    vec2 q = vec2(p.x * cos(lean) + p.y * sin(lean), p.y * cos(lean) - p.x * sin(lean));
    if (stuck < 0.9) q.y += right.w * on;
    return stand.xyz + middle.xyz - vec3(0.0, 0.0, stand.w) + right.xyz * q.x + up.xyz * q.y;
  }`;
/** For shaders of their own: `world` is where a corner is on the straight line. */
const PLACE = (world: string, stuck = "-1.0") => `
  vFar = -(viewMatrix * vec4(${world}, 1.0)).z;
  gl_Position = projectionMatrix * viewMatrix * vec4(follow(${world}, ${stuck}), 1.0);`;
/** What the camera flies through is gone before it gets there: from 1 to 0 on the last metres. */
const CLEAR = "smoothstep(2.4, 4.4, vFar)";
const FADE = `(1.0 - smoothstep(fade.x, fade.y, vFar))`;

/**
 * What all materials of the ride share. Light is worked out as if the line were straight. The nearest lamps are real lights, all others are
 * added up in the shader.
 */
function createWay(light: boolean, course: ReturnType<typeof createCourse>) {
  /** Where it goes dark, and where nothing is left. */
  const fade = { value: light ? new T.Vector2(66, 96) : new T.Vector2(92, 126) };
  const { stand } = course;
  /** `beam` is the lamps of a train that comes towards you: where, and how strong. */
  const shared = { fade, course: course.map, stand, taken: { value: new T.Vector2(1, 0) }, origin: { value: new T.Vector3() }, beam: { value: new T.Vector4() }, ahead: { value: new T.Vector3() } };
  return {
    ...shared,
    /** Makes a material of this world follow the line. With a `row` it is lit by those lamps. What `hangs` over the tracks makes way for the camera. */
    bent<M extends T.Material>(material: M, row?: Row, stuck = 0, hangs = false) {
      const { onBeforeCompile, customProgramCacheKey } = material;
      material.userData.bent = true; // stage.ts can't draw it with a plain material
      material.customProgramCacheKey = () => `${customProgramCacheKey.call(material)} bent ${Boolean(row)} ${stuck} ${hangs} ${Boolean(material.userData.like)}`;
      material.onBeforeCompile = (shader, renderer) => {
        onBeforeCompile.call(material, shader, renderer);
        Object.assign(shader.uniforms, shared);
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\n${FOLLOW}`)
          .replace("#include <project_vertex>", `#include <project_vertex>
            vec4 straight = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              straight = instanceMatrix * straight;
            #endif
            straight = modelMatrix * straight;
            ${PLACE("straight.xyz", stuck.toFixed(1))}`);
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform vec2 fade;\nvarying float vFar;")
          .replace("#include <tonemapping_fragment>", `gl_FragColor.rgb *= ${FADE};\n#include <tonemapping_fragment>`);
        if (hangs) {
          shader.vertexShader = shader.vertexShader.replace("varying float vFar;", "varying float vFar;\nvarying vec2 vOver;").replace("vFar = -", "vOver = straight.xy - stand.xy;\nvFar = -");
          shader.fragmentShader = shader.fragmentShader.replace("varying float vFar;", "varying float vFar;\nvarying vec2 vOver;").replace("#include <clipping_planes_fragment>", `
            if (vFar < 4.4 && abs(vOver.x) < 3.4 && fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))) > max(${CLEAR}, smoothstep(1.9, 0.9, vOver.y))) discard;
            #include <clipping_planes_fragment>`);
        }
        if (!row) return;
        // Soot and lime that ran down the walls, and puddles between the tracks
        if (!material.userData.like)
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <color_fragment>", `#include <color_fragment>
              float puddle = 0.0;
              if (vFinish.w > 0.2) {
                float ran = texture(surfaceColor, vec3(vWorld.z * 0.23, vWorld.y * 0.045 + vWorld.x * 0.11, ${STAINS})).g;
                float spots = texture(surfaceColor, vec3(vWorld.zx * vec2(0.071, 0.16), ${STAINS})).g;
                float dirt = smoothstep(0.51, 0.45, ran);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.5, 0.2))) * 0.4, dirt * 0.8);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.28, 0.24), smoothstep(0.525, 0.56, ran) * 0.4);
                puddle = abs(vSurface.z - ${BED}) < 0.5 && abs(vWorld.y - origin.y + 0.2) < 0.2 ? smoothstep(0.52, 0.55, spots) : 0.0;
                diffuseColor.rgb *= 1.0 - 0.6 * puddle;
              }`)
            .replace("float metalnessFactor", "roughnessFactor = mix(roughnessFactor, 0.12, puddle);\nfloat metalnessFactor")
            .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.indirectSpecular *= 1.0 - 0.85 * puddle;") // else all that shows in them is the grey of the whole room
            .replace("normal = normalize(normal + along", "slope *= 1.0 - puddle;\nnormal = normalize(normal + along");
        Object.assign(shader.uniforms, { lamps: { value: row.lamps }, lampColor: { value: row.color }, haze: { value: row.haze }, round: { value: row.round } });
        shader.fragmentShader = shader.fragmentShader
          .replace("#include <common>", "#include <common>\nuniform vec2 taken;\nuniform vec3 origin;\nuniform vec4 lamps;\nuniform vec4 beam;\nuniform vec3 ahead;\nuniform vec3 lampColor;\nuniform vec3 haze;\nuniform vec4 round;")
          .replace("#include <lights_fragment_begin>", `#include <lights_fragment_begin>
            {
            float spot = (vWorld.z - origin.z - lamps.z) / lamps.w;
            for (int i = 0; i < 2; i++) {
              float z = lamps.z + lamps.w * (floor(spot) + float(i));
              if (z <= taken.x && z >= taken.y) continue;
              vec3 to = (viewMatrix * vec4(origin + vec3(lamps.xy, z), 1.0)).xyz + vViewPosition;
              float away = length(to);
              IncidentLight lamp;
              lamp.color = lampColor * pow2(saturate(1.0 - pow4(away / ${REACH.toFixed(1)}))) / max(away * away, 0.01);
              lamp.direction = to / away;
              lamp.visible = true;
              RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            }
            if (beam.w > 0.0) {
              vec3 from = vWorld - origin - beam.xyz;
              float away = length(from);
              IncidentLight lamp;
              lamp.color = vec3(1.0, 0.86, 0.62) * beam.w * smoothstep(0.55, 0.96, from.z / away) * pow2(saturate(1.0 - pow4(away / 46.0))) / (4.0 + away * away * 0.35);
              lamp.direction = normalize((viewMatrix * vec4(-from, 0.0)).xyz);
              lamp.visible = true;
              RE_Direct(lamp, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            }
            // The headlamp of your cart
            vec3 lit = vWorld - origin - ahead;
            float reach = length(lit);
            reflectedLight.directDiffuse += material.diffuseContribution * vec3(1.0, 0.8, 0.52) * saturate(dot(inverseTransformDirection(geometryNormal, viewMatrix), -lit / reach) + 0.12)
              * smoothstep(0.86, 0.985, -lit.z / reach) * smoothstep(42.0, 8.0, reach) * 26.0 / (30.0 + reach * reach);
            float close = abs(fract(spot) - 0.5) * 2.0;
            float high = vWorld.y - origin.y;
            float some = mix(0.35, 1.0, close * close);
            if (round.w > 0.0) some = 0.35 + 0.65 * smoothstep(-4.0, 8.0, high);
            if (round.w < 0.0) {
              // From the river, that lies in the middle
              vec3 river = normalize(vec3((origin.x - vWorld.x) * 0.8, -7.0 - high, 0.0) + 1e-3);
              float side = dot(inverseTransformDirection(geometryNormal, viewMatrix), river);
              some = (0.3 + 2.8 * pow(smoothstep(15.0, -7.0, high), 1.8)) * (0.18 + 0.82 * smoothstep(-0.3, 1.0, side));
            }
            ${material.userData.like ? "" : `if (round.w < 0.0 && vSurface.z < 11.5) {
              // Cracks in the rock, where it still glows
              float seam = abs(texture(surfaceColor, vec3(vWorld.zy * 0.13 + vWorld.x * 0.05, ${STAINS})).g - 0.5);
              float some = smoothstep(0.5, 0.62, texture(surfaceColor, vec3(vWorld.zy * 0.021, ${STAINS})).g) * smoothstep(1.0, -5.0, high) * step(5.5, abs(vWorld.x - origin.x));
              reflectedLight.indirectDiffuse += vec3(1.0, 0.2, 0.025) * (smoothstep(0.012, 0.0, seam) * 1.6 + smoothstep(0.07, 0.0, seam) * 0.1) * some;
            }`}
            reflectedLight.indirectDiffuse += material.diffuseContribution * round.rgb * some * (0.45 + 0.55 * abs(geometryNormal.z));
            }`)
          .replace("gl_FragColor.rgb *=", "gl_FragColor.rgb = mix(haze, gl_FragColor.rgb, exp(-vFar * 0.017));\ngl_FragColor.rgb *=");
      };
      return material;
    },
  };
}
const REACH = 17; // of a lamp
const [STAINS, BED] = [33, finishOf("soil").layer].map((layer) => layer.toFixed(1)); // layers of the textures

/* ---------- building ---------- */

/** Draws a line along z: what you see is on the right of the way along it. The picture on it goes on in the next piece. */
function along(to: T.Object3D, line: Line, paint: string, [from, till]: [number, number] = [0, -STEP], steps = 4) {
  const { size } = finishOf(read(paint)[0]);
  const fit = (size * Math.max(1, Math.round(STEP / size))) / STEP;
  const spots: number[] = [];
  const facing: number[] = [];
  const uv: number[] = [];
  const ways = line.slice(1).map(([x, y], i) => new T.Vector2(y - line[i][1], line[i][0] - x).normalize());
  const soft = (i: number, k: number) => {
    const next = ways[k];
    return next && ways[i].dot(next) > 0.75 ? ways[i].clone().add(next).normalize() : ways[i];
  };
  let far = 0;
  for (const [i, [bx, by]] of line.slice(1).entries()) {
    const [ax, ay] = line[i];
    const long = Math.hypot(bx - ax, by - ay);
    const [na, nb] = [soft(i, i - 1), soft(i, i + 1)];
    for (let k = 0; k < steps; k++) {
      const [z0, z1] = [from + ((till - from) * k) / steps, from + ((till - from) * (k + 1)) / steps];
      const corners = [[ax, ay, z0, na, far], [bx, by, z0, nb, far + long], [bx, by, z1, nb, far + long], [ax, ay, z1, na, far]] as const;
      for (const c of till < from ? [0, 3, 1, 1, 3, 2] : [0, 1, 3, 1, 2, 3]) {
        const [x, y, z, n, v] = corners[c];
        spots.push(x, y, z);
        facing.push(n.x, n.y, 0);
        uv.push(-z * fit, v);
      }
    }
    far += long;
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
  geometry.setAttribute("normal", new T.Float32BufferAttribute(facing, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.userData.metres = true;
  return add(to, geometry, paint, [0, 0, 0]);
}

/** A line moved to its right. */
const inside = (line: Line, by: number): Line =>
  line.map(([x, y], i) => {
    const [a, b] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [x + ((b[1] - a[1]) / long) * by, y - ((b[0] - a[0]) / long) * by];
  });

/** An arch that stands out of a vault by `by`, from z to z. */
function rib(to: T.Object3D, line: Line, by: number, from: number, till: number, paint: string) {
  const inner = inside(line, by);
  along(to, inner, paint, [from, till], 1);
  for (const [z, way] of [[from, 1], [till, -1]]) {
    const spots: number[] = [];
    for (let i = 1; i < line.length; i++) {
      const [a, b, c, d] = [line[i - 1], line[i], inner[i], inner[i - 1]].map(([x, y]) => [x, y, z]);
      for (const p of way > 0 ? [a, c, b, a, d, c] : [a, b, c, a, c, d]) spots.push(...p);
    }
    add(to, new T.BufferGeometry().setAttribute("position", new T.Float32BufferAttribute(spots, 3)), paint, [0, 0, 0]);
  }
}

const WALLS: Line = [[-3.8, -0.4], ...VAULT, [3.8, -0.4]];
const ARCH: Line = [[-DOOR.half, -0.35], ...arc(0, DOOR.spring, DOOR.half, DOOR.half, Math.PI, 0, 14), [DOOR.half, -0.35]];
const shapeOf = (line: Line) => new T.Shape(line.map(([x, y]) => new T.Vector2(x, y)));
/** Its sides only face inwards when it turns left, and all lines here turn right. */
const holeOf = (line: Line, by = 0) => new T.Path(line.map(([x, y]) => new T.Vector2(x + by, y)).reverse());

const hash = (i: number) => {
  const k = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return k - Math.floor(k);
};

type Shade = (x: number, y: number, z: number) => number;
/**
 * Builds something and gives it back as few meshes: one for its paints, and one for each set of props in it.
 * `shade` darkens it by hand, where soot settles and no light gets.
 */
function cooked(paint: T.Material, build: (to: T.Group) => void, shade?: Shade) {
  const root = new T.Group();
  build(root);
  merge(root, paint);
  const meshes = root.children.filter((node): node is T.Mesh<T.BufferGeometry, T.Material> => node instanceof T.Mesh && Boolean(node.geometry.attributes.position));
  for (const mesh of meshes) {
    if (shade) {
      const { position, color } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const k = shade(position.getX(i), position.getY(i), position.getZ(i));
        color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
      }
    }
    mesh.geometry = mergeVertices(sliced(mesh.geometry), 1e-3);
  }
  return meshes;
}

/** Cuts what is long along z, so that it can bend. An edge is always cut in its middle, so nothing opens between two triangles. */
function sliced(from: T.BufferGeometry, most = 1.6) {
  const { index, attributes: { position } } = from;
  const corner = (i: number) => (index ? index.getX(i) : i);
  const total = (index ?? position).count;
  let long = 0;
  for (let i = 0; i < total; i++) long = Math.max(long, Math.abs(position.getZ(corner(i)) - position.getZ(corner(i % 3 === 2 ? i - 2 : i + 1))));
  if (long <= most) return from;
  const parts = Object.entries(from.attributes).map(([name, { array, itemSize, normalized }]) => ({ name, array, size: itemSize, normalized }));
  const z = parts.slice(0, parts.findIndex(({ name }) => name === "position")).reduce((sum, { size }) => sum + size, 2);
  const out: number[][] = [];
  const cut = (a: number[], b: number[], c: number[]) => {
    const [ab, bc, ca] = [Math.abs(a[z] - b[z]), Math.abs(b[z] - c[z]), Math.abs(c[z] - a[z])];
    if (Math.max(ab, bc, ca) <= most) return void out.push(a, b, c);
    if (bc > ab && bc >= ca) return cut(b, c, a);
    if (ca > ab) return cut(c, a, b);
    const middle = a.map((value, i) => (value + b[i]) / 2);
    cut(a, middle, c);
    cut(middle, b, c);
  };
  const take = (i: number) => parts.flatMap(({ array, size }) => Array.from(array.slice(corner(i) * size, (corner(i) + 1) * size)));
  for (let i = 0; i < total; i += 3) cut(take(i), take(i + 1), take(i + 2));
  const cutUp = new T.BufferGeometry();
  let at = 0;
  for (const { name, array, size, normalized } of parts) {
    const list = new (array.constructor as Float32ArrayConstructor)(out.length * size);
    for (const [i, values] of out.entries()) for (let k = 0; k < size; k++) list[i * size + k] = values[at + k];
    cutUp.setAttribute(name, new T.BufferAttribute(list, size, normalized));
    at += size;
  }
  return cutUp;
}

/** Soot under the vault, damp at the foot of the walls. */
const sooty: Shade = (x, y) => {
  const up = smoothstep(y, 2.2, 4.4);
  const down = 1 - smoothstep(y, -0.2, 0.9);
  return y < -0.05 && Math.abs(x) < 3.6 ? 1 : 1 - 0.55 * up - 0.4 * down * smoothstep(Math.abs(x), 2.9, 3.7);
};

/** Three tracks, 6 m of them. `near` has what you only see close up. */
function tracks(to: T.Object3D, near: boolean, random: () => number, sleepers = 10) {
  for (const lane of LANES) {
    for (let i = 0; i < sleepers; i++) {
      const z = -0.3 - i * 0.6;
      const size: Vec3 = [1.5 + random() * 0.06, 0.12, 0.23 + random() * 0.03];
      const at: Vec3 = [lane + (random() - 0.5) * 0.04, -0.19, z + (random() - 0.5) * 0.03];
      const paint = `wood hsl(${24 + random() * 8}, ${18 + random() * 10}%, ${19 + random() * 7}%)`;
      if (!near) {
        block(to, size, paint, at);
        continue;
      }
      box(to, size, paint, at, 0.014).rotation.y = (random() - 0.5) * 0.03;
      for (const s of [-GAUGE, GAUGE]) {
        block(to, [0.2, 0.02, 0.13], RUST, [lane + s, -0.122, z]);
        for (const k of [-1, 1]) rod(to, 0.014, 0.05, RUST, [lane + s + k * 0.075, -0.1, z + k * 0.03], 0.02, 5);
      }
    }
    for (const s of [-GAUGE, GAUGE]) {
      const x = lane + s;
      const side: Line = near ? [[0.055, -0.13], [0.055, -0.118], [0.013, -0.1], [0.01, -0.045], [0.034, -0.03], [0.035, -0.01]] : [[0.055, -0.13], [0.035, -0.01]];
      along(to, side.map(([a, y]) => [x + a, y]), RUST);
      along(to, side.map(([a, y]): [number, number] => [x - a, y]).reverse(), RUST);
      along(to, [[x + 0.035, -0.01], [x + 0.028, 0], [x - 0.028, 0], [x - 0.035, -0.01]], STEEL);
    }
  }
}

function gravel(to: T.Object3D) {
  const bed: Line = [[3.85, -0.1], [3.2, -0.13], [3.02, -0.21], [1.45, -0.17], [1.1, -0.2], [0.75, -0.17], [-0.75, -0.17], [-1.1, -0.2], [-1.45, -0.17], [-3.02, -0.21], [-3.2, -0.13], [-3.85, -0.1]];
  along(to, bed, GRAVEL);
}

function stones(to: T.Object3D, random: () => number) {
  for (let i = 0; i < 110; i++) {
    const x = (random() - 0.5) * 6.2;
    const size = 0.022 + random() ** 2 * 0.05;
    const stone = add(to, new T.IcosahedronGeometry(size, 0), `stone hsl(${28 + random() * 14}, ${7 + random() * 9}%, ${28 + random() * 22}%)`, [x, -0.18 + size * 0.2, -random() * STEP]);
    stone.scale.set(1.2, 0.65, 0.9);
    stone.rotation.y = random() * 6;
  }
}

/* ---------- the looks ---------- */

type Style = { lamp: [x: number, y: number]; bulb: Vec3; color: string; strength: number; haze: string; round: string; from?: number };
/** Where the lamps hang, 12 m apart, how large their bulbs are, and what the air and the walls make of their light. In a cave more light comes `from` the roof, or from below. */
const STYLES: Record<Look, Style> = {
  brick: { lamp: [0, 3.55], bulb: [0.055, 0.075, 0.055], color: "#ffc78e", strength: 30, haze: "#1a130d", round: "#574432" },
  rock: { lamp: [1.25, 3.5], bulb: [0.04, 0.07, 0.04], color: "#ffc084", strength: 24, haze: "#15110d", round: "#483c30" },
  pipes: { lamp: [0, 3.52], bulb: [0.05, 0.05, 0.5], color: "#d8f0d0", strength: 30, haze: "#0e1512", round: "#35443a" },
  cavern: { lamp: [-3.45, 1.45], bulb: [0.04, 0.07, 0.04], color: "#ffb066", strength: 11, haze: "#0a3038", round: "#2f8794", from: 1 },
  crystal: { lamp: [-3.45, 1.45], bulb: [0.04, 0.07, 0.04], color: "#e4e9ff", strength: 25, haze: "#120f20", round: "#544d78", from: 1 },
  lava: { lamp: [3.45, 1.45], bulb: [0.04, 0.07, 0.04], color: "#ffb066", strength: 15, haze: "#1d0b05", round: "#ff8a45", from: -1 },
};
/** The looks where the tracks stand on a trestle in the open: half of how wide the cave is, how high, and where its foot is. */
const CAVES: Partial<Record<Look, { half: number; high: number; foot: number }>> = {
  cavern: { half: 17, high: 15.5, foot: -5 }, // the water
  crystal: { half: 10.5, high: 12.5, foot: -6.5 },
  lava: { half: 20, high: 18, foot: -6.5 },
};
const LOOKS = Object.keys(STYLES) as Look[];

/** `near` is what you only see close up, `far` stands there instead further away, `lamp` hangs in every other piece. */
const SIGNS: Partial<Record<Look, Hung[][]>> = {
  brick: [[["head", [3.77, 1.45, -4.4], -Math.PI / 2]], [["tracks", [-3.77, 1.35, -2.6], Math.PI / 2]], []],
  pipes: [[["volts", [-3.69, 1.5, -3], Math.PI / 2, 0.7]], [], [["head", [3.78, 2.1, -1.4], -Math.PI / 2]]],
};
type Kit = { shell: Many[]; near: Many[]; far: Many[]; dress: Many[][]; lamp: Many[]; tracks: Many[]; stones: Many[]; cliffs: Many[] };
/** What is ahead, and what you see in the mirror. */
type Many = { mesh: T.InstancedMesh; back: T.InstancedMesh };

/** What a wall of bricks is up to its vault, `side` -1 on the left. Hang things on what you get: x runs along it, z into the tunnel. */
function sideOf(to: T.Object3D, side: number) {
  return group(to, [side * 3.8, 0, side < 0 ? 0 : -STEP], (-side * Math.PI) / 2);
}

function cables(to: T.Object3D, x: number, heights: number[], sag: number) {
  for (const [i, y] of heights.entries()) {
    const points = Array.from({ length: 13 }, (_, k) => new T.Vector3(x + Math.sign(-x) * 0.02 * i, y - sag * Math.sin(((k % 4) / 4) * Math.PI), (-k * STEP) / 12));
    add(to, new T.TubeGeometry(new T.CatmullRomCurve3(points), 24, 0.018 + (i % 2) * 0.008, 5), i % 2 ? "rubber #2a2422" : "rubber #171518", [0, 0, 0]);
  }
  for (const k of [0, 1, 2]) block(to, [0.07, 0.05 + heights[0] - heights[heights.length - 1] + 0.06, 0.03], IRON, [x, (heights[0] + heights[heights.length - 1]) / 2 - 0.02, -k * 2 - 0.02]);
}

function brickShell(to: T.Group) {
  along(to, VAULT, BRICK);
  for (const s of [-1, 1]) {
    const course: Line = [[-3.8, SPRING - 0.1], [-3.72, SPRING - 0.08], [-3.68, SPRING + 0.02], [-3.7, SPRING + 0.06], [-3.8, SPRING + 0.09]];
    along(to, s < 0 ? course : course.map(([x, y]): [number, number] => [-x, y]).reverse(), STONE);
  }
  // Half of a rib at each end, for the next piece has the other half
  rib(to, WALLS, 0.14, 0, -0.26, RIB);
  rib(to, WALLS, 0.14, -STEP + 0.26, -STEP, RIB);
  cables(to, -3.66, [2.42, 2.34, 2.26], 0.05);
  cables(to, 3.68, [2.25], 0.05);
  along(to, circle(3.6, 2.5, 0.09, 9), "chipped #6b4a3c");
  for (const z of [-1, -3, -5]) add(to, new T.CylinderGeometry(0.115, 0.115, 0.06, 10).rotateX(Math.PI / 2), IRON, [3.6, 2.5, z]);
}

function brickWalls(to: T.Group, kind: number, random: () => number) {
  for (const side of [-1, 1]) {
    const wall = sideOf(to, side);
    const niche = kind === 0 && side < 0;
    const plain: Line = side < 0 ? [[-3.8, -0.35], [-3.8, SPRING]] : [[3.8, SPRING], [3.8, -0.35]];
    if (!niche) along(to, plain, BRICK);
    else {
      along(to, plain, BRICK, [0, -2.25], 2);
      along(to, plain, BRICK, [-3.75, -STEP], 2);
      const front = shapeOf([[2.25, -0.35], [2.25, SPRING], [3.75, SPRING], [3.75, -0.35]]);
      const hole: Line = [[2.5, -0.1], ...arc(3, 1.2, 0.5, 0.5, Math.PI, 0, 10), [3.5, -0.1]];
      front.holes.push(holeOf(hole));
      add(wall, new T.ShapeGeometry(front, 1), BRICK, [0, 0, 0]);
      const depth = group(wall, [0, 0, 0]);
      along(depth, hole, BRICK, [0, -0.6], 1);
      block(depth, [1, 1.85, 0.02], "brick #4a332a", [3, 0.8, -0.6]);
      block(depth, [1, 0.04, 0.6], STONE, [3, -0.1, -0.3]);
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI;
        const brick = box(wall, [0.1, 0.24, 0.05], "leather #5e3b2f", [3 + Math.cos(a) * 0.62, 1.2 + Math.sin(a) * 0.62, 0.01], 0.006);
        brick.rotation.z = a - Math.PI / 2;
      }
      prop(wall, "rails/crate-low", [3, -0.08, -0.34], 0.1);
      prop(wall, "rails/lantern", [3.1, 0.25, -0.34], 0.5);
      prop(wall, "rails/hand-truck", [4.6, -0.12, 0.3], Math.PI + 0.2).rotation.x = -0.18;
    }
    if (kind === 1 && side > 0) {
      prop(wall, "rails/utility-box", [2.4, -0.12, 0.24]);
      box(wall, [0.05, 1.1, 0.05], IRON, [2.4, 1.5, 0.03]);
      prop(wall, "rails/drum", [3.4, -0.12, 0.36], 1, 1);
      prop(wall, "rails/jerrycan", [4.05, -0.12, 0.25], 0.4);
    }
    if (kind === 2 && side < 0) {
      prop(wall, "rails/telephone", [3, 1.15, 0.01]);
      prop(wall, "rails/barrel", [4.4, -0.12, 0.42], 0.6, 0.85);
      prop(wall, "rails/crate", [1.7, -0.12, 0.34], Math.PI / 2 + 0.08);
      prop(wall, "rails/bucket", [2.5, -0.12, 0.3], random() * 3);
    }
  }
}

/** A pipe's outline, seen from outside. */
const circle = (x: number, y: number, r: number, sides: number): Line => arc(x, y, r, r, 0, Math.PI * 2, sides);

function rockShell(to: T.Group) {
  prop(to, "rails/rock-left", [0, -1, -STEP / 2]);
  prop(to, "rails/rock-right", [0, -1, -STEP / 2]);
  prop(to, "rails/frame", [0, -0.5, 0]);
}

/** What is behind the scans of rock, and shows in their gaps. */
function rockBack(to: T.Group) {
  lumpy(along(to, inside(WALLS, -0.8), "soil #6b5f52", undefined, 6), 0.3, 4, 0);
  cables(to, 3.42, [2.62, 2.55], 0.12);
}

/** Where you are too far away to see that the scans are missing. */
function rockFar(to: T.Group) {
  lumpy(along(to, WALLS, "soil #6b5f52", undefined, 6), 0.16, 4, 0);
  for (const s of [-1, 1]) block(to, [0.24, 4, 0.24], SLEEPER, [s * 3.3, 1.6, 0]);
  block(to, [6.6, 0.3, 0.3], SLEEPER, [0, 3.76, 0]);
}

function rockThings(to: T.Group, kind: number, random: () => number) {
  prop(to, "rails/rocks", [kind === 1 ? 3.6 : -3.6, -0.35, -2.4 - random() * 2], random() * 6, 0.6);
  if (kind === 0) {
    prop(to, "rails/crate", [-3.2, -0.15, -4.4], 0.2);
    prop(to, "rails/barrel", [3.3, -0.15, -1.6], 1, 0.85);
  }
  if (kind === 1) {
    prop(to, "rails/bucket", [-3.25, -0.13, -1.3], 1);
    prop(to, "rails/crate-low", [-3.3, -0.14, -2], 1.4);
    prop(to, "rails/jerrycan", [3.2, -0.14, -4.6], 2);
  }
}

const BOX: Line = [[-3.8, -0.35], [-3.8, 3.3], [-3.2, 3.95], [3.2, 3.95], [3.8, 3.3], [3.8, -0.35]];
function pipesShell(to: T.Group) {
  along(to, [[-3.8, 1.35], ...BOX.slice(1, -1), [3.8, 1.35]], "concrete #9c9a8d");
  along(to, [[-3.8, -0.35], [-3.8, 1.35]], "chipped #4f6a5c");
  along(to, [[3.8, 1.35], [3.8, -0.35]], "chipped #4f6a5c");
  cables(to, -3.74, [2.3, 2.22, 2.14], 0.03);
  for (const s of [-1, 1]) block(to, [0.02, 0.05, STEP], "paint #c9b25a", [s * 3.795, 1.37, -STEP / 2]);
  // Beams of concrete, every three metres
  for (const z of [-0.12, -3, -STEP + 0.12]) {
    const deep = z === -3 ? 0.18 : 0.12;
    rib(to, BOX, 0.2, z + deep, z - deep, "concrete #87857a");
  }
  // All that runs along up there is higher than the answers seem from any track
  const hung = [-1.5, -4.5];
  const line = (x: number, y: number, r: number, paint: string) => {
    along(to, circle(x, y, r, r > 0.1 ? 12 : 8), paint);
    for (const z of hung) {
      add(to, new T.CylinderGeometry(r * 1.22, r * 1.22, 0.07, r > 0.1 ? 12 : 8).rotateX(Math.PI / 2), IRON, [x, y, z]);
      if (y > 2.2) rod(to, 0.012, 3.95 - y, IRON, [x, (3.95 + y) / 2, z - 0.06], undefined, 5);
      else block(to, [0.3, 0.04, 0.05], IRON, [Math.sign(x) * 3.68, y - r - 0.02, z]);
    }
  };
  line(-3.25, 3.48, 0.17, "chipped #b9ae95");
  line(-2.9, 3.68, 0.1, "metal #a7663f");
  line(-2.68, 3.72, 0.06, "chipped #a53a2c");
  line(3.5, 0.75, 0.11, "chipped #4a6f86");
  line(3.5, 0.45, 0.07, "metal #a7663f");
  for (let i = 0; i < 3; i++) prop(to, "rails/duct", [2.7, 3.38, -1 - i * 2], 0, [1, 1, 1.12]);
  for (const z of [-1.6, -4.6]) block(to, [0.8, 0.04, 0.05], IRON, [2.7, 3.35, z]);
}

function pipesThings(to: T.Group, kind: number) {
  const wall = sideOf(to, -1);
  if (kind === 0) {
    // A door that nobody has opened for a while
    box(wall, [1.16, 2.2, 0.1], "chipped #6d7a72", [3, 0.95, 0], 0.01);
    box(wall, [0.92, 2.04, 0.12], "chipped #8a4b34", [3, 0.9, 0.01], 0.015);
    for (const y of [0.35, 1.4]) box(wall, [0.74, 0.66, 0.02], "chipped #7e432f", [3, y, 0.075], 0.008);
    rod(wall, 0.02, 0.12, "metal #b98f47", [3.36, 0.92, 0.12]).rotation.z = Math.PI / 2;
    block(wall, [1.3, 0.12, 0.5], "concrete #87857a", [3, -0.14, 0.2]);
  }
  if (kind === 1) {
    prop(wall, "rails/utility-box", [2.2, -0.1, 0.24]);
    prop(wall, "rails/valve", [4, 0.5, 0.18]);
    for (const [y0, y1] of [[-0.2, 0.52], [0.86, 3.4]]) rod(wall, 0.075, y1 - y0, "chipped #a53a2c", [4, (y0 + y1) / 2, 0.18]);
  }
  if (kind === 2) {
    prop(wall, "rails/drum", [1.7, -0.1, 0.4], 0.5);
    prop(wall, "rails/drum", [2.35, -0.1, 0.36], 2.2);
    prop(wall, "rails/crate", [4.4, -0.1, 0.35], Math.PI / 2);
  }
}

/** Makes a surface uneven. Both ends of a piece stay the same for every `seed`, so that they fit together, also turned round. */
function lumpy(mesh: T.Mesh, by: number, seed: number, foot: number) {
  const { position, normal } = mesh.geometry.attributes;
  const waves = (random: () => number) => {
    const list = Array.from({ length: 6 }, (_, i) => [1 + (i % 2), (0.3 + random() * 0.9) / Math.max(1, by * 1.6), random() * 6]);
    return (round: number, z: number) => list.reduce((sum, [turns, fine, b]) => sum + Math.cos((z / STEP) * Math.PI * 2 * turns) * Math.sin(round * fine + b) / turns, 0) / 2;
  };
  const [ends, middle] = [waves(seeded(1)), waves(seeded(seed + 10))];
  const spot = new T.Vector3();
  const sums = new Map<string, T.Vector3>();
  const key = (i: number) => [position.getX(i), position.getY(i), position.getZ(i) % STEP].map((v) => Math.round(v * 200) + 0).join();
  const keys = Array.from({ length: position.count }, (_, i) => key(i));
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const reach = Math.hypot(x, y - foot);
    const [round, own] = [Math.atan2(y - foot, Math.abs(x)) * reach, Math.atan2(y - foot, x) * reach];
    const k = 1 - ((ends(round, z) + middle(own, z) * 1.6 * Math.sin((z / STEP) * Math.PI) ** 2) * by) / reach;
    position.setXYZ(i, x * k, foot + (y - foot) * k, z);
  }
  const [a, b, c] = [new T.Vector3(), new T.Vector3(), new T.Vector3()];
  for (let i = 0; i < position.count; i += 3) {
    a.fromBufferAttribute(position, i);
    b.fromBufferAttribute(position, i + 1).sub(a);
    c.fromBufferAttribute(position, i + 2).sub(a);
    b.cross(c);
    for (const n of [i, i + 1, i + 2]) sums.set(keys[n], (sums.get(keys[n]) ?? new T.Vector3()).add(b));
  }
  for (let i = 0; i < position.count; i++) normal.setXYZ(i, ...spot.copy(sums.get(keys[i])!).normalize().toArray());
}

const WATER = CAVES.cavern!.foot;
const ROOF = CAVES.cavern!; // over the water
const roofAt = (x: number) => WATER + ROOF.high * Math.sqrt(Math.max(0, 1 - (x / ROOF.half) ** 2));

/** A deck of timber with railings. What carries it stands 3 m apart in timber, or 6 m in iron. */
function trestle(to: T.Group, iron = false) {
  const random = seeded(9);
  for (let i = 0; i < 12; i++) block(to, [7.2 + random() * 0.3, 0.14, 0.26], `wood hsl(28, ${16 + random() * 8}%, ${(iron ? 13 : 20) + random() * 8}%)`, [(random() - 0.5) * 0.15, -0.2, -0.25 - i * 0.5]);
  for (const x of [-3, -1.1, 1.1, 3])
    if (iron) for (const [w, h, y] of [[0.26, 0.03, -0.285], [0.26, 0.03, -0.655], [0.025, 0.36, -0.47]]) block(to, [w, h, STEP], GIRDER, [x, y, -STEP / 2]);
    else block(to, [0.26, 0.36, STEP], SLEEPER, [x, -0.45, -STEP / 2]);
  if (iron) prop(to, "rails/trestle", [0, -10.66, -STEP / 2]);
  else prop(to, "rails/bent", [0, -8.2, -1.5]);
  for (const s of [-1, 1]) {
    for (const k of [0, 1]) block(to, [0.22, 0.05, STEP - 0.02], iron ? GIRDER : `boards #${k ? "7d6248" : "6e5743"}`, [s * (3.12 + k * 0.24), -0.105, -STEP / 2]);
    for (const z of [-0.6, -3.6]) box(to, iron ? [0.05, 1.3, 0.05] : [0.09, 1.3, 0.09], iron ? GIRDER : "wood #5b4636", [s * 3.5, 0.45, z]);
    for (const y of [0.55, 1])
      if (iron) rod(to, 0.022, STEP, GIRDER, [s * 3.5, y, -STEP / 2], undefined, 6).rotation.x = Math.PI / 2;
      else block(to, [0.05, 0.11, STEP], "boards #77604a", [s * 3.44, y, -STEP / 2]);
  }
}
const GIRDER = "dull #5d4a40";

function cavernThings(to: T.Group, kind: number, random: () => number) {
  lumpy(along(to, arc(0, WATER - 1, ROOF.half, ROOF.high + 1, Math.PI, 0, 34), "soil #6d7a7c", undefined, 8), 0.75, kind, WATER);
  const s = kind % 2 ? 1 : -1;
  const hang = (x: number, z: number, size: number) => prop(to, "rails/stalactites", [x, roofAt(x) - 4.1 * size, z], random() * 6, [size * 1.15, size, size * 1.15]);
  hang(s * (5.5 + random() * 2), -2, 1 + random() * 0.3);
  hang(-s * (9 + random() * 2), -4.4, 1.1);
  // One that grew up from the water
  prop(to, "rails/stalactites", [s * (9.5 + random() * 2), WATER + 3.4, -4], 0, 0.85).rotation.x = Math.PI;
  prop(to, "rails/boulder", [-s * (11 + random() * 2), WATER - 1.6, -2.6], random() * 6, [4, 4 + random() * 2, 4]);
  prop(to, "rails/rocks", [s * (8 + random() * 3), WATER - 0.5, -1.4], random() * 6, 1.9);
}

/** The rock round the crystals: closed below, for the light goes down there too. */
const GEODE = { x: 10.5, up: 7, down: 6, y: -0.5 };
function geodeShell(to: T.Object3D, kind: number) {
  const { x, up, down, y } = GEODE;
  const rock = along(to, [...arc(0, y, x, up, Math.PI, 0, 26), ...arc(0, y, x, down, 0, -Math.PI, 22).slice(1)], "soil #5a5566", undefined, 6);
  lumpy(rock, 0.7, kind, y);
  return rock.geometry;
}

/** Quartz that grew out of the rock of a geode, 6 m of it. It is never in the way of the tracks. They stand in a few large groups, with bare rock between them. */
function geode(kind: number) {
  const random = seeded(40 + kind);
  const names = ["position", "normal", "axis", "side", "grown", "inside", "rim"] as const;
  const list = Object.fromEntries(names.map((name) => [name, [] as number[]])) as Record<(typeof names)[number], number[]>;
  const [a, b, c, d, n, e, side, up, apex] = Array.from({ length: 9 }, () => new T.Vector3());
  const any = (k: number) => new T.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(k * 2);
  /** Six uneven sides that narrow a little, and a point whose faces don't meet in the middle. */
  const sides = 6;
  const quartz = (at: T.Vector3, way: T.Vector3, r: number, long: number, tone: number) => {
    side.copy(any(1)).cross(way).normalize();
    up.crossVectors(way, side);
    const edges = Array.from({ length: sides }, (_, i) => ({ a: ((i + (random() - 0.5) * 0.3) / sides) * Math.PI * 2, r: 0.86 + random() * 0.28, tip: r * (0.8 + random() * 1.2) }));
    const corner = (i: number, on: number, k: number, to: T.Vector3) => {
      const { a, r: wide } = edges[i % sides];
      return to.copy(at).addScaledVector(side, Math.cos(a) * wide * k * r).addScaledVector(up, Math.sin(a) * wide * k * r).addScaledVector(way, on);
    };
    apex.copy(at).addScaledVector(way, long).addScaledVector(side, (random() - 0.5) * r * 0.6).addScaledVector(up, (random() - 0.5) * r * 0.6);
    /** Its edges catch the light, but not the one across from corner `open`, where two halves of a face meet. */
    const face = (open: number, ...corners: [T.Vector3, number][]) => {
      n.subVectors(corners[1][0], corners[0][0]).cross(e.subVectors(corners[2][0], corners[0][0])).normalize();
      for (const [i, [p, on]] of corners.entries()) {
        e.subVectors(p, at);
        list.rim.push(Number(i === 0 || open === 0), Number(i === 1 || open === 1), Number(i === 2 || open === 2));
        list.position.push(p.x, p.y, p.z);
        list.normal.push(n.x, n.y, n.z);
        list.axis.push(way.x, way.y, way.z);
        list.side.push(side.x, side.y, side.z);
        list.grown.push(on, tone, r);
        list.inside.push(e.dot(side) / r, e.dot(up) / r, e.dot(way) / r);
      }
    };
    for (let i = 0; i < sides; i++) {
      const [p, q] = [long - edges[i].tip, long - edges[(i + 1) % sides].tip];
      corner(i, -r, 1, a);
      corner(i + 1, -r, 1, b);
      corner(i + 1, q, 0.86, c);
      corner(i, p, 0.86, d);
      face(1, [a, 0], [b, 0], [c, q / long]);
      face(2, [a, 0], [c, q / long], [d, p / long]);
      face(-1, [d, p / long], [c, q / long], [apex, 1]);
    }
  };
  // They stand on the rock as it is
  const rock = geodeShell(new T.Group(), kind).attributes;
  const spots = Array.from({ length: rock.position.count }, (_, k) => {
    const i = Math.floor(k / 3);
    const [u, v] = [random() ** 0.5, random()];
    const mix = (from: T.BufferAttribute | T.InterleavedBufferAttribute) => {
      const [p, q, s] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(from, i * 3 + k));
      return p.multiplyScalar(1 - u).addScaledVector(q, u * (1 - v)).addScaledVector(s, u * v);
    };
    return { at: mix(rock.position), out: mix(rock.normal).normalize() };
  });
  const way = new T.Vector3();
  const tip = new T.Vector3();
  const blocks = (r: number) => Math.abs(tip.x) < 4.4 + r && tip.y > -1.6 - r && tip.y < 5.6 + r;
  for (let i = 0; i < 4; i++) {
    // One on each part of the way round, a little further on in every kind
    const there = spots.filter(({ at }) => Math.floor((Math.atan2(at.y - GEODE.y, at.x) / Math.PI / 2 + 1 + kind / 12) * 4) % 4 === i);
    const { at: foot } = there[Math.floor(random() * there.length)];
    const huge = i % 3 === kind;
    const size = huge ? 0.85 + random() * 0.3 : 0.45 + random() * 0.25;
    const tone = i === (kind + 1) % 4 ? 1 : i === 3 && kind === 1 ? 0.06 : 0.46; // most of it violet
    // The largest in the middle, and round it they get smaller and lean out more
    const wide = size * 2.3;
    const bed = spots.filter(({ at }) => at.distanceTo(foot) < wide).sort((a, b) => a.at.distanceTo(foot) - b.at.distanceTo(foot));
    for (const [k, { at: root, out: up }] of bed.slice(0, 30).entries()) {
      const far = root.distanceTo(foot) / wide;
      way.copy(up).addScaledVector(tip.copy(root).sub(foot), (0.7 * far) / wide).add(any(0.2 + far * 0.3)).normalize();
      const r = size * (k ? (0.56 - 0.4 * far) * (0.65 + random() * 0.7) : 1);
      let long = r * (k ? 2.6 + random() * 3.4 : 6 + random() * 3);
      const at = root.clone().addScaledVector(up, -0.5 * r);
      while (long > r * 2.4 && [0.5, 0.75, 1].some((t) => blocks((tip.copy(at).addScaledVector(way, long * t), r)))) long *= 0.88;
      quartz(at, way.clone(), r, long, T.MathUtils.clamp(tone + (random() - 0.5) * 0.2, 0, 1));
    }
  }
  const shape = new T.BufferGeometry();
  for (const name of names) shape.setAttribute(name, new T.Float32BufferAttribute(list[name], 3));
  return shape;
}

/**
 * Clear, violet and green-blue quartz. You see into it: a line of sight is bent where it goes in, followed to the side where it comes out
 * again, and has the colour of what is there, less what the stone takes away on that length.
 */
function crystalPaint(way: Way, { lamps, color, haze }: Row) {
  return new T.ShaderMaterial({
    uniforms: { course: way.course, stand: way.stand, fade: way.fade, origin: way.origin, beam: way.beam, ahead: way.ahead, lamps: { value: lamps }, lampColor: { value: color }, haze: { value: haze } },
    vertexShader: `
      ${FOLLOW}
      attribute vec3 axis; attribute vec3 side; attribute vec3 grown; attribute vec3 inside; attribute vec3 rim;
      varying vec3 vRim; varying vec3 vSpot; varying vec3 vNormal; varying vec3 vAxis; varying vec3 vSide; varying vec3 vGrown; varying vec3 vInside;
      void main() {
        mat3 turned = mat3(instanceMatrix);
        vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vSpot = world.xyz;
        vNormal = turned * normal;
        vAxis = turned * axis;
        vSide = turned * side;
        vGrown = grown;
        vInside = inside;
        vRim = rim;
        ${PLACE("world.xyz", "0.5")}
      }`,
    fragmentShader: `
      uniform vec2 fade; uniform vec3 origin; uniform vec4 lamps; uniform vec3 lampColor; uniform vec3 haze; uniform vec4 beam; uniform vec3 ahead;
      varying float vFar; varying vec3 vSpot; varying vec3 vNormal;
      vec3 one, two; vec2 strong; // which way to the lamps, and how strong they are
      void findLamps() {
        float spot = (vSpot.z - origin.z - lamps.z) / lamps.w;
        one = origin + vec3(lamps.xy, lamps.z + lamps.w * floor(spot)) - vSpot;
        two = one + vec3(0.0, 0.0, lamps.w);
        vec2 away = vec2(length(one), length(two));
        one /= away.x;
        two /= away.y;
        strong = pow(clamp(1.0 - pow(away / 22.0, vec2(4.0)), 0.0, 1.0), vec2(2.0)) / (4.0 + away * away * 0.4);
      }
      /** Dim rock full of crystals, and the lamps. */
      vec3 room(vec3 way) {
        float bits = sin(way.x * 11.0 + way.y * 5.0) * sin(way.y * 9.0 - way.z * 7.0 + 1.3) * sin(way.z * 13.0 + way.x * 4.0);
        vec3 rock = mix(vec3(0.005, 0.004, 0.012), vec3(0.06, 0.052, 0.1), smoothstep(-0.8, 0.9, way.y)) * (0.45 + 2.6 * smoothstep(0.06, 0.32, bits));
        vec2 k = max(vec2(0.0), vec2(dot(way, one), dot(way, two)));
        return rock + lampColor * dot(strong, k * k * 0.22 + pow(k, vec2(14.0)) * 1.6 + pow(k, vec2(160.0)) * 16.0);
      }
      /** What clear, violet (0.5) and green-blue (1) quartz takes away from white light on a metre. */
      vec3 takes(float tone) {
        return mix(mix(vec3(0.10, 0.085, 0.06), vec3(0.5, 1.15, 0.25), smoothstep(0.08, 0.45, tone)), vec3(1.05, 0.3, 0.32), smoothstep(0.65, 0.95, tone));
      }
      /** With the lamps of a train on it. */
      vec4 seenFromHere(vec3 color, vec3 clear, vec3 n) {
        if (beam.w > 0.0) {
          vec3 from = vSpot - origin - beam.xyz;
          float far = length(from);
          color += clear * vec3(1.0, 0.86, 0.62) * beam.w * smoothstep(0.55, 0.96, from.z / far) / (14.0 + far * far) * (0.12 + 0.3 * abs(dot(n, from / far)));
        }
        vec3 lit = vSpot - origin - ahead;
        float reach = length(lit);
        color += clear * vec3(1.0, 0.8, 0.52) * (0.1 + 0.5 * abs(dot(n, lit / reach))) * smoothstep(0.86, 0.985, -lit.z / reach) * smoothstep(42.0, 8.0, reach) * 7.0 / (30.0 + reach * reach);
        return vec4(mix(haze, color, exp(-vFar * 0.017)) * ${FADE}, 1.0);
      }
      varying vec3 vRim; varying vec3 vAxis; varying vec3 vSide; varying vec3 vGrown; varying vec3 vInside;
      void main() {
        findLamps();
        vec3 n = normalize(vNormal), axis = normalize(vAxis), side = normalize(vSide), up = cross(axis, side);
        // Growth lines across the sides, and faces that are never quite flat
        n = normalize(n + axis * (sin(vInside.z * 23.0 + sin(vInside.z * 7.0) * 3.0) * 0.035 + sin(vInside.z * 2.3 + vGrown.y * 40.0) * 0.05));
        vec3 to = normalize(vSpot - cameraPosition);
        float shine = 0.04 + 0.96 * pow(1.0 - abs(dot(to, n)), 5.0);
        vec3 into = refract(to, n, 0.65);
        float along = vGrown.x, tone = vGrown.y;
        // On through the six sides, twice: where it meets one from within it is thrown back
        vec3 p = vInside;
        vec3 d = vec3(dot(into, side), dot(into, up), dot(into, axis));
        float path = 0.0;
        float edge = 1.0;
        for (int k = 0; k < 2; k++) {
          float first = 9.0, second = 9.0;
          vec2 wall = vec2(1.0, 0.0);
          for (int i = 0; i < 6; i++) {
            float a = (float(i) + 0.5) * 1.0472;
            vec2 m = vec2(cos(a), sin(a));
            float s = dot(d.xy, m);
            if (s < 1e-3) continue;
            float t = max(0.0, (0.9 - dot(p.xy, m)) / s);
            if (t < first) { second = first; first = t; wall = m; } else second = min(second, t);
          }
          first = min(first, 4.0);
          path += first;
          p += d * first;
          edge *= smoothstep(0.0, 0.12, second - first) * 0.45 + 0.55;
          d.xy -= 2.0 * dot(d.xy, wall) * wall;
        }
        vec3 out2 = side * d.x + up * d.y + axis * d.z;
        vec3 clear = exp(-takes(tone) * (path * 0.6 + 0.2) * mix(0.35, 1.5, along));
        // Light that comes up from the root, and white veils where it cracked as it grew
        float root = exp(-max(0.0, p.z) * 0.42);
        vec3 seen = room(out2) * 1.5 + vec3(0.62, 0.58, 0.8) * root * (0.04 + 1.0 * dot(strong, vec2(1.0)) + 0.13 * smoothstep(0.5, 0.8, vGrown.z));
        float veil = smoothstep(0.7, 1.0, sin(dot(p, vec3(2.3, 1.1, 1.9)) + sin(p.z * 1.7) * 1.2)) * smoothstep(0.9, 0.2, along);
        seen += (vec3(0.04) + lampColor * dot(strong, vec2(1.0)) * 0.2) * veil;
        vec3 color = seen * clear * edge * (1.0 - shine) + room(reflect(to, n)) * shine * 1.3;
        vec2 lit = max(vec2(0.0), vec2(dot(n, one), dot(n, two)));
        color += lampColor * dot(strong, lit) * mix(0.09, 0.015, along) * clear; // dust and small scars on it
        // Its edges are a little worn, and catch the light
        vec3 wide = vRim / (fwidth(vRim) * 0.8 + 0.008);
        color += lampColor * dot(strong, vec2(1.0)) * 0.1 * clear * (1.0 - smoothstep(0.0, 1.0, min(wide.x, min(wide.y, wide.z)))) * smoothstep(26.0, 6.0, vFar);
        gl_FragColor = seenFromHere(color, clear, n);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

/** Columns of basalt, as they stand where lava cooled, below a vault of rock. */
function basalt(to: T.Group, kind: number, random: () => number) {
  const { half, high, foot } = CAVES.lava!;
  lumpy(along(to, arc(0, foot, half + 0.6, high, Math.PI, 0, 30), "soil #55504e", undefined, 6), 0.8, kind, foot);
  for (const s of [-1, 1])
    for (let row = 0; row < 4; row++)
      for (let i = 0; i < 6; i++) {
        const [r, x] = [0.52, half - 0.3 - row * 0.92];
        const top = foot + [13, 7, 3.4, 1.2][row] + (random() - 0.5) * 2.6 + Math.sin((i / 6) * Math.PI * 2 + kind) * 0.9;
        const grey = 21 + random() * 10;
        const column = add(to, new T.CylinderGeometry(r * 1.02, r * 1.06, top - foot + 1, 6, 1), `stone hsl(${18 + random() * 14}, 7%, ${grey}%)`, [s * x, (top + foot - 1) / 2, -(i + (row % 2) / 2 + 0.25)]);
        column.rotation.set((random() - 0.5) * 0.03, Math.PI / 6, (random() - 0.5) * 0.05);
      }
}

/** The end of a cave: a cliff round the mouth of a tunnel, down into the deep. Faces +z. */
function cliffs(to: T.Group, paint: string) {
  const hole = [...inside(WALLS, -0.5)];
  const [round, out] = [60, 9];
  const random = seeded(8);
  const waves = Array.from({ length: 9 }, () => [(random() - 0.5) * 0.9, (random() - 0.5) * 0.9, random() * 6]);
  const spot = (i: number, k: number): Vec3 => {
    const a = (i / round) * Math.PI * 2;
    const [dx, dy] = [Math.cos(a), Math.sin(a)];
    let near = 9;
    for (let n = 0; n < hole.length; n++) {
      const [[ax, ay], [bx, by]] = [hole[n], hole[(n + 1) % hole.length]];
      const [ex, ey] = [bx - ax, by - ay];
      const d = dx * ey - dy * ex;
      const t = (ax * ey - (ay - 1.5) * ex) / d;
      const u = (ax * dy - (ay - 1.5) * dx) / d;
      if (t > 0 && u >= 0 && u <= 1) near = Math.min(near, t);
    }
    const r = near + (24 - near) * (k / out) ** 1.5;
    const [x, y] = [dx * r, 1.5 + dy * r];
    const lumps = waves.reduce((sum, [p, q, b]) => sum + Math.sin(x * p * 2 + y * q * 2 + b), 0) * 0.32;
    return [x, y, k ? lumps * Math.min(1, k / 2) + 0.03 * k * k * 0.6 : -0.2];
  };
  const geometry = new T.PlaneGeometry(1, 1, round, out);
  const { position, uv } = geometry.attributes;
  for (let k = 0; k <= out; k++)
    for (let i = 0; i <= round; i++) {
      const n = k * (round + 1) + i;
      const at = spot(i % round, k);
      position.setXYZ(n, ...at);
      uv.setXY(n, at[0], at[1]);
    }
  geometry.computeVertexNormals();
  if (geometry.attributes.normal.getZ(round * 3) < 0) {
    geometry.index!.array.reverse();
    geometry.computeVertexNormals();
  }
  geometry.userData.metres = true;
  add(to, geometry, paint, [0, 0, 0]);
}

/** Below a floor that fell in: 10 m of a shaft, black at its foot. */
function pit(to: T.Group) {
  const long = 10;
  const [x, foot] = [3.9, -13];
  const side = (line: Line, z: [number, number]) => lumpy(along(to, line, "rubble #5d5145", z, 7), 0.16, 3, foot);
  side([[-x, foot], [-x, -0.3]], [0, -long]);
  side([[x, -0.3], [x, foot]], [0, -long]);
  for (const [z, turn] of [[0, Math.PI], [-long, 0]]) {
    const end = add(to, new T.PlaneGeometry(x * 2 + 0.4, -foot - 0.12, 12, 8), "rubble #6d6052", [0, foot / 2 - 0.12, z]);
    end.rotation.y = turn;
  }
  for (let i = 0; i < 8; i++) {
    const s = i % 2 ? 1 : -1;
    prop(to, "rails/rocks", [s * (3.1 + hash(i) * 0.6), -0.7 - hash(i + 9) * 0.5, i < 4 ? -0.3 : -long + 0.3], i, 0.5 + hash(i + 4) * 0.4);
  }
}

/* ---------- what the lamps are ---------- */

const fixtures: Record<Look, (to: T.Group) => void> = {
  brick: (to) => hang(to, 0, 3.55, -STEP / 2, 4.5),
  rock(to) {
    prop(to, "rails/lantern", [1.25, 3.31, -STEP / 2], 0.4);
    rod(to, 0.008, 0.7, IRON, [1.25, 4.05, -STEP / 2], undefined, 4);
  },
  pipes: (to) => void prop(to, "rails/strip-lamp", [0, 3.95, -STEP / 2], Math.PI / 2, 0.75),
  cavern: (to) => onPost(to, -1),
  crystal: (to) => onPost(to, -1),
  lava: (to) => onPost(to, 1),
};
function onPost(to: T.Group, s: number) {
  box(to, [0.1, 2.5, 0.1], "wood #5b4636", [s * 3.62, 0.95, -STEP / 2]);
  box(to, [0.42, 0.06, 0.06], "wood #5b4636", [s * 3.46, 1.86, -STEP / 2]);
  prop(to, "rails/lantern", [s * 3.45, 1.27, -STEP / 2], 0.4);
  rod(to, 0.006, 0.25, IRON, [s * 3.45, 1.75, -STEP / 2], undefined, 4);
}

/** What stands between two looks and hides where one ends: an arch of stone, thicker than what is left and right of it. */
function portal(to: T.Group) {
  const outer = inside(WALLS, -1);
  const front = shapeOf(outer);
  front.holes.push(holeOf(inside(WALLS, 0.24)));
  add(to, new T.ExtrudeGeometry(front, { depth: 1.1, bevelEnabled: false, curveSegments: 1 }), "rubble #8f8372", [0, 0, -0.55]);
  const count = 21;
  for (let i = 0; i < count; i++) {
    const a = Math.PI * (1 - (i + 0.5) / count);
    for (const s of [-1, 1]) {
      const stone = box(to, [0.62, i === 10 ? 0.62 : 0.44, 0.14], `stone hsl(36, ${10 + (i % 3) * 3}%, ${46 + ((i * 7) % 5) * 3}%)`, [Math.cos(a) * 3.79, SPRING + Math.sin(a) * 2.53, s * 0.56], 0.02);
      stone.rotation.z = a - Math.PI / 2;
    }
  }
}

/* ---------- words ---------- */

const NARROW = 0.78; // how far letters may be squeezed
/** The largest letters that fit into a box, on one or two lines. */
function fitted(g: CanvasRenderingContext2D, text: string, font: string, [x, y, w, h]: [number, number, number, number]) {
  const words = text.split(" ");
  const ways = [[text], ...words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")])];
  let best = { size: 0, lines: ways[0] };
  g.font = `700 100px ${font}`;
  for (const lines of ways) {
    const wide = Math.max(...lines.map((line) => g.measureText(line).width)) / 100;
    const size = Math.min(w / wide / NARROW, h / (lines.length === 1 ? 0.8 : 1.78));
    if (size > best.size) best = { size, lines };
  }
  g.font = `700 ${best.size}px ${font}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.direction = isHebrew(text) ? "rtl" : "ltr";
  for (const [i, line] of best.lines.entries()) g.fillText(line, x + w / 2, y + h / 2 + (i - (best.lines.length - 1) / 2) * best.size * 0.95 + best.size * 0.04, w);
}

/** Enamel with a frame, chipped at its screws. */
function enamel(g: CanvasRenderingContext2D, [x, y, w, h]: [number, number, number, number], back: string, ink: string) {
  g.fillStyle = back;
  g.fillRect(x, y, w, h);
  g.strokeStyle = ink;
  g.lineWidth = h * 0.028;
  g.strokeRect(x + h * 0.05, y + h * 0.05, w - h * 0.1, h - h * 0.1);
  for (const u of [0.04, 0.96]) for (const v of [0.1, 0.9]) {
    g.fillStyle = "#5b3523";
    g.beginPath();
    g.ellipse(x + w * u, y + h * v, h * 0.035, h * 0.03, 1, 0, 7);
    g.fill();
    g.fillStyle = "#c8c4b8";
    g.beginPath();
    g.arc(x + w * u, y + h * v, h * 0.018, 0, 7);
    g.fill();
  }
}

/* ---------- stations ---------- */

type Parts = Record<"west" | "east" | "north" | "south" | "roof" | "floor", T.Group>;

/**
 * A station, 12 m long, round the middle of its platform: x 0 is the middle track, y 0 the top of the rails, the platform is on the left.
 * `open` leaves out the wall behind the platform, `stairs` lets the flight to the street through the wall at +z.
 */
function station(to: T.Object3D, o: { open?: boolean; stairs?: boolean } = {}): Parts {
  const parts = Object.fromEntries(["west", "east", "north", "south", "roof", "floor"].map((name) => [name, group(to, [0, 0, 0])])) as Parts;
  const { west, east, roof, floor } = parts;
  const [x0, x1, top] = [-5.5, 3.8, 5.2];
  const long: [number, number] = [HALL, -HALL];
  const random = seeded(31);

  // The platform: slabs with a worn edge of stone, a white line, and bricks below it
  along(floor, [[-3.1, FLOOR - 0.12], [-3.1, FLOOR - 0.015], [-3.115, FLOOR], [-3.5, FLOOR]], "stone #a49b89", long, 8);
  along(floor, [[-3.5, FLOOR], [-3.58, FLOOR]], "paint #ddd6c2", long, 8);
  along(floor, [[-3.58, FLOOR], [x0, FLOOR]], "paving #8c867a", long, 8);
  along(floor, [[-3.24, -0.3], [-3.24, FLOOR - 0.12], [-3.1, FLOOR - 0.12]], "brick #5d4439", long, 8);
  for (const k of [0, 1]) {
    const piece = group(floor, [0, 0, HALL - k * STEP]);
    tracks(piece, true, random);
    gravel(piece);
  }

  const tiled = (side: T.Object3D, x: number, foot: number) => {
    const wall = (from: number, till: number, paint: string, out = 0) => {
      const line: Line = [[x + out, from], [x + out, till]];
      along(side, x < 0 ? line : line.map(([a, y]): [number, number] => [x - out + a - x - out, y]).reverse(), paint, long, 8);
    };
    wall(foot, FLOOR + 0.9, GREEN, 0.012);
    wall(FLOOR + 0.9, FLOOR + 1, "ceramic #b9863c", 0.02);
    wall(FLOOR + 1, FLOOR + 2.75, TILE);
    wall(FLOOR + 2.75, FLOOR + 2.85, GREEN, 0.012);
    wall(FLOOR + 2.85, top, "brick #75574a");
  };
  if (!o.open) tiled(west, x0, FLOOR);
  else for (const z of [5.5, -5.5]) block(west, [0.2, top + 0.4, 1], "brick #75574a", [x0 - 0.1, top / 2 - 0.2, z]);
  if (o.open) block(west, [0.2, top - 3.6, HALL * 2 - 2], "brick #75574a", [x0 - 0.1, (top + 3.6) / 2, 0]);
  tiled(east, x1, -0.35);

  // Girders with vaults of brick between them
  for (let i = 0; i < 4; i++) {
    const z = HALL - 1.5 - i * 3;
    for (const [w, h, y] of [[0.34, 0.03, 4.5], [0.34, 0.03, 4.92], [0.03, 0.42, 4.71]]) block(roof, [x1 - x0, h, w], "chipped #44574e", [(x0 + x1) / 2, y, z]);
    for (let k = 0; k < 9; k++) for (const s of [-1, 1]) block(roof, [0.05, 0.4, 0.13], "chipped #44574e", [x0 + 0.5 + k * 1.05, 4.71, z + s * 0.08]);
  }
  for (let i = 0; i < 5; i++) {
    const [a, b] = [Math.min(HALL, HALL + 1.5 - i * 3), Math.max(-HALL, HALL - 1.5 - i * 3)];
    const curve = arc((a + b) / 2, 4.88, (a - b) / 2, 0.42, Math.PI, 0, 8);
    along(group(roof, [x0, 0, 0], -Math.PI / 2), curve.map(([z, y]): [number, number] => [z, y]), "brick #8a6654", [0, -(x1 - x0)], 6);
  }

  // The walls at both ends, with the tunnel in them
  for (const [side, s] of [[parts.north, -1], [parts.south, 1]] as const) {
    const g = group(side, [0, 0, s * HALL], s > 0 ? Math.PI : 0);
    const flip = s; // seen from the platform, what is left is right at the other end
    const outline: Line = [[-flip * x0, -0.4], [-flip * x0, top + 0.1], [flip * -x1, top + 0.1], [flip * -x1, -0.4]];
    const front = shapeOf(outline);
    const mouth = inside(WALLS, 0.18);
    front.holes.push(holeOf(mouth));
    if (o.stairs && s > 0) front.holes.push(holeOf([[3.85, FLOOR], [3.85, 5.1], [4.95, 5.1], [4.95, FLOOR]]));
    add(g, new T.ExtrudeGeometry(front, { depth: 0.5, bevelEnabled: false }), "brick #75574a", [0, 0, -0.5]);
    for (let i = 0; i < 23; i++) {
      const a = Math.PI * (1 - (i + 0.5) / 23);
      box(g, [0.56, 0.42, 0.1], `stone hsl(36, ${9 + (i % 3) * 3}%, ${48 + ((i * 7) % 5) * 3}%)`, [Math.cos(a) * 3.8, SPRING + Math.sin(a) * 2.55, 0.02], 0.02).rotation.z = a - Math.PI / 2;
    }
  }
  return parts;
}

/** What stands on a platform. `z` keeps the middle free. */
function furnish({ west, floor, roof }: Parts, solids?: (x0: number, x1: number, z0: number, z1: number) => void) {
  for (const z of [3, -3]) {
    prop(floor, "rails/column", [-3.75, FLOOR, z]);
    solids?.(-3.9, -3.6, z - 0.15, z + 0.15);
  }
  prop(west, "rails/bench", [-5.22, FLOOR, -0.4], Math.PI / 2);
  prop(west, "rails/bench", [-5.22, FLOOR, 1.1], Math.PI / 2);
  solids?.(-5.5, -4.95, -1, 1.7);
  prop(west, "rails/telephone", [-5.49, FLOOR + 1.45, -2.5], Math.PI / 2);
  prop(west, "school/clock", [-5.48, FLOOR + 2.15, 5.1], Math.PI / 2);
  prop(floor, "rails/crate", [-5.05, FLOOR, -4.6], 0.1);
  prop(floor, "rails/barrel", [-5.05, FLOOR, -3.6], 2, 0.9);
  solids?.(-5.5, -4.7, -5.3, -3.2);
  for (const z of [-4, 0, 4]) hang(roof, -4.3, 3.7, z, 4.5);
}

/** A lamp shade on a pipe from the ceiling, with the bulb at y. */
function hang(to: T.Object3D, x: number, y: number, z: number, from: number) {
  prop(to, "rails/shade", [x, y - 0.02, z]);
  rod(to, 0.014, from - y - 0.6, IRON, [x, (from + y + 0.6) / 2, z], undefined, 6);
}

/** What is printed, all on one picture: where it is there in pixels, and how wide it hangs, in metres. */
const PRINTS = {
  name: [0, 0, 1024, 192, 2.4],
  line: [0, 200, 330, 495, 0.66], cave: [341, 200, 330, 495, 0.66], hands: [682, 200, 330, 495, 0.66],
  volts: [0, 706, 330, 150, 0.6], head: [341, 706, 330, 150, 0.6], tracks: [682, 706, 330, 150, 0.6],
  gap: [0, 862, 820, 156, 2.62],
} as const;
type Hung = [print: keyof typeof PRINTS, at: Vec3, turn: number, scale?: number];

/** Name boards, posters and signs. `write` puts another name on the boards. */
function createPrints(font: string, name = "") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1024;
  const g = onPaper(canvas);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const say = (text: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign = "center", wide = 300) => {
    g.fillStyle = color;
    g.font = `700 ${size}px ${font}`;
    [g.textAlign, g.textBaseline] = [align, "middle"];
    g.fillText(text, x, y, wide);
  };
  const paper = (print: keyof typeof PRINTS, color: string) => {
    const [x, y, w, h] = PRINTS[print];
    g.setTransform(1, 0, 0, 1, x, y);
    g.fillStyle = "#e9dec2";
    g.fillRect(0, 0, w, h);
    g.fillStyle = color;
    g.fillRect(12, 12, w - 24, h - 24);
  };
  // The stops of the line
  paper("line", "#e9dec2");
  say(t("THE LINE"), 165, 48, 46, "#1f3f58");
  g.fillStyle = "#b5402c";
  g.fillRect(58, 96, 12, 350);
  for (const [i, stop] of [t("Basement"), t("Cellars"), t("Brick Vaults"), t("Old Mine"), t("Glow Cave"), t("Old Street")].entries()) {
    const end = i % 5 === 0;
    g.beginPath();
    g.arc(64, 96 + i * 70, end ? 19 : 13, 0, 7);
    g.fillStyle = "#1f3f58";
    g.fill();
    g.beginPath();
    g.arc(64, 96 + i * 70, end ? 10 : 6, 0, 7);
    g.fillStyle = "#e9dec2";
    g.fill();
    say(stop, 98, 98 + i * 70, end ? 34 : 28, end ? "#1f3f58" : "#4b4438", "left", 205);
  }
  // The cavern
  paper("cave", "#0c3540");
  const random = seeded(6);
  for (let i = 0; i < 9; i++) {
    g.fillStyle = "#07242d";
    g.beginPath();
    const [x, w, h] = [12 + i * 34, 22 + random() * 18, 40 + random() * 110];
    g.moveTo(x, 12);
    g.lineTo(Math.min(318, x + w), 12);
    g.lineTo(x + w / 2, 12 + h);
    g.fill();
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(150, 255, 240, ${0.35 + random() * 0.65})`;
    g.beginPath();
    g.arc(22 + random() * 286, 22 + random() ** 1.4 * 230, 0.8 + random() * 2.2, 0, 7);
    g.fill();
  }
  g.fillStyle = "#134f5a";
  g.fillRect(12, 340, 306, 143);
  g.strokeStyle = "#d9a35e";
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(12, 318);
  g.lineTo(318, 268);
  for (let i = 0; i < 6; i++) {
    g.moveTo(36 + i * 52, 314 - i * 8.6);
    g.lineTo(36 + i * 52, 392);
  }
  g.stroke();
  say(t("VISIT THE"), 165, 414, 30, "#e9dec2");
  say(t("GLOW CAVE"), 165, 452, 46, "#ffd27a");
  // Good advice
  paper("hands", "#b5402c");
  say(t("HANDS"), 165, 62, 62, "#e9dec2");
  say(t("INSIDE"), 165, 120, 62, "#e9dec2");
  say(t("THE CART"), 165, 450, 48, "#e9dec2");
  g.fillStyle = "#e9dec2";
  g.beginPath();
  g.arc(165, 214, 34, 0, 7);
  g.fill();
  g.fillRect(128, 252, 74, 60);
  g.fillStyle = "#2a1c18";
  g.beginPath();
  g.moveTo(60, 290);
  g.lineTo(270, 290);
  g.lineTo(240, 372);
  g.lineTo(90, 372);
  g.fill();
  for (const x of [118, 212]) {
    g.beginPath();
    g.arc(x, 384, 22, 0, 7);
    g.fill();
  }
  // Painted by hand on the boards over the tracks
  g.setTransform(1, 0, 0, 1, 0, 862);
  g.fillStyle = "#6f5638";
  g.fillRect(0, 0, 820, 156);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(${random() < 0.5 ? "30, 20, 12" : "160, 130, 90"}, ${random() * 0.16})`;
    g.fillRect(0, random() * 156, 820, 1 + random() * 3);
  }
  g.fillStyle = "#e9dec2";
  fitted(g, t("BRIDGE OUT"), font, [120, 18, 580, 120]);
  g.fillStyle = "#c23a26";
  for (const x of [56, 764]) {
    g.beginPath();
    g.moveTo(x, 24);
    g.lineTo(x + 44, 124);
    g.lineTo(x - 44, 124);
    g.fill();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const [print, text, back, ink] of [["volts", t("Danger 600 Volts"), "#e3b53c", "#1d1a17"], ["head", t("Mind your head"), "#efe6cf", "#8c2a1e"], ["tracks", t("Do not walk on the tracks"), "#8c2a1e", "#efe6cf"]] as const) {
    const [x, y, w, h] = PRINTS[print];
    enamel(g, [x, y, w, h], back, ink);
    g.fillStyle = ink;
    fitted(g, text, font, [x + 24, y + 20, w - 48, h - 40]);
  }
  const write = (next: string) => {
    enamel(g, [0, 0, 1024, 192], "#1f3f58", "#efe6cf");
    g.fillStyle = "#f4ecd6";
    fitted(g, next, font, [60, 24, 904, 144]);
    map.needsUpdate = true;
  };
  write(name);
  return { material: new T.MeshStandardMaterial({ map, roughness: 0.4 }), write };
}

/** Prints on their walls, as one shape. */
const hung = (list: Hung[]) =>
  mergeGeometries(
    list.map(([print, at, turn, scale = 1]) => {
      const [x, y, w, h, wide] = PRINTS[print];
      const shape = new T.PlaneGeometry(wide * scale, (wide * scale * h) / w).rotateY(turn).translate(...at);
      const { uv } = shape.attributes;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * w) / 1024, 1 - (y + (1 - uv.getY(i)) * h) / 1024);
      return shape;
    }),
  );
const EAST: Hung[] = [["name", [3.77, FLOOR + 1.9, 0], -Math.PI / 2], ["cave", [3.78, FLOOR + 1.88, 3.6], -Math.PI / 2, 1.55], ["line", [3.78, FLOOR + 1.88, -3.6], -Math.PI / 2, 1.55]];
const WEST: Hung[] = [
  ["name", [-5.46, FLOOR + 2.1, -2.6], Math.PI / 2], ["name", [-5.46, FLOOR + 2.1, 3.1], Math.PI / 2],
  ["hands", [-5.47, FLOOR + 1.72, -0.5], Math.PI / 2], ["line", [-5.47, FLOOR + 1.72, 0.35], Math.PI / 2], ["cave", [-5.47, FLOOR + 1.72, 1.2], Math.PI / 2],
];

/* ---------- the cart ---------- */

const AXLES = [-0.46, 0.46];
const WHEEL = 0.2;
const SEAT = { y: 0.47, z: 0.22 };

const WORN = new T.Color("#a8402e"); // the panels of the cart, as they are in rails.py

/** What is lit or printed on the carts: the glass of the lamp, and plates with their numbers. */
function numberPlates(font: string) {
  const [w, h] = [128, 96];
  const map = drawn(w * 4, h * 2, (g) => {
    for (let i = 0; i < 4; i++) {
      enamel(g, [i * w, h, w, h], "#efe6cf", "#1f3f58");
      g.fillStyle = "#1f3f58";
      g.font = `700 72px ${font}`;
      [g.textAlign, g.textBaseline] = ["center", "middle"];
      g.fillText("7362"[i], (i + 0.5) * w, h * 1.54);
    }
    const glass = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, h / 2);
    for (const [at, color] of [[0, "#ffffff"], [0.35, "#ffeec4"], [1, "#e8a24c"]] as const) glass.addColorStop(at, color);
    g.fillStyle = glass;
    g.fillRect(0, 0, w, h);
  });
  const glow = drawn(w * 4, h * 2, (g) => {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, w * 4, h * 2);
    g.fillStyle = "#ffe3a8";
    g.fillRect(0, 0, w, h);
  });
  return new T.MeshStandardMaterial({ map, emissiveMap: glow, emissive: "#ffffff", emissiveIntensity: 1.6, roughness: 0.45, fog: false });
}

/** `like` is a cart whose shapes it can use. */
function buildCart(paint: T.Material, plates: T.Material, number: number, way: Way, like?: { body: T.Mesh; wheel: T.BufferGeometry }) {
  const cart = new T.Group();
  const [first] = like ? [like.body] : cooked(paint, (to) => prop(to, "rails/cart", [0, 0, 0]));
  const shape = new T.BufferGeometry().copy(first.geometry);
  const body = new T.Mesh(shape, paint);
  const wheel = like?.wheel ?? cooked(paint, (to) => prop(to, "rails/wheels", [0, -0.235, 0]))[0].geometry;
  const wheels = new T.InstancedMesh(wheel, paint, 2);
  const cell = (flat: T.BufferGeometry, u: number, v: number) => {
    const { uv } = flat.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i)) / 4, (v + uv.getY(i)) / 2);
    return flat;
  };
  const plate = () => cell(new T.PlaneGeometry(0.32, 0.23), number, 0).rotateX(0.22);
  const signs = new T.Mesh(mergeGeometries([
    cell(new T.CircleGeometry(0.122, 20), 0, 1).rotateY(Math.PI).translate(0, 1.19, -1.045),
    plate().translate(0, 0.8, 0.85), plate().rotateY(Math.PI).translate(0, 0.8, -0.85),
  ]), plates);
  const shadow = new T.Mesh(new T.PlaneGeometry(1.9, 2.6, 1, 2).rotateX(-Math.PI / 2), way.bent(new T.MeshBasicMaterial({ map: blob(), color: "#000000", transparent: true, depthWrite: false, opacity: 0.75, fog: false, polygonOffset: true, polygonOffsetFactor: -2 }), undefined, 1));
  cart.add(body, wheels, signs, shadow);
  for (const child of cart.children) child.frustumCulled = false;
  const place = new T.Matrix4();
  const turn = (turned: number) => {
    for (const [i, z] of AXLES.entries()) wheels.setMatrixAt(i, place.makeRotationX(-turned).setPosition(0, WHEEL, z));
    wheels.instanceMatrix.needsUpdate = true;
  };
  turn(0);
  // Only the panels take the colour. They are the only thing on it with chipped paint
  const { surface, color } = shape.attributes;
  const plain = Float32Array.from((like?.body.geometry.userData.plain as Float32Array | undefined) ?? color.array);
  shape.userData.plain = plain;
  const chipped = finishOf("chipped").layer;
  const tint = new T.Color();
  return {
    cart,
    body,
    wheel,
    shadow,
    wheels: turn,
    paint(next: string) {
      tint.set(next);
      for (let i = 0; i < color.count; i++)
        if (surface.getZ(i) === chipped) color.setXYZ(i, (plain[i * 3] / WORN.r) * tint.r, (plain[i * 3 + 1] / WORN.g) * tint.g, (plain[i * 3 + 2] / WORN.b) * tint.b);
      color.needsUpdate = true;
    },
  };
}

/** A soft round spot, white on nothing. */
export const blob = () =>
  drawn(64, 64, (g) => {
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    fade.addColorStop(0, "rgba(255,255,255,1)");
    fade.addColorStop(0.5, "rgba(255,255,255,0.55)");
    fade.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
  });

/* ---------- the gate ---------- */

function gateWall(to: T.Group) {
  const wall = shapeOf(inside(WALLS, -0.3));
  for (const lane of LANES) wall.holes.push(holeOf(ARCH, lane));
  add(to, new T.ExtrudeGeometry(wall, { depth: 0.5, bevelEnabled: false }), "brick #8a5f4c", [0, 0, -0.5]);
  for (const lane of LANES) {
    const count = 15;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * (i + 0.5)) / count;
      const key = i === 7;
      box(to, [key ? 0.2 : 0.185, key ? 0.34 : 0.26, key ? 0.16 : 0.1], `stone hsl(35, ${12 + (i % 3) * 4}%, ${52 + ((i * 7) % 5) * 3}%)`, [lane + Math.cos(a) * 0.98, DOOR.spring + Math.sin(a) * 0.98, 0.02], 0.014).rotation.z = a - Math.PI / 2;
    }
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) box(to, [i % 2 ? 0.2 : 0.27, 0.3, 0.1], `stone hsl(35, ${12 + (i % 3) * 4}%, ${50 + ((i * 5) % 4) * 4}%)`, [lane + s * (DOOR.half + (i % 2 ? 0.1 : 0.125)), -0.1 + i * 0.31, 0.02], 0.014);
    // The board for the answer, on two irons, with a lamp over it
    const x = lane * SIGN.apart;
    box(to, [SIGN.wide + 0.09, SIGN.high + 0.09, 0.06], IRON, [x, SIGN.y, SIGN.z - 0.035], 0.012);
    for (const s of [-0.7, 0.7]) block(to, [0.04, 0.04, SIGN.z - 0.05], IRON, [x + s, SIGN.y + 0.2, SIGN.z / 2 - 0.025]);
    rod(to, 0.013, 0.42, IRON, [x, SIGN.y + SIGN.high / 2 + 0.14, SIGN.z + 0.14]).rotation.x = Math.PI / 2 - 0.35;
    const shade = add(to, new T.ConeGeometry(0.13, 0.11, 14, 1, true), "gloss #2f5a4b", [x, SIGN.y + SIGN.high / 2 + 0.16, SIGN.z + 0.35]);
    shade.rotation.x = 0.5;
  }
}
const SIGN = { wide: 1.96, high: 0.98, y: 2.81, z: 0.72, apart: 0.925 };
const CELL = [512, 256];

/* ---------- the ride ---------- */

const BITS = 90; // splinters, scraps and drops in the air
const GLOWS = 300;
const LIGHTS = 40; // paper lanterns that you can see
const BLOCKS = 10; // of each sort

export function createTunnel(stage: Stage, font: string) {
  const { calm } = stage;
  const all = new T.Group();
  const course = createCourse(calm);
  const way = createWay(stage.light, course);
  const [dusk, sight] = way.fade.value;
  const ahead = Math.ceil(sight / STEP); // pieces
  const place = new T.Object3D();
  const v = new T.Vector3();
  const tint = new T.Color();

  /* ---------- light from all round, only for what shines ---------- */
  const box360 = new T.Scene();
  const panel = (w: number, h: number, at: Vec3, color: string, k: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(k), side: T.DoubleSide, toneMapped: false }));
    mesh.position.set(...at);
    mesh.lookAt(0, 0, 0);
    box360.add(mesh);
  };
  panel(8, 8, [0, 4, 0], "#4a3a2c", 0.5);
  panel(8, 8, [0, -3, 0], "#2a2520", 0.4);
  for (const s of [-1, 1]) {
    panel(14, 6, [s * 4, 0, 0], "#4a382a", 0.5);
    panel(0.9, 0.9, [0, 2.6, s * 4], "#ffcf90", 26);
    panel(0.5, 0.5, [0, 1.4, s * 9], "#ffcf90", 20);
  }
  const around = stage.bake(box360);

  /* ---------- the materials: a pair for each look, since each has its own lamps ---------- */
  const rowOf = ({ lamp, color, strength, haze, round, from = 0 }: Partial<Style> & Omit<Style, "bulb" | "from">): Row => ({
    lamps: new T.Vector4(...lamp, -HALL - STEP / 2, STEP * 2),
    color: new T.Color(color).multiplyScalar(strength),
    haze: new T.Color(haze),
    round: new T.Vector4(...new T.Color(round).toArray(), from),
  });
  const paints: T.Material[] = [];
  const dressed = new Set<T.Material>();
  const paintFor = (row: Row, stuck = 0, hangs = false) => {
    const paint = way.bent(surfaced(), row, stuck, hangs);
    Object.assign(paint.userData, { stuck, hangs });
    Object.assign(paint, { envMap: around.texture, envMapIntensity: 0.32, fog: false });
    paints.push(paint);
    return paint;
  };
  /** The props of a set bring a material that follows `paint`; that has to bend too. */
  const shapes = (paint: T.MeshStandardMaterial, row: Row, build: (to: T.Group) => void, shade?: Shade) => {
    const meshes = cooked(paint, build, shade);
    for (const { material } of meshes)
      if (material !== paint && !dressed.has(material)) {
        dressed.add(way.bent(material, row, paint.userData.stuck, paint.userData.hangs));
        paints.push(Object.assign(material, { fog: false }));
      }
    return meshes;
  };
  const many = (meshes: T.Mesh<T.BufferGeometry, T.Material>[], count = ahead + BEHIND + 2): Many[] =>
    meshes.map(({ geometry, material }) => {
      const [mesh, back] = [count, Math.min(count, BEHIND + 4)].map((count) => {
        const mesh = new T.InstancedMesh(geometry, material, count);
        mesh.frustumCulled = false; // it bends, and there is always some of it in view
        mesh.count = 0;
        mesh.visible = false;
        all.add(mesh);
        return mesh;
      });
      return { mesh, back };
    });

  const rows = Object.fromEntries(LOOKS.map((look) => [look, rowOf(STYLES[look])])) as Record<Look, Row>;
  const looks = Object.fromEntries(LOOKS.map((look) => [look, paintFor(rows[look], CAVES[look] ? 0.5 : 0)])) as Record<Look, T.MeshStandardMaterial>;
  const crystal = crystalPaint(way, rows.crystal);
  const names = createPrints(font);
  Object.assign(way.bent(names.material, undefined, 0, true), { fog: false, envMap: around.texture, envMapIntensity: 0.3, emissive: new T.Color("#ffffff"), emissiveMap: names.material.map, emissiveIntensity: 0.16 });
  const crystals = [0, 1, 2].map((kind) => new T.Mesh(geode(kind), crystal));
  const kits = Object.fromEntries(
    LOOKS.map((look): [Look, Kit] => {
      const random = seeded(77);
      const make = (build?: (to: T.Group) => void, shade: Shade = sooty) => (build ? many(shapes(looks[look], rows[look], build, shade)) : []);
      const cave = CAVES[look];
      const plain: Shade = () => 1;
      const things = { brick: brickWalls, rock: rockThings, pipes: pipesThings, cavern: cavernThings, crystal: geodeShell, lava: basalt }[look] as (to: T.Group, kind: number, random: () => number) => unknown;
      const own = (kind: number) => [...(SIGNS[look]?.[kind].length ? [new T.Mesh(hung(SIGNS[look][kind]), names.material)] : []), ...(look === "crystal" ? [crystals[kind]] : [])];
      return [look, {
        shell: make({ brick: brickShell, rock: rockBack, pipes: pipesShell, cavern: undefined, crystal: undefined, lava: undefined }[look], look === "rock" ? () => 0.45 : sooty),
        near: look === "rock" ? make(rockShell, (x, y) => 1 - 0.5 * smoothstep(y, 2.6, 4.5)) : [],
        far: look === "rock" ? make(rockFar) : [],
        dress: [0, 1, 2].map((kind) => [...make((to) => things(to, kind, random), cave ? plain : sooty), ...many(own(kind))]),
        lamp: make(fixtures[look], plain),
        tracks: make((to) => {
          tracks(to, false, random, cave ? 0 : 10);
          if (cave) return trestle(to, look === "lava");
          gravel(to);
          if (look === "rock") block(to, [9.8, 0.04, STEP], "soil #6b5f52", [0, -0.4, -STEP / 2]);
        }, plain),
        stones: cave || stage.light ? [] : make((to) => stones(to, random), plain),
        cliffs: cave ? many(shapes(looks[look], rows[look], (to) => cliffs(to, { cavern: "soil #6d7a7c", crystal: "soil #5a5566" }[look as string] ?? "soil #3b3634"), plain), 4) : [],
      }];
    }),
  ) as Record<Look, Kit>;
  /** What stands on the line, in the light of the look where you are. */
  const common = rowOf(STYLES.brick);
  const shared = paintFor(common, 0, true);
  const loose = paintFor(common, 1); // what is on the tracks, and leans with them
  const doorways = many(shapes(shared, common, portal, sooty));
  /** Where the tracks are missing: their ends, what there is below, and what warns you. */
  const torn = many(shapes(shared, common, (to) => prop(to, "rails/torn", [0, -3, 0])), 6);
  const pits = many(shapes(shared, common, pit, (_, y) => 0.9 * smoothstep(y, -11, 0.5) ** 1.5), 3);
  const warnings = many(shapes(shared, common, (to) => {
    prop(to, "rails/warning", [0, -0.15, 0]);
    prop(to, "rails/lamp-red", [0, 1.7, -0.06]);
  }), 18);
  const gantries = many([...shapes(shared, common, (to) => {
    prop(to, "rails/gantry", [0, -0.4, 0]);
    for (const x of [-1.6, 1.6]) prop(to, "rails/lamp-red", [x, 3.3, 0]);
  }), new T.Mesh(hung([["gap", [0, 3.6, 0.05], 0]]), names.material)], 3);
  const everything = [...LOOKS.flatMap((look) => Object.values(kits[look]).flat(2)), ...doorways, ...torn, ...pits, ...warnings, ...gantries];

  /* ---------- lamps ---------- */
  const bright = way.bent(new T.MeshBasicMaterial({ toneMapped: false, fog: false }));
  const bulbs = many([new T.Mesh(new T.IcosahedronGeometry(1, 2), bright)], 64)[0].mesh;
  type Spot = { z: number; x: number; y: number; style: Style };
  let spots: Spot[] = []; // from the first to the last
  const glows = createGlows(way);
  all.add(glows.mesh);

  /* ---------- the station ---------- */
  const hallRow = rowOf({ ...STYLES.brick, lamp: [-4.3, 3.7], strength: 26, haze: "#1c140c", round: "#8a6a48" });
  hallRow.lamps.w = 4;
  const hallPaint = paintFor(hallRow);
  const hall = new T.Group();
  hall.add(...shapes(hallPaint, hallRow, (to) => furnish(station(to)), (x, y) => 1 - 0.4 * smoothstep(y, 3.4, 5)), new T.Mesh(hung([...WEST, ...EAST]), names.material));
  for (const child of hall.children) child.frustumCulled = false; // it is not where it was built
  all.add(hall);

  /* ---------- the cart ---------- */
  const cartRow = rowOf({ ...STYLES.brick, strength: 0, round: "#1c1510" });
  const plates = numberPlates(font);
  way.bent(plates, undefined, 1);
  const own = buildCart(paintFor(cartRow, 1), plates, 0, way);
  const { cart } = own;
  all.add(cart);
  own.paint("#a8402e");
  const rivals = ["#2f6f8f", "#c08a2a", "#4d7a4a"].map((color, i) => {
    const rival = buildCart(loose, plates, i + 1, way, own);
    rival.cart.visible = false;
    all.add(rival.cart);
    rival.paint(color);
    return rival;
  });

  /* ---------- the gates: the one ahead, and the one behind you ---------- */
  const leafs = many(shapes(shared, common, (to) => prop(to, "rails/leaf", [0, 0, 0])), 12);
  const gates = [0, 1].map(() => {
    const row = rowOf(STYLES.brick);
    const g = new T.Group();
    g.add(...shapes(paintFor(row, 0, true), row, gateWall, (x, y) => 1 - 0.4 * smoothstep(y, 3.3, 4.6)));
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [CELL[0], CELL[1] * 3];
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    // Drawn last and lit by nothing, so that no lamp ever burns out an answer
    const board = way.bent(new T.MeshBasicMaterial({ map, color: "#dcd2c0", toneMapped: false, fog: false, transparent: true }));
    const signs = new T.InstancedMesh(new T.PlaneGeometry(SIGN.wide, SIGN.high), board, 3);
    const cell = new T.InstancedBufferAttribute(new Float32Array([0, 1, 2]), 1);
    signs.geometry.setAttribute("cell", cell);
    const { onBeforeCompile } = board;
    board.onBeforeCompile = (shader, renderer) => {
      onBeforeCompile.call(board, shader, renderer);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute float cell;")
        .replace("#include <uv_vertex>", "#include <uv_vertex>\nvMapUv.y = (vMapUv.y + 2.0 - cell) / 3.0;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `#include <map_fragment>\ndiffuseColor.a *= ${CLEAR};`);
    };
    board.customProgramCacheKey = () => "answers";
    signs.renderOrder = 5;
    for (const [i, lane] of LANES.entries()) signs.setMatrixAt(i, new T.Matrix4().setPosition(lane * SIGN.apart, SIGN.y, SIGN.z));
    const light = new T.Mesh(new T.ShapeGeometry(shapeOf(ARCH), 1), way.bent(new T.MeshBasicMaterial({ color: "#e8a04c", toneMapped: false, transparent: true, depthWrite: false, side: T.DoubleSide, fog: false })));
    light.visible = false;
    light.position.z = -0.6;
    g.add(signs, light);
    for (const child of g.children) child.frustumCulled = false;
    g.visible = false;
    all.add(g);
    return { g, canvas, map, light, row, at: -1e9, since: -1, lane: 1, right: true };
  });
  let front = 0; // which of the two is ahead

  /* ---------- on the tracks ---------- */
  const wood = "wood #8a6a48";
  const blocks = [
    (to: T.Group) => {
      prop(to, "rails/crate", [-0.3, -0.06, 0.05], 0.12, 1.12);
      prop(to, "rails/crate", [0.36, -0.06, -0.05], -0.1, 1.12);
      prop(to, "rails/crate-low", [0.02, 0.45, 0.25], 0.15, 1.1);
      prop(to, "rails/barrel", [0.05, 0.45, -0.35], 0.4, 0.75);
      block(to, [1.7, 0.05, 0.16], wood, [0, 0.02, 0.62]);
    },
    (to: T.Group) => void prop(to, "rails/barrier", [0, 0, 0], 0, 1.05),
    (to: T.Group) => {
      const wreck = prop(to, "rails/cart-wreck", [0.05, -0.2, 0], 0.35);
      wreck.rotation.set(0.1, 0.4, 0.3, "YXZ");
      prop(to, "rails/rocks", [-0.35, -0.15, 0.9], 1, 0.42);
      prop(to, "rails/barrel", [0.75, 0.25, 0.6], 0.3, 0.7).rotation.x = Math.PI / 2;
    },
  ].map((build) => many(shapes(loose, common, (to) => { build(to); prop(to, "rails/lamp-red", LAMP_RED); }), BLOCKS));
  const lights = many([new T.Mesh(paperLantern(), way.bent(new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false }), undefined, 1))], LIGHTS)[0].mesh;

  /** A train of ore, its front at 0, that comes along +z. */
  const train = shapes(loose, common, (to) => {
    prop(to, "rails/loco", [0, 0, 0]);
    for (let i = 0; i < 3; i++) prop(to, "rails/wagon", [0, 0, -4.75 - i * 2.75]);
  });
  for (const part of train) {
    part.frustumCulled = part.visible = false;
    all.add(part);
  }

  /* ---------- what flies about ---------- */
  const [chip] = shapes(shared, common, (to) => box(to, [1, 0.16, 0.035], "boards #a07a55", [0, 0, 0], 0.01));
  const [drop] = shapes(shared, common, (to) => ball(to, 0.5, "glass #0a0910", [0, 0, 0], [1, 1, 1], 1));
  const flying = [chip, drop].map((mesh) => {
    const mesh2 = many([mesh], BITS)[0].mesh;
    mesh2.count = BITS;
    const bits = Array.from({ length: BITS }, () => ({ at: new T.Vector3(), way: new T.Vector3(), spin: new T.Vector3(), size: new T.Vector3(1, 1, 1), left: 0 }));
    for (let i = 0; i < BITS; i++) mesh2.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0));
    return { mesh: mesh2, bits, next: 0 };
  });
  const [chips, drops] = flying;
  const throwOut = ({ bits, mesh }: (typeof flying)[number], fly: { next: number }, at: Vec3, spread: Vec3, to: Vec3, wild: number, size: () => Vec3, life: number) => {
    const bit = bits[fly.next];
    fly.next = (fly.next + 1) % BITS;
    bit.at.set(at[0] + (Math.random() - 0.5) * spread[0], at[1] + (Math.random() - 0.5) * spread[1], at[2] + (Math.random() - 0.5) * spread[2]);
    bit.way.randomDirection().multiplyScalar(wild).add(v.set(...to));
    bit.spin.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7);
    bit.size.set(...size());
    bit.left = life * (0.7 + Math.random() * 0.6);
    mesh.visible = true;
  };

  /* ---------- glow-worms ---------- */
  const worms = glowWorms(way, stage.light ? 2200 : 3600);
  const { river, time: flow, taken: flows } = lavaRiver(way);
  all.add(worms.water, worms.points, river);

  /* ---------- daylight, where the roof of the cavern has a hole ---------- */
  const shafts = new T.InstancedMesh(
    new T.PlaneGeometry(1, 1, 1, 8).translate(0, -0.5, 0),
    new T.ShaderMaterial({
      uniforms: { course: way.course, stand: way.stand, fade: way.fade },
      vertexShader: `
        ${FOLLOW}
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 world = (modelMatrix * instanceMatrix * vec4(position.x * mix(1.0, 0.42, uv.y) + (1.0 - uv.y) * 0.3, position.yz, 1.0)).xyz;
          ${PLACE("world")}
        }`,
      fragmentShader: `
        uniform vec2 fade; varying float vFar; varying vec2 vUv;
        void main() {
          float x = vUv.x * 2.0 - 1.0;
          float rays = 0.8 + 0.2 * sin(vUv.x * 23.0) * sin(vUv.x * 9.0 + 1.0);
          float k = pow(1.0 - x * x, 2.0) * rays * (0.35 + 0.65 * vUv.y) * smoothstep(0.0, 0.12, vUv.y);
          gl_FragColor = vec4(vec3(0.2, 0.42, 0.5) * k * 0.62 * smoothstep(3.0, 16.0, vFar) * ${FADE}, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide,
    }),
    12,
  );
  shafts.frustumCulled = false;
  shafts.renderOrder = 1;
  all.add(shafts);

  /* ---------- the line ---------- */
  type Piece = { z: number; long: number; look: Look; /** Where the first lamp of its row is, and whether it has one itself. */ lamp: number; lit: boolean };
  let pieces: Piece[] = []; // from behind the first station to beyond the last
  let beds: { z: number; long: number; look: Look }[] = []; // the tracks, which are not there where you jump
  let gaps: Jump[] = [];
  let walls: number[] = []; // where one look ends and the next begins
  let length = 400;
  let ends: [string, string] = ["", ""];
  let where = -1; // the piece you were in
  let end = -1; // which station stands
  let list: Item[] = [];
  let gone = new Uint8Array(0);
  let ran = false; // since the line was laid

  /** Whole pieces of about 6 m from z to z. */
  function* parts(from: number, till: number) {
    const count = Math.max(1, Math.round((from - till) / STEP));
    const long = (from - till) / count;
    for (let i = 0; i < count; i++) yield { z: from - i * long, long, i, count };
  }
  /** One look from z to z, with a lamp in every other piece. */
  function pipe(look: Look, from: number, till: number) {
    for (const { z, long, i, count } of parts(from, till)) {
      const at = z - long / 2;
      const lit = i % 2 === 0 && (count - i > 2 || count < 12) // none hangs in front of the answers
        && !(CAVES[look] && gaps.some((gap) => at < 1 - gap.at && at > -1 - gap.at - gap.long)); // or on a post without a bridge
      pieces.push({ z, long, look, lamp: from - long / 2, lit });
      if (lit) spots.push({ x: STYLES[look].lamp[0], y: STYLES[look].lamp[1], z: at, style: STYLES[look] });
    }
    let start = from;
    for (const { at, long } of gaps) if (-at < from && -at > till) {
      for (const { z, long: one } of parts(start, -at)) beds.push({ z, long: one, look });
      start = -at - long;
    }
    for (const { z, long } of parts(start, till)) beds.push({ z, long, look });
  }

  /** Works out where the line goes, once it is known what is on it. */
  function plan() {
    const still: [number, number][] = [[-BEFORE, 16], [length - 78, length + 170], ...walls.map((at): [number, number] => [at - 66, at + 6]), ...gaps.map(({ at, long }): [number, number] => [at - 52, at + long + 12])];
    course.plan(length, still, gaps, list.filter(({ kind }) => kind === "block").map(({ at }) => at));
  }

  /** Puts every piece that you may see in its place. */
  function pave(here: number) {
    for (const { mesh, back } of everything) mesh.count = back.count = 0;
    const add = ({ mesh, back }: Many, ahead: boolean, behind: boolean) => {
      if (ahead) mesh.setMatrixAt(mesh.count++, place.matrix);
      if (behind) back.setMatrixAt(back.count++, place.matrix);
    };
    const [from, till] = [Math.max(0, here - BEHIND), Math.min(pieces.length - 1, here + ahead)];
    const near = pieces[Math.min(pieces.length - 1, here + 1)];
    const put = (m: Many, x: number, z: number, turn: number, long = 1) => {
      place.position.set(x, 0, z);
      place.rotation.set(0, turn, 0);
      place.scale.set(1, 1, long);
      place.updateMatrix();
      add(m, z < pieces[here].z + 14, z > near.z - near.long + 0.1);
    };
    for (let i = from; i <= till; i++) {
      const { z, long, look, lamp, lit } = pieces[i];
      const kit = kits[look];
      const turned = look !== "pipes" && hash(i * 3 + 1) > 0.5; // there the right wall is full of pipes
      const lay = (m: Many, turn: boolean, size = 1, middle = 0.5) => {
        place.position.set(0, 0, z - long * (middle + (turn ? size : -size) / 2));
        place.rotation.set(0, turn ? Math.PI : 0, 0);
        place.scale.set(1, 1, (long * size) / STEP);
        place.updateMatrix();
        add(m, i >= here - 1, i <= here + 1);
      };
      const close = i > here - 4 && i < here + (stage.light ? 6 : 8);
      for (const m of kit.shell) lay(m, false);
      // The scans of rock overlap, but must not come through the wall at either end
      const [first, last] = [look !== pieces[i - 1]?.look, look !== pieces[i + 1]?.look];
      if (close) for (const m of kit.near) lay(m, turned, first || last ? 0.95 : 1.14, first ? 0.6 : last ? 0.4 : 0.5);
      else for (const m of kit.far) lay(m, false);
      const kind = Math.floor(hash(i) * 3);
      for (const m of kit.dress[kind]) lay(m, turned);
      if (lit) for (const m of kit.lamp) lay(m, false);
      const before = i ? pieces[i - 1].look : look;
      if (look !== before && Math.abs(pieces[i - 1].z - pieces[i - 1].long - z) < 0.1) {
        for (const m of doorways) lay(m, false);
        for (const m of kits[before].cliffs) lay(m, false);
        for (const m of kit.cliffs) put(m, 0, z, Math.PI);
      }
      if (i === from || look !== pieces[i - 1].look) rows[look].lamps.setZ(lamp).setW(long * 2);
      if (i === Math.max(from, here)) {
        const { lamps, color, haze, round } = rows[look];
        common.lamps.copy(lamps);
        common.color.copy(color);
        common.haze.copy(haze);
        common.round.copy(round);
      }
    }
    for (const { z, long, look } of beds) {
      if (z > pieces[from].z + 0.1 || z < pieces[till].z - 0.1) continue;
      for (const m of kits[look].tracks) put(m, 0, z, 0, long / STEP);
      if (z < pieces[here].z + 7 && z > pieces[here].z - 20) for (const m of kits[look].stones) put(m, 0, z, 0, long / STEP);
    }
    for (const { at, long } of gaps) {
      if (-at > pieces[from].z || -at < pieces[till].z) continue;
      for (const m of torn) {
        put(m, 0, -at, 0);
        put(m, 0, -at - long, Math.PI);
      }
      if (!CAVES[pieces.find(({ z, long: one }) => -at <= z && -at > z - one)!.look]) for (const m of pits) put(m, 0, -at, 0, long / 10);
      for (const m of gantries) put(m, 0, GANTRY - at, 0);
      for (const [far, x] of WARNED) if (warns({ at, long }, far)) for (const m of warnings) put(m, x, far - at, 0);
    }
    for (const { mesh, back } of everything) {
      mesh.instanceMatrix.needsUpdate = back.instanceMatrix.needsUpdate = true;
      mesh.visible = mesh.count > 0;
    }
    // Bulbs, as far as you see
    let n = 0;
    for (const { x, y, z, style } of spots) {
      if (z > pieces[from].z || z < pieces[till].z - STEP || n >= 60) continue;
      place.position.set(x, y, z);
      place.rotation.set(0, 0, 0);
      place.scale.set(...style.bulb);
      place.updateMatrix();
      bulbs.setMatrixAt(n, place.matrix);
      bulbs.setColorAt(n++, tint.set(style.color).lerp(WHITE, 0.45));
    }
    bulbs.count = n;
    bulbs.instanceMatrix.needsUpdate = true;
    if (bulbs.instanceColor) bulbs.instanceColor.needsUpdate = true;
  }

  /** Shows the wall of a gate and its doors. */
  function hangDoors() {
    let n = 0;
    for (const { g, at, since, lane, right } of gates) {
      if (!g.visible) continue;
      for (const [i, x] of LANES.entries())
        for (const s of [-1, 1]) {
          const open = since >= 0 && i === lane;
          if (open && !right && since > 0.02) continue; // that one is in pieces
          const k = open ? Math.min(1, since / 0.22) : 0;
          const swing = k * (2 - k) * 1.95 + (open ? Math.sin(since * 9) * Math.exp(-since * 4) * 0.12 : 0);
          place.position.set(x + s * (DOOR.half + 0.04), 0, -at - 0.25);
          place.rotation.set(0, s < 0 ? swing : Math.PI - swing, 0);
          place.scale.set(1.045, 1.02, 1);
          place.updateMatrix();
          for (const { mesh } of leafs) mesh.setMatrixAt(n, place.matrix);
          n++;
        }
    }
    for (const { mesh } of leafs) {
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** A ball of sparks, at a point of the line. */
  function sparks(x: number, y: number, z: number, amount: number, color: string, wild: number, along = 0) {
    for (let i = 0; i < amount; i++) glows.spark(x, y, z, color, wild, along);
  }

  /** Dust in the light of the lamps, that hangs in the air for a while. */
  const puffs = Array.from({ length: 26 }, () => ({ at: new T.Vector3(), way: new T.Vector3(), size: 1, left: 0, long: 1, k: 0.1, color: DUST }));
  let puff = 0;
  function dust(x: number, y: number, z: number, wild: number, size: number, k: number, long: number, color = DUST) {
    const p = puffs[(puff = (puff + 1) % puffs.length)];
    p.at.set(x, y, z);
    p.way.set((Math.random() - 0.5) * wild, Math.random() * wild * 0.4, (Math.random() - 0.5) * wild);
    Object.assign(p, { size, k, left: long, long, color });
  }

  // Whoever is put on the tracks by others, or into a cart, goes where the line goes. They are stiff, and have materials of their own
  const mine = new Set<T.Object3D>([...all.children, ...[own, ...rivals].flatMap(({ cart: { children } }) => children)]);
  const homes = [all, cart, ...rivals.map((rival) => rival.cart)];
  const [bring, under, over] = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4()];
  function carry(guest: T.Object3D) {
    mine.add(guest);
    const { updateMatrix } = guest;
    guest.updateMatrix = () => {
      updateMatrix.call(guest);
      const home = guest.parent as T.Group | null;
      if (!home || !homes.includes(home)) return;
      const at = -(home === all ? guest : home).position.z;
      course.carry(at, bring);
      if (home === all) guest.matrix.premultiply(bring);
      else {
        home.updateMatrix();
        guest.matrix.premultiply(under.copy(home.matrix)).premultiply(bring).premultiply(over.copy(home.matrix).invert());
      }
      if (at + cart.position.z > (dusk + sight) / 2) guest.matrix.scale(NOTHING); // there the carts have gone dark too
    };
  }

  let boost = 0;
  let boosting = 0; // follows it softly
  const streaks = streakLines(way);
  all.add(streaks.mesh);
  mine.add(streaks.mesh);

  return {
    group: all,
    /** None: the ride brings the light from all round itself. */
    paints: [] as T.MeshStandardMaterial[],
    cart,
    seat: SEAT,
    wheels: own.wheels,
    /** The colour of your cart. */
    paint: own.paint,
    /** The carts of up to three others, hidden until you show them. Put them on the line as if it were straight, like `cart`; who sits in them comes along. */
    rivals: rivals.map(({ cart, wheels, paint }) => ({ cart, wheels, paint })),
    /** Between two looks there may be a wall with answers, so the line is straight before it. So it is before the `jumps`, where the tracks are missing. */
    lay(next: { from: number; look: Look }[], long: number, names: [from: string, to: string], jumps: Jump[] = []) {
      length = long;
      ends = names;
      pieces = [];
      beds = [];
      spots = [];
      list = [];
      gaps = jumps.toSorted((a, b) => a.at - b.at);
      walls = next.slice(1).map(({ from }) => from);
      ran = false;
      plan();
      const outside = (look: Look) => (CAVES[look] ? "brick" : look);
      pipe(outside(next[0].look), HALL + 9 * STEP, HALL);
      for (const [i, { from, look }] of next.entries()) pipe(look, i ? -from : -HALL, -(next[i + 1]?.from ?? long - HALL));
      pipe(outside(next[next.length - 1].look), -long - HALL, -long - HALL - 24 * STEP);
      for (const middle of [0, -long]) for (const z of [4, 0, -4]) spots.push({ x: hallStyle.lamp[0], y: hallStyle.lamp[1], z: middle + z, style: hallStyle });
      spots.sort((a, b) => b.z - a.z);
      shafts.count = 0;
      for (const [i, { from, look }] of next.entries())
        if (look === "cavern")
          for (let at = from + 38, side = 1; at < (next[i + 1]?.from ?? long) - 20 && shafts.count < 12; at += 54, side = -side)
            shafts.setMatrixAt(shafts.count++, new T.Matrix4().makeScale(side * 7, ROOF.high + 0.4, 1).setPosition(side * 8.5, roofAt(0) + 0.1, -at));
      shafts.instanceMatrix.needsUpdate = true;
      for (const gate of gates) {
        gate.at = -1e9;
        gate.since = -1;
        gate.g.visible = false;
      }
      hangDoors();
      where = end = -1;
    },
    items(next: Item[]) {
      list = next;
      if (!ran) plan(); // later it would jump
      gone = Uint8Array.from(next, (item) => Number(Boolean(item.gone)));
    },
    gate(at: number, answers: string[]) {
      front = 1 - front;
      const gate = gates[front];
      Object.assign(gate, { at, since: -1 });
      gate.g.position.z = -at;
      gate.g.visible = true;
      gate.light.visible = false;
      // It is asked in the stretch that ends at this wall
      gate.row.color.copy(common.color);
      gate.row.haze.copy(common.haze);
      gate.row.round.copy(common.round);
      gate.row.lamps.copy(common.lamps);
      const g = onPaper(gate.canvas);
      const [w, h] = CELL;
      for (let i = 0; i < 3; i++) {
        g.fillStyle = "#1c2c40";
        g.fillRect(0, i * h, w, h);
        g.fillStyle = "#fff6e2";
        g.fillRect(6, i * h + 6, w - 12, h - 12);
        g.fillStyle = "#0b1220";
        fitted(g, answers[i] ?? "", font, [20, i * h + 14, w - 40, h - 28]);
      }
      gate.map.needsUpdate = true;
      hangDoors();
    },
    pass(lane: number, right: boolean) {
      const gate = gates[front];
      Object.assign(gate, { since: 0, lane, right });
      const [x, z] = [LANES[lane], -gate.at];
      if (right) {
        gate.light.position.x = x;
        gate.light.visible = true;
        sparks(x, 1.2, z - 0.4, 46, "#ff9a3c", 7, 5);
        return;
      }
      for (let i = 0; i < 26; i++) throwOut(chips, chips, [x, 1.1, z - 0.2], [1.5, 2, 0.2], [0, 1.6, -6], 4.5, () => [0.3 + Math.random() * 0.8, 0.7 + Math.random() * 0.5, 1], 1.1);
      for (let i = 0; i < 44; i++) throwOut(drops, drops, [x, 1.2, z - 0.4], [1.2, 1.4, 0.4], [0, 2, -5], 5, () => { const s = 0.05 + Math.random() ** 2 * 0.3; return [s, s, s]; }, 1);
    },
    /** How it curves on the next metres, to the right and up: 0.02 is a circle of 50 m. */
    bend: course.bend,
    /** How high the tracks are over their bed at `at`: a ramp before every gap and behind it, and as high as its top all through the gap. */
    ramp: course.ramp,
    /** Where a point of the straight line really is, in `group`. */
    spot: (at: number, x: number, y: number, out: T.Vector3) => out.set(x, y, -at).applyMatrix4(course.carry(at, bring)),
    /** 0 to 1: how fast it feels. */
    rush(k: number) {
      boost = k;
    },
    /** Your cart comes down after a jump, at x. */
    land(x: number) {
      const z = cart.position.z;
      for (const [s, a] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) dust(x + s * 0.8, 0.15, z - 1.2 + a * 1.2, 2.6, 0.9, 0.55, 1.2);
      if (calm) return;
      for (let i = 0; i < 18; i++) throwOut(chips, chips, [x, 0.05, z - 0.3], [1.5, 0.1, 1.8], [0, 2.6, -5], 2.6, () => [0.12 + Math.random() * 0.45, 0.5 + Math.random() * 0.5, 1], 0.9);
      for (const s of [-GAUGE, GAUGE]) sparks(x + s, 0.05, z, 12, "#ffb050", 4, 6);
    },
    tick(seconds: number, delta: number, at: number, speed: number, real: T.PointLight[]) {
      const z = -at;
      const next = at < length / 2 ? 0 : 1;
      if (next !== end) {
        end = next;
        hall.position.z = end ? -length : 0;
        hallRow.lamps.z = hall.position.z;
        names.write(ends[end]);
      }
      hall.visible = Math.abs(z - hall.position.z) < sight + HALL;
      let here = Math.max(0, where);
      while (here < pieces.length - 1 && pieces[here + 1].z > z) here++;
      while (here > 0 && pieces[here].z < z) here--;
      if (here !== where && pieces.length) pave((where = here));
      ran = true;
      course.set(at);
      way.origin.value.setFromMatrixPosition(all.matrixWorld);
      way.stand.value.setX(way.origin.value.x).setY(way.origin.value.y).setZ(way.origin.value.z);
      for (const home of homes) for (const guest of home.children) if (!mine.has(guest)) carry(guest);

      // Real lights: one at the cart, one at the gate, the others at the nearest lamps
      const gate = gates[front];
      const guarded = gate.g.visible && gate.at - at < 60 && gate.at - at > -8 && real.length > 4;
      const put = (light: T.PointLight | undefined, x: number, y: number, z: number, color: string, strength: number, far: number) => {
        if (!light) return;
        light.position.set(x, y, z).add(way.origin.value);
        light.color.set(color);
        light.intensity = strength;
        light.distance = far;
        light.decay = 2;
      };
      put(real[0], cart.position.x, 2.7, cart.position.z + 1.6, "#fff0dc", 5, 9);
      if (guarded) {
        // Rises and falls slowly enough that nothing flashes
        const flash = gate.since >= 0 ? Math.min(1, gate.since / 0.25) * Math.exp(-gate.since * 1.6) : 0;
        // Behind a right arch it goes ahead and high up, so that it never bleaches who drives through
        const [y, on] = gate.right && flash ? [3.3, 10] : [2.2, 5.5];
        put(real[1], flash ? LANES[gate.lane] * flash : 0, y, -gate.at + 4.5 - on * Math.min(1, flash * 2), flash && !gate.right ? "#8f86b8" : "#ffcf90", 16 + (gate.right ? 18 : 0) * flash, 14);
      }
      let used = guarded ? 2 : 1;
      let first = 0;
      while (first < spots.length - 1 && spots[first].z > z + 5) first++;
      way.taken.value.set(spots[first]?.z ?? 1, spots[Math.min(spots.length - 1, first + real.length - used - 1)]?.z ?? 0);
      for (let i = first; used < real.length; i++, used++) {
        const spot = spots[i];
        if (spot) put(real[used], spot.x, spot.y, spot.z, spot.style.color, spot.style.strength * lerp(0.4, 1, Math.min(1, Math.abs(spot.z - cart.position.z) / 9)), REACH);
        else real[used].intensity = 0;
      }

      // What lies on the tracks
      for (const kind of blocks) for (const { mesh } of kind) mesh.count = 0;
      lights.count = 0;
      glows.start();
      for (const { x, y, z: lampZ, style } of spots) if (lampZ < z + 45 && lampZ > z - sight) {
        glows.add(x, y, lampZ, style.color, 0.95, 0.24);
        if (style === STYLES.cavern) glows.add(x - 1.5, 2 * WATER - y, lampZ, style.color, 2.2, 0.16);
      }
      for (const part of train) part.visible = false;
      way.beam.value.w = 0;
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const x = LANES[item.lane];
        if (item.kind === "train") {
          comes(item, at, x, seconds);
          continue;
        }
        if (item.gone && !gone[i]) {
          gone[i] = 1;
          if (item.kind === "light") sparks(x, 1.5, -item.at, 14, "#ffd27a", 3.2);
          else for (let k = 0; k < 16; k++) throwOut(chips, chips, [x, 0.6, -item.at], [1.2, 0.9, 0.8], [0, 3, -5], 4, () => [0.3 + Math.random() * 0.6, 0.8, 1], 1);
        }
        if (item.gone || item.at < at - 45 || item.at > at + sight) continue;
        if (item.kind === "light") {
          if (lights.count >= LIGHTS) continue;
          const y = 1.45 + (calm ? 0 : Math.sin(seconds * 2.4 + item.at) * 0.06);
          place.position.set(x, y, -item.at);
          place.rotation.set(0, seconds * 0.8 + item.at, calm ? 0 : Math.sin(seconds * 2 + item.at) * 0.08);
          place.scale.setScalar(1);
          place.updateMatrix();
          lights.setMatrixAt(lights.count++, place.matrix);
          glows.add(x, y, -item.at, "#ffb050", 0.75, 0.42);
        } else {
          const kind = blocks[Math.floor(hash(item.at + item.lane) * blocks.length)];
          if (kind[0].mesh.count >= BLOCKS) continue;
          place.position.set(x, 0, -item.at);
          place.rotation.set(0, 0, 0);
          place.scale.setScalar(1);
          place.updateMatrix();
          for (const { mesh } of kind) mesh.setMatrixAt(mesh.count++, place.matrix);
          const pulse = calm ? 1 : 0.75 + 0.25 * Math.sin(seconds * 6);
          glows.add(x + LAMP_RED[0], LAMP_RED[1] + 0.11, -item.at + LAMP_RED[2], "#ff3a20", 0.85, 0.5 * pulse);
          glows.add(x + LAMP_RED[0], LAMP_RED[1] + 0.11, -item.at + LAMP_RED[2], "#ff8060", 0.22, 1.6);
        }
      }
      for (const { mesh } of blocks.flat()) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      lights.visible = lights.count > 0;
      lights.instanceMatrix.needsUpdate = true;

      // The gates
      let moving = false;
      for (const g of gates) {
        if (g.g.visible && g.at < at - 45) g.g.visible = false;
        if (!g.g.visible) continue;
        for (const lane of LANES) glows.add(lane * SIGN.apart, SIGN.y + SIGN.high / 2 + 0.12, -g.at + SIGN.z + 0.36, "#ffb868", 0.35, 0.3);
        if (g.since < 0) continue;
        moving = true;
        g.since += delta;
        if (g.right) {
          (g.light.material as T.MeshBasicMaterial).opacity = 0.4 * Math.min(1, g.since / 0.12) * Math.exp(-g.since * 1.3);
          glows.add(LANES[g.lane], 1.2, -g.at - 0.8, "#ff9a3c", 3.4, 0.2 * Math.min(1, g.since / 0.2) * Math.exp(-g.since * 1.6));
          if (g.since < 0.5 && !calm) sparks(LANES[g.lane], 1 + Math.random(), -g.at - 0.5, 1, "#ffb050", 5, 3);
        }
      }
      if (moving) hangDoors();

      for (const { mesh, bits } of flying) {
        if (!mesh.visible) continue;
        let some = false;
        for (let i = 0; i < BITS; i++) {
          const bit = bits[i];
          if (bit.left <= 0) {
            place.scale.setScalar(0);
          } else {
            some = true;
            bit.left -= delta;
            bit.way.y -= delta * 9;
            bit.at.addScaledVector(bit.way, delta);
            if (bit.at.y < -0.1) {
              bit.at.y = -0.1;
              bit.way.multiplyScalar(0.3).setY(Math.abs(bit.way.y) * 0.4);
            }
            place.position.copy(bit.at);
            place.rotation.set(bit.spin.x * bit.left, bit.spin.y * bit.left, bit.spin.z * bit.left);
            place.scale.copy(bit.size).multiplyScalar(Math.min(1, bit.left * 4));
          }
          place.updateMatrix();
          mesh.setMatrixAt(i, place.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        mesh.visible = some;
      }
      hurry(seconds, delta, at, speed);
      shafts.visible = worms.points.visible;
      glows.finish(delta);
      worms.pixels.value = stage.size.height * stage.renderer.getPixelRatio();
      worms.tick(calm ? 0 : seconds, z, pieces, here, ahead);
      flow.value = calm ? 0 : seconds;
      river.position.z = Math.round((z - 55) / EACH) * EACH;
    },
    mirror(on: boolean) {
      worms.pixels.value = on ? 200 : stage.size.height * stage.renderer.getPixelRatio();
      // Behind you there is less of it, which goes dark sooner
      way.fade.value.set(on ? 16 : dusk, on ? 40 : sight);
      course.level(on);
      for (const { mesh, back } of everything) {
        mesh.visible = !on && mesh.count > 0;
        back.visible = on && back.count > 0;
      }
    },
    dispose() {
      all.removeFromParent();
      const shared = new Set<T.Material>([...paints]);
      all.traverse((node) => {
        if (!(node instanceof T.Mesh || node instanceof T.Points)) return;
        node.geometry.dispose();
        if (node instanceof T.InstancedMesh) node.dispose();
        for (const m of [node.material].flat() as (T.Material & { map?: T.Texture | null })[]) {
          m.map?.dispose();
          shared.add(m);
        }
      });
      for (const m of shared) m.dispose();
      plates.emissiveMap?.dispose();
      course.dispose();
      around.dispose();
      box360.traverse((node) => {
        if (!(node instanceof T.Mesh)) return;
        node.geometry.dispose();
        node.material.dispose();
      });
    },
  };

  /** A train on its way towards you. It meets you at `item.at`, whatever you do. */
  function comes(item: Item, at: number, x: number, seconds: number) {
    const front = item.at + (item.at - at) * 0.8;
    const next = walls.find((wall) => wall > item.at) ?? length - 20;
    const last = walls.findLast((wall) => wall <= item.at) ?? 20;
    // Not through the walls with the answers
    if (front > Math.min(at + sight + 10, next - 16) || front < Math.max(at - 40, last + 2)) return;
    for (const part of train) {
      part.visible = true;
      part.position.set(x, calm ? 0 : Math.abs(Math.sin(seconds * 17)) * 0.008, -front);
    }
    way.beam.value.set(x, 1.24, -front + 0.2, 230);
    shine(x, 1.24, -front, 1, 1.4);
    for (const s of [-0.31, 0.31]) {
      glows.add(x + s, 1.24, -front + 0.24, "#ffc27a", 1.7, 0.3);
      glows.add(x + s, 1.24, -front + 0.24, "#ffe6b8", 0.3, 2.4);
    }
  }

  /** The light of a lamp in the dust, the way it looks. */
  function shine(x: number, y: number, z: number, way: 1 | -1, k: number) {
    for (let i = 0; i < 7; i++) glows.add(x, y - i * 0.05, z + way * (0.3 + i * 1.15), "#ffc98a", 0.26 + i * 0.27, k * 0.085 * (1 - i / 7.5));
  }

  /** What makes it fast: sparks at the wheels, dust and drops that fly past, stones that jump. */
  function hurry(seconds: number, delta: number, at: number, speed: number) {
    boosting += ((calm ? 0 : boost) - boosting) * (1 - Math.exp(-delta * 5));
    glows.smear.value = boosting;
    streaks.tick(-at, calm ? 0 : Math.max(boosting, (speed - 15) / 25));
    const { x, y, z } = cart.position;
    way.ahead.value.set(x, y + 1.19, z - 1.05);
    for (const { cart } of [own, ...rivals]) if (cart.visible) shine(cart.position.x, cart.position.y + 1.19, cart.position.z - 1.05, -1, 1);
    own.shadow.position.y = 0.012 - y + course.ramp(at);
    own.shadow.visible = !gaps.some((gap) => at > gap.at && at < gap.at + gap.long);
    if (!calm && y < course.ramp(at) + 0.06 && speed > 7) {
      const [right] = course.bend(at);
      const wild = boosting * 0.8 + Math.max(0, Math.abs(right) * speed - 0.16) * 2.4;
      if (Math.random() < wild * delta * 60) {
        // On the outer rail, where it is pressed against the wheel
        const s = Math.abs(right) > 0.008 ? -Math.sign(right) : Math.random() < 0.5 ? -1 : 1;
        for (const axle of AXLES) glows.spark(x + s * GAUGE, 0.03, z + axle, "#ffb45a", 1.7, -speed * 0.35);
      }
      if (Math.random() < boosting * delta * 14) throwOut(chips, chips, [x, -0.1, z + 0.6], [2.4, 0.02, 1.6], [0, 1.5 + Math.random() * 1.6, -speed * 0.5], 0.9, () => [0.03 + Math.random() * 0.05, 0.35, 1.2], 0.5);
      if (Math.random() < boosting * delta * 9) dust(x + (Math.random() - 0.5) * 1.4, 0.05, z + 1.2, 0.8, 0.7, 0.05, 0.8);
    }
    for (const p of puffs) {
      if (p.left <= 0) continue;
      p.left -= delta;
      p.at.addScaledVector(p.way, delta);
      p.way.multiplyScalar(1 - Math.min(0.6, delta * 2.2));
      const t = 1 - p.left / p.long;
      glows.add(p.at.x, p.at.y, p.at.z, p.color, p.size * (0.5 + 1.6 * Math.sqrt(t)), p.k * (1 - t) ** 1.5 * Math.min(1, t * 12));
    }
    // Red lamps where the tracks are missing
    for (const gap of gaps) {
      if (gap.at < at - 6 || gap.at > at + sight) continue;
      const pulse = calm ? 0.8 : 0.45 + 0.55 * Math.max(0, Math.sin(seconds * 5.2));
      for (const s of [-1.6, 1.6]) red(s, 3.42, GANTRY - gap.at, pulse);
      for (const [far, side] of WARNED) if (warns(gap, far)) red(side, 1.66, far - gap.at - 0.06, 1.1 - pulse * 0.6);
    }
    // Embers over the river of lava. Each stays where it is along the line until you are past it
    const first = pieces.find((piece) => flowsIn(piece, at));
    river.visible = Boolean(first);
    if (first) {
      const last = pieces.findLast((piece) => flowsIn(piece, at))!;
      flows.value.set(first.z, last.z - last.long);
    }
    if (!river.visible || calm) return;
    for (let i = 0; i < 34; i++) {
      const t = (seconds * (0.1 + hash(i) * 0.09) + hash(i + 50)) % 1;
      const ez = -(Math.ceil(at / 44 - hash(i + 7)) + hash(i + 7)) * 44;
      if (pieces.find(({ z: top, long }) => ez <= top && ez > top - long)?.look !== "lava") continue;
      glows.add((hash(i + 90) - 0.5) * 22 + Math.sin(seconds * 0.9 + i * 2) * 0.7, CAVES.lava!.foot + t * 15, ez, "#ff7a2a", 0.09 + hash(i + 3) * 0.07, 2.4 * Math.sin(t * Math.PI));
    }
  }
  function flowsIn({ look, z, long }: { look: Look; z: number; long: number }, at: number) {
    return look === "lava" && z > -at - sight && z - long < 40 - at;
  }
  function red(x: number, y: number, z: number, k: number) {
    glows.add(x, y, z, "#ff2a14", 0.7, 0.42 * k);
    glows.add(x, y, z, "#ff8a66", 0.17, 1.7 * k);
  }
  /** Nothing warns you on the other side of a wall. */
  function warns(gap: Jump, far: number) {
    return !walls.some((wall) => wall > gap.at - far - 3 && wall < gap.at);
  }
}
const DUST = "#8a7458";
const NOTHING = new T.Vector3();
/** What warns you so many metres before a gap: words over the tracks, and boards with a red lamp beside them. */
const GANTRY = 18;
const WARNED = [[50, -3.32], [50, 3.32], [27, -3.32], [27, 3.32], [4, -3.32], [4, 3.32]] as const;
const WHITE = new T.Color("#ffffff");
const LAMP_RED: Vec3 = [0, 1.17, 0.1];
const hallStyle: Style = { ...STYLES.brick, strength: 26, bulb: [0.05, 0.06, 0.05] };

/** A paper lantern with ribs, a wooden ring at both ends and a tassel. */
function paperLantern() {
  const side: [number, number, string][] = [[0, -0.36, "#7a2a1c"], [0.018, -0.34, "#c2452c"], [0.012, -0.2, "#c2452c"], [0.05, -0.17, "#2a1810"], [0.05, -0.145, "#2a1810"]];
  for (let i = 0; i <= 12; i++) {
    const a = -1.2 + (2.4 * i) / 12;
    side.push([0.165 * Math.cos(a) - (i % 2 ? 0.005 : 0), Math.sin(a) * 0.15, ["#ff9a3a", "#ffc367"][i % 2]]);
  }
  side.push([0.05, 0.145, "#2a1810"], [0.05, 0.17, "#2a1810"], [0, 0.175, "#2a1810"]);
  const shape = new T.LatheGeometry(side.map(([r, y]) => new T.Vector2(r, y)), 14);
  const color = new T.Color();
  const colors = new Float32Array(shape.attributes.position.count * 3);
  for (let i = 0; i < colors.length / 3; i++) {
    const [, y, paint] = side[i % side.length];
    color.set(paint).multiplyScalar(Math.abs(y) < 0.14 ? 1.35 - Math.abs(y) * 3.2 : 1).toArray(colors, i * 3);
  }
  shape.setAttribute("color", new T.BufferAttribute(colors, 3));
  return shape;
}

/** Drops and dust that fly past when you are fast: thin lines along the tracks, all in one draw call. */
function streakLines(way: Way) {
  const count = 70;
  const deep = 26;
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  const random = seeded(21);
  const spots = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const [a, r] = [random() * Math.PI * 2, 1.5 + random() * 1.7];
    spots.set([Math.cos(a) * r * 1.1, 1.9 + Math.sin(a) * r * 0.8, random() * deep, 0.4 + random()], i * 4);
  }
  shape.setAttribute("spot", new T.InstancedBufferAttribute(spots, 4));
  shape.instanceCount = count;
  const [you, k] = [{ value: 0 }, { value: 0 }];
  const mesh = new T.Mesh(
    shape,
    new T.ShaderMaterial({
      uniforms: { course: way.course, stand: way.stand, you, k },
      vertexShader: `
        ${FOLLOW}
        attribute vec4 spot; uniform float you; uniform float k; varying float vLight; varying float vSide;
        void main() {
          float z = you + 3.0 - mod(spot.z + you, ${deep.toFixed(1)});
          vec3 a = (modelMatrix * vec4(spot.xy, z, 1.0)).xyz, b = a - vec3(0.0, 0.0, (0.5 + 1.6 * k) * spot.w);
          vec4 one = viewMatrix * vec4(follow(a, -1.0), 1.0), two = viewMatrix * vec4(follow(b, -1.0), 1.0);
          vec2 side = normalize(vec2(two.y / two.z - one.y / one.z, one.x / one.z - two.x / two.z) + 1e-6);
          vec4 at = mix(one, two, position.y);
          at.xy += side * position.x * 0.006;
          vFar = -at.z;
          vSide = position.y;
          vLight = k * smoothstep(0.8, 3.0, vFar) * smoothstep(20.0, 9.0, vFar);
          gl_Position = projectionMatrix * at;
        }`,
      fragmentShader: `
        varying float vLight; varying float vSide;
        void main() {
          gl_FragColor = vec4(vec3(0.62, 0.55, 0.45) * vLight * sin(vSide * 3.14) * 0.34, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: T.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: T.DoubleSide,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return {
    mesh,
    tick(z: number, much: number) {
      mesh.visible = much > 0.03;
      you.value = z;
      k.value = T.MathUtils.clamp(much, 0, 1);
    },
  };
}

/** Light in the air round lamps, and sparks: soft spots that face the camera, all in one draw call. */
function createGlows(way: Way) {
  const shape = new T.InstancedBufferGeometry();
  shape.setAttribute("position", new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  shape.setIndex([0, 1, 2, 0, 2, 3]);
  const spot = new T.InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(T.DynamicDrawUsage);
  const light = new T.InstancedBufferAttribute(new Float32Array(GLOWS * 3), 3).setUsage(T.DynamicDrawUsage);
  shape.setAttribute("spot", spot);
  shape.setAttribute("light", light);
  const smear = { value: 0 };
  const mesh = new T.Mesh(
    shape,
    new T.ShaderMaterial({
      uniforms: { course: way.course, stand: way.stand, fade: way.fade, smear },
      vertexShader: `
        ${FOLLOW}
        attribute vec4 spot; attribute vec3 light; uniform float smear; varying vec2 vUv; varying vec3 vLight;
        void main() {
          vUv = position.xy;
          vLight = light;
          vec3 world = (modelMatrix * vec4(spot.xyz, 1.0)).xyz;
          vec4 mvPosition = viewMatrix * vec4(follow(world, 0.5), 1.0);
          vFar = -(viewMatrix * vec4(world, 1.0)).z;
          // At full speed they draw a line away from where you go
          vec2 out2 = normalize(mvPosition.xy + 1e-4);
          vec2 at = position.xy;
          at += out2 * dot(at, out2) * smear * smoothstep(30.0, 6.0, vFar) * 1.6;
          mvPosition.xy += at * spot.w;
          mvPosition.z += min(0.3, spot.w * 0.3) + max(0.0, spot.w - 0.9);
          gl_Position = projectionMatrix * mvPosition;
          vLight *= ${CLEAR};
        }`,
      fragmentShader: `
        uniform vec2 fade; varying float vFar; varying vec2 vUv; varying vec3 vLight;
        void main() {
          float r = dot(vUv, vUv);
          if (r > 1.0) discard;
          float k = exp(-r * 4.5) * (1.0 - r);
          gl_FragColor = vec4(vLight * k * ${FADE}, 1.0);
          #include <colorspace_fragment>
        }`,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  const tint = new T.Color();
  const sparks = Array.from({ length: 90 }, () => ({ at: new T.Vector3(), way: new T.Vector3(), color: new T.Color(), left: 0 }));
  let next = 0;
  let n = 0;
  const add = (x: number, y: number, z: number, r: number, g: number, b: number, size: number) => {
    if (n >= GLOWS) return;
    spot.setXYZW(n, x, y, z, size);
    light.setXYZ(n++, r, g, b);
  };
  return {
    mesh,
    smear,
    start: () => void (n = 0),
    add(x: number, y: number, z: number, color: string, size: number, k: number) {
      tint.set(color).multiplyScalar(k);
      add(x, y, z, tint.r, tint.g, tint.b, size);
    },
    spark(x: number, y: number, z: number, color: string, wild: number, ahead: number) {
      const s = sparks[next];
      next = (next + 1) % sparks.length;
      s.at.set(x, y, z);
      s.way.randomDirection().multiplyScalar(wild * (0.3 + Math.random() * 0.7));
      s.way.z -= ahead * Math.random();
      s.color.set(color);
      s.left = 0.5 + Math.random() * 0.7;
    },
    finish(delta: number) {
      for (const s of sparks) {
        if (s.left <= 0) continue;
        s.left -= delta;
        s.way.y -= delta * 6;
        s.way.multiplyScalar(1 - Math.min(0.5, delta * 1.5));
        s.at.addScaledVector(s.way, delta);
        const k = Math.min(1, s.left * 2.5) * 2.4;
        add(s.at.x, s.at.y, s.at.z, s.color.r * k, s.color.g * k, s.color.b * k, 0.045);
      }
      shape.instanceCount = n;
      spot.needsUpdate = light.needsUpdate = true;
    },
  };
}

/** Thousands of small lights under the roof of the cavern, and the dark water below with their picture in it. All of it goes along with you. */
function glowWorms(way: Way, count: number) {
  const deep = 150;
  const random = seeded(3);
  const spots = new Float32Array(count * 2 * 3);
  const more = new Float32Array(count * 2 * 2);
  for (let i = 0; i < count; ) {
    const a = Math.PI * (0.06 + 0.88 * random());
    const z = random() * deep;
    // They sit close together where it is damp, with dark patches between
    const crowd = Math.sin(a * 7 + z * 0.21) + Math.sin(z * 0.53 - a * 4) + Math.sin(a * 13 - z * 0.09 + 2);
    if (crowd < random() * 3.2 - 1.2) continue;
    const r = 0.93 - random() ** 3 * 0.1;
    const [x, y] = [Math.cos(a) * ROOF.half * r, WATER + Math.sin(a) * ROOF.high * r];
    const size = 0.05 + random() ** 5 * 0.15;
    spots.set([x, y, z], i * 3);
    more.set([size, random() * 6.3], i * 2);
    spots.set([x, 2 * WATER - y, z], (count + i) * 3);
    more.set([-size, random() * 6.3], (count + i) * 2);
    i++;
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute("position", new T.BufferAttribute(spots, 3));
  shape.setAttribute("more", new T.BufferAttribute(more, 2));
  const between = { value: new T.Vector2(1, 1) };
  const time = { value: 0 };
  const you = { value: 0 };
  const pixels = { value: 720 }; // how high the picture is
  const points = new T.Points(
    shape,
    new T.ShaderMaterial({
      uniforms: { course: way.course, stand: way.stand, between, time, you, pixels },
      vertexShader: `
        ${FOLLOW}
        attribute vec2 more; uniform vec2 between; uniform float time; uniform float you; uniform float pixels; varying float vLight;
        void main() {
          vec3 at = position;
          at.z = you + 20.0 - mod(position.z + you, ${deep.toFixed(1)});
          bool wet = more.x < 0.0;
          if (wet) at.x += sin(time * 1.3 + at.z * 0.9 + more.y) * 0.16;
          ${PLACE("(modelMatrix * vec4(at, 1.0)).xyz")}
          gl_PointSize = max(pixels * 0.0028, abs(more.x) * projectionMatrix[1][1] * pixels / max(1.0, vFar) * (wet ? 1.8 : 1.0));
          vLight = (0.55 + 0.45 * sin(time * 0.7 + more.y * 3.0)) * (wet ? 0.4 : 1.0) * smoothstep(125.0, 60.0, vFar) * smoothstep(0.5, 3.0, vFar);
          if (at.z > between.x || at.z < between.y) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: `
        varying float vLight;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(mix(vec3(0.04, 0.6, 0.72), vec3(0.65, 1.0, 0.92), smoothstep(0.45, 0.0, r)) * smoothstep(1.0, 0.1, r) * vLight, 1.0);
        }`,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const water = new T.Mesh(
    new T.PlaneGeometry(48, 171, 1, 114).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { course: way.course, stand: way.stand, fade: way.fade, time },
      vertexShader: `
        ${FOLLOW}
        varying vec3 vSpot; varying vec3 vTo;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vSpot = world.xyz;
          vTo = world.xyz - cameraPosition;
          ${PLACE("world.xyz")}
        }`,
      fragmentShader: `
        uniform float time; uniform vec2 fade; varying float vFar; varying vec3 vSpot; varying vec3 vTo;
        void main() {
          vec2 p = vSpot.xz;
          float wave = sin(p.x * 1.7 + p.y * 0.6 + time * 0.9) + sin(p.y * 2.3 - p.x * 0.8 - time * 1.2) + sin((p.x + p.y) * 4.1 + time * 1.6) * 0.5;
          float low = 1.0 - abs(normalize(vTo).y);
          float shine = pow(low, 3.0) * (0.75 + 0.18 * wave) * smoothstep(-26.0, -8.0, -abs(p.x - ${RAILS.x.toFixed(1)}));
          gl_FragColor = vec4(mix(vec3(0.0015, 0.009, 0.012), vec3(0.025, 0.15, 0.17), shine) * ${FADE}, 1.0);
          #include <colorspace_fragment>
        }`,
      toneMapped: false,
    }),
  );
  water.position.y = WATER;
  water.frustumCulled = points.frustumCulled = false;
  points.renderOrder = 2;
  // The lights below the water would be behind it
  water.material.depthWrite = false;
  water.renderOrder = -1;
  return {
    points,
    water,
    pixels,
    /** They fill the cavern that is near, if there is one. */
    tick(seconds: number, z: number, pieces: { z: number; long: number; look: Look }[], here: number, ahead: number) {
      time.value = seconds;
      you.value = z;
      let [first, final] = [-1, -1];
      for (let i = Math.max(0, here - BEHIND); i <= here + ahead && i < pieces.length; i++)
        if (pieces[i].look === "cavern") {
          if (first < 0) first = i;
          final = i;
        }
      points.visible = water.visible = first >= 0;
      water.position.z = z - 55;
      if (points.visible) between.value.set(pieces[first].z, pieces[final].z - pieces[final].long);
    },
  };
}

/** The river of lava, far below: a dark crust that drifts, and what glows in its cracks. It goes along with you. */
function lavaRiver(way: Way) {
  const time = { value: 0 };
  const taken = { value: new T.Vector2() }; // from where to where, along z
  const river = new T.Mesh(
    new T.PlaneGeometry(44, 171, 1, 114).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      uniforms: { course: way.course, stand: way.stand, fade: way.fade, origin: way.origin, time, taken },
      vertexShader: `
        ${FOLLOW}
        varying vec3 vSpot;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vSpot = world.xyz;
          ${PLACE("world.xyz")}
        }`,
      fragmentShader: `
        uniform float time; uniform vec2 taken; uniform vec2 fade; uniform vec3 origin; varying float vFar; varying vec3 vSpot;
        vec2 hash2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i).x, hash2(i + vec2(1, 0)).x, f.x), mix(hash2(i + vec2(0, 1)).x, hash2(i + vec2(1, 1)).x, f.x), f.y);
        }
        void main() {
          vec2 p = vSpot.xz - origin.xz;
          if (p.y > taken.x || p.y < taken.y) discard;
          float middle = 1.0 - smoothstep(6.0, 17.0, abs(p.x + sin(p.y * 0.05) * 3.0));
          p.y -= time * mix(0.25, 0.9, middle);
          p += vec2(noise(p * 0.35), noise(p * 0.35 + 9.0)) * 1.8;
          // Plates of crust, and how far the next edge is
          vec2 cell = p * vec2(0.36, 0.24), at = floor(cell), in2 = fract(cell);
          float one = 9.0, two = 9.0;
          vec2 plate = vec2(0.0);
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 o = vec2(x, y), r = hash2(at + o);
            float d = length(o + r - in2);
            if (d < one) { two = one; one = d; plate = r; } else two = min(two, d);
          }
          float rough = noise(p * 3.1) * 0.5 + noise(p * 7.3) * 0.3 + noise(p * 17.0) * 0.2;
          float crack = two - one + (rough - 0.5) * 0.16;
          // In the middle it flows and is open, at the sides only the odd crack still glows
          float open = mix(0.05, 0.3, middle) * smoothstep(0.15, 0.75, noise(p * 0.21 + 3.0) + 0.25 * middle);
          float hot = smoothstep(open, open * 0.15, crack) + 0.35 * smoothstep(open + 0.3, open, crack) * middle;
          hot = max(hot, middle * smoothstep(0.6, 0.85, noise(p * vec2(0.33, 0.12) + 4.0)) * (0.7 + 0.5 * rough));
          hot *= 0.62 + 0.38 * plate.x * (1.0 - rough * 0.4);
          vec3 crust = vec3(0.03, 0.017, 0.013) * (0.3 + 1.1 * rough) * (0.6 + 0.6 * plate.y);
          vec3 color = crust * (1.0 - hot) + vec3(0.95, 0.10, 0.006) * hot + vec3(0.75, 0.36, 0.03) * pow(hot, 3.0);
          gl_FragColor = vec4(mix(vec3(0.05, 0.012, 0.004), color, exp(-vFar * 0.012)) * ${FADE}, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  river.frustumCulled = false;
  river.renderOrder = -1;
  river.position.y = CAVES.lava!.foot;
  return { river, time, taken };
}

/* ---------- places you walk in ---------- */

const box3 = (x: [number, number], y: [number, number], z: [number, number]) => new T.Box3(new T.Vector3(x[0], y[0], z[0]), new T.Vector3(x[1], y[1], z[1]));

/** The three tracks going on into the dark, at one end of a station. */
function mouth(to: T.Object3D, s: number) {
  const g = group(to, [0, 0, s * HALL], s > 0 ? Math.PI : 0);
  const random = seeded(12);
  for (let i = 0; i < 3; i++) {
    const piece = group(g, [0, 0, -i * STEP]);
    brickShell(piece);
    along(piece, [[-3.8, -0.35], [-3.8, SPRING]], BRICK);
    along(piece, [[3.8, SPRING], [3.8, -0.35]], BRICK);
    tracks(piece, false, random);
    gravel(piece);
  }
  block(g, [8, 5.4, 0.02], "paint #000000", [0, 2.2, -3 * STEP]);
}
const fading: Shade = (_, y, z) => (1 - 0.4 * smoothstep(y, 3.4, 5)) * (1 - smoothstep(Math.abs(z), HALL, HALL + 14));

const OLD_NAME = later("Old Street");
export async function createOldStation(stage: Stage, font: string): Promise<{ group: T.Group; solids: Solid[]; hides: Hide[]; lamps: Lamp[]; paints: T.MeshStandardMaterial[]; tick(seconds: number, delta: number): void }> {
  const all = new T.Group();
  const { x0, x1, z0, z1 } = PLATFORMS.street;
  const middle = (z0 + z1) / 2;
  const here = group(all, [RAILS.x, RAILS.y, middle]);
  const solids: Solid[] = [
    { x0: x0 - 3, x1: x0, z0: z0 - 3, z1: z1 + 3 }, { x0: x1, x1: x1 + 9, z0: z0 - 3, z1: z1 + 3 },
    { x0: x0 - 3, x1: x1 + 9, z0: z0 - 3, z1: z0 }, { x0: x0 - 3, x1: x1 + 9, z0: z1, z1: z1 + 3 },
  ];
  const paint = surfaced();
  await breathe();
  const parts = station(here, { stairs: true });
  await breathe();
  furnish(parts, (a, b, c, d) => solids.push({ x0: RAILS.x + a, x1: RAILS.x + b, z0: middle + c, z1: middle + d }));
  mouth(parts.north, -1);
  await breathe();
  mouth(parts.south, 1);
  await breathe();
  prop(parts.floor, "rails/cart", [LANES[0], 0, 0]);
  for (const z of AXLES) prop(parts.floor, "rails/wheels", [LANES[0], WHEEL - 0.235, z]);

  // The flight to the street
  // As steep as under.ts walks them
  const flight = group(parts.south, [-4.4, FLOOR, 3.42]);
  const [rise, going] = [0.2, 0.215];
  for (let i = 0; i < 24; i++) {
    box(flight, [1.1, rise, going + 0.04], "stone #9a9080", [0, (i + 0.5) * rise, (i + 0.5) * going + 0.02], 0.012);
    block(flight, [1.1, 0.03, 0.05], "dull #55504a", [0, (i + 1) * rise - 0.013, i * going + 0.025]);
  }
  for (const s of [-1, 1]) {
    const line: Line = [[s * 0.55, 0], [s * 0.55, 7.5]];
    along(flight, s < 0 ? line : line.reverse(), TILE, [6.4, HALL - 3.42], 2);
    const slope = Math.atan2(rise, going);
    for (const [y, r] of [[0.95, 0.024], [0.5, 0.014]] as const) add(flight, new T.CylinderGeometry(r, r, 3.8, 8).rotateX(Math.PI / 2 - slope), IRON, [s * 0.5, y + Math.sin(slope) * 1.9, Math.cos(slope) * 1.9]);
    for (let i = 0; i < 5; i++) rod(flight, 0.018, 0.95, IRON, [s * 0.5, 0.55 + i * 4 * rise, 0.1 + i * 4 * going]);
  }
  block(flight, [1.2, 4, 0.05], "ceramic #bfc9d6", [0, 6.5, 6.4]);
  solids.push({ x0: RAILS.x - 4.98, x1: RAILS.x - 3.82, z0: middle + 3.42, z1 });

  const hides: Hide[] = [];
  const [w0, e1, n0, s1, up] = [RAILS.x - 5.5, RAILS.x + 3.8, middle - HALL, middle + HALL, RAILS.y + 4.5];
  const shell = { west: ["x", w0, box3([w0 - 0.3, w0 + 0.1], [-1, up], [n0, s1])], east: ["x", e1, box3([e1 - 0.1, e1 + 0.3], [-1, up], [n0, s1])], north: ["z", n0, box3([w0, e1], [-1, up], [n0 - 20, n0 + 0.1])], south: ["z", s1, box3([w0, e1], [-1, up], [s1 - 0.1, s1 + 20])], roof: ["y", up, box3([w0, e1], [up - 0.1, up + 1.4], [n0, s1])] } as const;
  for (const name of ["west", "east", "north", "south", "roof"] as const) {
    const [axis, plane, box] = shell[name];
    await breathe();
    await finish(parts[name], paint);
    hides.push({ whole: parts[name], axis, plane, box: box.clone() });
  }
  await breathe();
  await finish(parts.floor, paint);

  const names = createPrints(font, t(OLD_NAME));
  parts.west.add(new T.Mesh(hung(WEST), names.material));
  parts.east.add(new T.Mesh(hung(EAST), names.material));
  const bulbs = new T.MeshBasicMaterial({ color: "#ffe2b0", toneMapped: false });
  const lamps: Lamp[] = [[-4.3, 3.7, 4], [-4.3, 3.7, 0], [-4.3, 3.7, -4], [1.1, 4.1, 2.6], [1.1, 4.1, -2.6]].map(([x, y, z]) => ({ at: [RAILS.x + x, RAILS.y + y, middle + z], strength: 16, color: "#ffc27c" }));
  lamps.push({ at: [RAILS.x - 4.4, 3.4, middle + 6.6], strength: 10, color: "#cfe0ff" }); // what is left of the day, on the stairs
  for (const [i, { at }] of lamps.entries()) if (i < 5) add(parts.roof, new T.SphereGeometry(0.05, 12, 8), bulbs, [at[0] - RAILS.x, at[1] - RAILS.y, at[2] - middle]).castShadow = false;
  void stage;
  return { group: all, solids, hides, lamps, paints: [paint, names.material], tick() {} };
}

/** Joins what is below a root and darkens it where the tunnels go into the dark. */
async function finish(root: T.Object3D, paint: T.Material) {
  const at = new T.Vector3();
  await mergeGently(root, paint);
  for (const node of root.children) {
    if (!(node instanceof T.Mesh)) continue;
    const { position, color } = node.geometry.attributes;
    if (!position || !color) continue;
    await breathe();
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i);
      const k = fading(at.x, at.y, at.z);
      color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
    }
  }
}

export async function createBasementPlatform(font: string): Promise<{ group: T.Group; solids: Solid[]; hides: Hide[]; paints: T.MeshStandardMaterial[] }> {
  const all = new T.Group();
  const { x0, x1, z0, z1 } = PLATFORMS.basement;
  const middle = (z0 + z1) / 2;
  const here = group(all, [RAILS.x, RAILS.y, middle]);
  const paint = surfaced();
  await breathe();
  const parts = station(here, { open: true });
  await breathe();
  const solids: Solid[] = [{ x0: x1, x1: x1 + 9, z0: z0 - 3, z1: z1 + 3 }, { x0, x1: x1 + 9, z0: z0 - 3, z1: z0 }, { x0, x1: x1 + 9, z0: z1, z1: z1 + 3 }];
  mouth(parts.north, -1);
  await breathe();
  mouth(parts.south, 1);
  await breathe();
  for (const z of [3, -3]) {
    prop(parts.floor, "rails/column", [-3.75, FLOOR, z]);
    solids.push({ x0: RAILS.x - 3.9, x1: RAILS.x - 3.6, z0: middle + z - 0.15, z1: middle + z + 0.15 });
  }
  prop(parts.floor, "rails/cart", [LANES[0], 0, 0]);
  for (const z of AXLES) prop(parts.floor, "rails/wheels", [LANES[0], WHEEL - 0.235, z]);
  const hides: Hide[] = [];
  const [w0, e1, n0, s1, up] = [RAILS.x - 5.5, RAILS.x + 3.8, middle - HALL, middle + HALL, RAILS.y + 4.5];
  for (const [name, axis, plane, box] of [
    ["east", "x", e1, box3([e1 - 0.1, e1 + 0.3], [-1, up], [n0, s1])], ["north", "z", n0, box3([w0, e1], [-1, up], [n0 - 20, n0 + 0.1])],
    ["south", "z", s1, box3([w0, e1], [-1, up], [s1 - 0.1, s1 + 20])], ["roof", "y", up, box3([w0, e1], [up - 0.1, up + 1.4], [n0, s1])],
  ] as const) {
    await breathe();
    await finish(parts[name], paint);
    hides.push({ whole: parts[name], axis, plane, box });
  }
  await finish(parts.west, paint);
  await breathe();
  await finish(parts.floor, paint);
  const names = createPrints(font, t("Basement"));
  parts.east.add(new T.Mesh(hung(EAST), names.material));
  return { group: all, solids, hides, paints: [paint, names.material] };
}

/** On the lawn: a flight of stairs between low walls, with railings and a sign. The lawn needs a hole where the stairs are. */
export function createStreet(font: string): { group: T.Group; solids: Solid[]; paints: T.MeshStandardMaterial[] } {
  const { x, z, turn, wide, long } = STREET;
  const all = new T.Group();
  const paint = surfaced();
  const { onBeforeCompile } = paint;
  const none = new T.DataTexture(new Uint8Array(4), 1, 1);
  none.needsUpdate = true;
  // The darkness below things is worked out for the lawn, and would make a black hole of the stairs
  paint.onBeforeCompile = (shader, renderer) => {
    onBeforeCompile.call(paint, shader, renderer);
    shader.uniforms.contact = { value: none };
  };
  const g = group(all, [x, 0, z], turn); // z runs down the stairs from here
  // As steep as under.ts walks them, and on under the lawn, so that you never see an end
  const [rise, going, steps, on] = [0.2, 0.215, 20, 1.4];
  const half = wide / 2;
  for (let i = 0; i < steps; i++) box(g, [wide, rise, going + 0.03], "stone #a89e8c", [0, -(i + 0.5) * rise, (i + 0.5) * going], 0.012);
  const deep = steps * rise;
  for (const s of [-1, 1]) {
    block(g, [0.24, 0.4, long + 0.25], "ceramic #d9d0b8", [s * (half + 0.12), 0, long / 2 + 0.125]);
    block(g, [0.24, deep, long + on], "ceramic #d9d0b8", [s * (half + 0.12), -0.2 - deep / 2, (long + on) / 2]);
    block(g, [0.25, 0.46, long + 0.25], "brick #96604f", [s * (half + 0.125), 0.23, long / 2 + 0.125]);
    box(g, [0.33, 0.07, long + 0.35], "stone #a89e8c", [s * (half + 0.125), 0.49, long / 2 + 0.125]);
    for (const y of [0.62, 1.12]) block(g, [0.035, 0.03, long + 0.15], IRON, [s * (half + 0.125), y, long / 2 + 0.125]);
    for (let i = 0; i <= 26; i++) block(g, [0.018, 0.7, 0.018], IRON, [s * (half + 0.125), 0.86, 0.1 + (i * (long + 0.05)) / 26]);
  }
  const back = long + 0.125;
  block(g, [wide + 0.5, 0.46, 0.25], "brick #96604f", [0, 0.23, back]);
  box(g, [wide + 0.6, 0.07, 0.33], "stone #a89e8c", [0, 0.49, back]);
  for (const y of [0.62, 1.12]) block(g, [wide + 0.3, 0.03, 0.035], IRON, [0, y, back]);
  for (let i = 1; i < 12; i++) block(g, [0.018, 0.7, 0.018], IRON, [-half - 0.1 + (i * (wide + 0.2)) / 12, 0.86, back]);
  // Down there it goes on, below a beam
  block(g, [wide, 0.75, 0.2], "ceramic #d9d0b8", [0, -0.15, back]);
  box(g, [wide, 0.16, 0.26], "stone #a89e8c", [0, -0.58, back - 0.02]);
  block(g, [wide, 0.05, on], "brick #96604f", [0, -0.68, long + on / 2]);
  block(g, [wide, deep, 0.05], "ceramic #d9d0b8", [0, -deep / 2 - 0.6, long + on]);
  // The sign, over the first step
  const names = createPrints(font, t("Underground"));
  for (const s of [-1, 1]) {
    rod(g, 0.045, 2.75, "gloss #26392f", [s * (half + 0.125), 1.37, -0.05], 0.035);
    ball(g, 0.06, "metal #b08a45", [s * (half + 0.125), 2.8, -0.05]);
  }
  box(g, [wide + 0.25, 0.4, 0.05], "gloss #26392f", [0, 2.5, -0.05], 0.012);
  for (const s of [-1, 1]) {
    const board = add(g, hung([["name", [0, 0, 0], 0, (wide + 0.17) / 2.4]]), names.material, [0, 2.5, -0.05 + s * 0.027]);
    board.rotation.y = s < 0 ? Math.PI : 0;
    board.castShadow = false;
  }
  merge(g, paint);
  // Less and less of the day comes down
  for (const mesh of g.children)
    if (mesh instanceof T.Mesh && mesh.material === paint) {
      const { position, color } = mesh.geometry.attributes;
      for (let i = 0; i < position.count; i++) {
        const k = lerp(0.02, 1, smoothstep(position.getY(i) - Math.max(0, position.getZ(i) - long) * 0.8, -3, 0.1) ** 1.5);
        color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
      }
    }
  const solid = (a: number, b: number, c: number, d: number): Solid => {
    const [p, q] = [[a, c], [b, d]].map(([u, w]) => [x + Math.cos(turn) * u + Math.sin(turn) * w, z - Math.sin(turn) * u + Math.cos(turn) * w]);
    return { x0: Math.min(p[0], q[0]), x1: Math.max(p[0], q[0]), z0: Math.min(p[1], q[1]), z1: Math.max(p[1], q[1]) };
  };
  return { group: all, solids: [solid(-half - 0.27, -half, 0, back), solid(half, half + 0.27, 0, back), solid(-half, half, back - 0.2, back + 0.13)], paints: [paint, names.material] };
}
