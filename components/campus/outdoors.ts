// The sky and the light for each hour of the day, and the few things that move out there.
import * as T from "three";
import { add, disposeTree, group, merge, seeded, type Vec3 } from "./kit";
import type { Paints } from "./shell";
import type { Stage } from "./stage";
import { scenery } from "./surface";
import type { Spot2 } from "./walk";

type Sky = {
  hour: number;
  /** Straight up, a third of the way up, and at the horizon. */
  colors: [string, string, string];
  /** Where the sun falls on them, and below. */
  clouds: [string, string];
  sun: string;
  strength: number;
  /** How much of the sky's own light falls on things. */
  around: number;
  /** 0 to 1. */
  dark: number;
};

const NIGHT: Omit<Sky, "hour"> = { colors: ["#0a1130", "#1a2750", "#3d4c78"], clouds: ["#53618f", "#232e52"], sun: "#a9bcff", strength: 1.5, around: 2.7, dark: 1 };
const DAY: Omit<Sky, "hour"> = { colors: ["#3d74ad", "#86afcd", "#d3dcda"], clouds: ["#f7f3ea", "#a9b4c0"], sun: "#ffe3bd", strength: 6.2, around: 0.95, dark: 0 };
const SKIES: Sky[] = [
  { hour: 0, ...NIGHT },
  { hour: 4.8, ...NIGHT },
  { hour: 6.2, colors: ["#5f7cb4", "#cfa9ac", "#f3d3b0"], clouds: ["#f6dccb", "#9c86a0"], sun: "#ffbe8c", strength: 3.4, around: 1, dark: 0.35 },
  { hour: 8.2, ...DAY, sun: "#ffd7a4" },
  { hour: 15.6, ...DAY },
  { hour: 17.6, colors: ["#5579ab", "#c2ab9c", "#eccfa6"], clouds: ["#fbe6cb", "#a48e97"], sun: "#ffbd7a", strength: 5.6, around: 0.9, dark: 0.12 },
  { hour: 19, colors: ["#3c4674", "#94808f", "#e9bd92"], clouds: ["#f8b795", "#665a7c"], sun: "#ffb27e", strength: 3.8, around: 1.5, dark: 0.7 },
  { hour: 20.4, ...NIGHT },
  { hour: 24, ...NIGHT },
];
const DAWN = 5.4; // when the light changes over between sun and moon
const DUSK = 19.4;

const REACH = 24; // metres of shadow round you
const TOWN = 200; // and of the coarse one that has all the houses
const FAR = 300;

export function createSky(stage: Stage, paints: Paints) {
  const { room, calm, camera } = stage;
  const all = group(room, [0, 0, 0]); // follows the camera, so nobody gets nearer to the sky
  all.userData.moves = true;
  const flat = (more: T.MeshBasicMaterialParameters) => new T.MeshBasicMaterial({ fog: false, toneMapped: false, depthWrite: false, ...more });

  const look = {
    top: { value: new T.Color() }, middle: { value: new T.Color() }, low: { value: new T.Color() },
    lit: { value: new T.Color() }, shade: { value: new T.Color() }, ground: { value: new T.Color() },
    glare: { value: new T.Color() }, toSun: { value: new T.Vector3() }, turn: { value: 0 }, clouds: { value: scenery.clouds },
  };
  const air = new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: look,
    vertexShader: "varying vec3 vWay; void main() { vWay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      varying vec3 vWay;
      uniform vec3 top, middle, low, lit, shade, ground, glare, toSun;
      uniform float turn;
      uniform sampler2D clouds;
      vec2 puffs(vec2 uv, vec2 across, vec2 down) {
        // Thickness is in the upper half of the picture, brightness in the lower
        return vec2(textureGrad(clouds, vec2(uv.x, uv.y * 0.5), across, down * 0.5).g, textureGrad(clouds, vec2(uv.x, uv.y * 0.5 + 0.5), across, down * 0.5).g);
      }
      void main() {
        vec3 way = normalize(vWay);
        float up = max(0.0, way.y);
        vec3 color = up < 0.3 ? mix(low, middle, smoothstep(0.0, 1.0, up / 0.3)) : mix(middle, top, min(1.0, (up - 0.3) / 0.5));
        float near = max(0.0, dot(way, toSun));
        color += glare * (0.25 * pow(near, 6.0) + 0.5 * pow(near, 60.0));
        // The seam of the texture runs through atan: take the level of detail from a value that has none
        float round = atan(way.z, way.x) / 6.28319;
        vec2 step = vec2(fwidth(fract(round + 0.5)), 0.0);
        step.x = min(step.x, fwidth(round));
        float high = asin(clamp(way.y, -1.0, 1.0)) / 1.0472;
        vec2 cloud = puffs(vec2(round + turn, 1.0 - clamp(high, 0.004, 0.99)), step, vec2(0.0, fwidth(high)));
        vec3 puff = mix(shade, lit, cloud.g) + glare * 0.35 * pow(near, 8.0);
        color = mix(color, mix(low, puff, smoothstep(0.0, 0.22, up)), cloud.r * smoothstep(0.0, 0.05, up));
        color = mix(color, ground, smoothstep(0.0, -0.12, way.y));
        #ifdef PALE
          // The eye gets used to the blue: as light it is much paler
          color = mix(color, dot(color, vec3(0.3, 0.55, 0.15)) * vec3(1.02, 1.0, 0.96), 0.4);
        #endif
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = add(all, new T.SphereGeometry(FAR, 32, 24), air, [0, 0, 0]);
  // The same sky alone, to take the light of
  const alone = new T.Scene();
  const pale = air.clone();
  pale.uniforms = look;
  pale.defines = { PALE: "" };
  alone.add(new T.Mesh(new T.SphereGeometry(10, 32, 24), pale));
  let around: T.WebGLRenderTarget | undefined;

  const disc = (radius: number, color: string) => add(all, new T.CircleGeometry(radius, 32), flat({ color }), [0, 0, 0]);
  const sun = disc(9, "#fffaf0");
  const moon = disc(8, "#f4f0e2");
  for (const [x, y, r] of [[-3, 2, 2], [2.5, -2.5, 1.5], [3, 3.5, 1]]) add(moon, new T.CircleGeometry(r, 16), flat({ color: "#dcd6c6" }), [x, y, 0.1]);

  const random = seeded(9);
  const spots = Array.from({ length: 420 }, () => {
    const up = 0.05 + random() ** 1.5 * 1.2;
    return new T.Vector3().setFromSphericalCoords(FAR - 8, Math.PI / 2 - up, random() * Math.PI * 2);
  });
  const starPaint = new T.PointsMaterial({ color: "#fdf4df", size: 1.7, sizeAttenuation: false, transparent: true, fog: false, toneMapped: false, depthWrite: false, vertexColors: true });
  const starry = new T.BufferGeometry().setFromPoints(spots);
  starry.setAttribute("color", new T.Float32BufferAttribute(spots.flatMap(() => Array<number>(3).fill(0.25 + random() ** 3 * 0.75)), 3));
  const stars = new T.Points(starry, starPaint);
  all.add(stars);
  // A few birds high over the yard, by day. All in one piece: they circle by turning it and flap by squashing it.
  const birds = group(room, [7, 42, -50]);
  birds.userData.moves = true;
  for (let i = 0; i < 6; i++) {
    const bird = group(birds, [24 + (i % 3) * 2.6, (i % 2) * 1.4, i * 2.4], 0.1 * i, 0.34 + random() * 0.1);
    for (const s of [-1, 1]) {
      const wing: Vec3[] = [[0, 0, -0.35], [0, 0, 0.35], [s * 1.5, 0.55, 0.2]];
      add(bird, new T.BufferGeometry().setFromPoints(wing.map((p) => new T.Vector3(...p))), "#4a4258", [0, 0, 0]);
    }
  }
  merge(birds, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })).castShadow = false;

  // Far things are drawn first and never hide anything
  for (const [i, part] of [sky, stars, sun, moon].entries()) {
    part.renderOrder = i - 9;
    part.frustumCulled = false;
  }
  all.traverse((node) => {
    node.castShadow = node.receiveShadow = false;
  });

  const light = new T.DirectionalLight("#ffffff", 1);
  light.castShadow = true;
  light.shadow.autoUpdate = false;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.radius = 2.2;
  Object.assign(light.shadow.camera, { left: -REACH / 2, right: REACH / 2, top: REACH / 2, bottom: -REACH / 2, near: 1, far: 90 });
  light.shadow.normalBias = 0.03;
  // What stands still casts its shadow into this one, which is only drawn when the sun has moved. It has no light of its own: see light.ts
  const wide = new T.DirectionalLight("#ffffff", 0);
  wide.castShadow = true;
  wide.shadow.mapSize.setScalar(stage.light ? 1536 : 3072);
  wide.shadow.radius = 1.4;
  wide.shadow.autoUpdate = false;
  Object.assign(wide.shadow.camera, { left: -TOWN / 2, right: TOWN / 2, top: TOWN / 2, bottom: -TOWN / 2, near: 1, far: 380 });
  wide.shadow.normalBias = 0.32;
  wide.target.position.set(6, 0, -10);
  wide.layers.enable(1);
  wide.shadow.camera.layers.enable(1);
  const blind = new T.Camera(); // sees nothing but that light
  blind.layers.set(1);
  let moved = true;
  let odd = false;
  let drawn = 0;
  /** Meshes with `userData.still` cast no other shadow than this. */
  function castWide() {
    room.userData.onlySeen();
    const before: [T.Object3D, boolean, boolean][] = [];
    room.traverse((node) => {
      before.push([node, node.visible, node.castShadow]);
      node.visible = true; // also the walls that are hidden now
      if (!(node instanceof T.Mesh)) return;
      const { surfaced, leaves } = (node.material as T.Material).userData;
      node.castShadow = Boolean(node.userData.still || (node.castShadow && (surfaced || leaves || node.material instanceof T.MeshBasicMaterial)));
    });
    wide.shadow.needsUpdate = true;
    stage.renderer.render(room, blind);
    for (const [node, visible, casts] of before) Object.assign(node, { visible, castShadow: casts });
  }
  room.add(light, light.target, wide, wide.target);
  room.fog = new T.FogExp2("#ffffff", 0.0029);

  const toLight = new T.Vector3(0, 1, 0);
  const turned = new T.Quaternion();
  const back = new T.Quaternion();
  const m = new T.Matrix4();
  const at = new T.Vector3();
  const [b, c] = [new T.Color(), new T.Color()];

  return {
    /** The sun or the moon, and which way it is. */
    shine: light,
    toLight,
    /** How dark it is outside, 0 to 1. */
    dark: 0,
    /** The colour of the light that comes in through a window. */
    glow: new T.Color(),
    /** Returns the sky as light for `envMap`, and how strong that is. */
    setHour(hour: number) {
      const h = ((hour % 24) + 24) % 24;
      const i = SKIES.findIndex((s) => s.hour > h);
      const [from, to] = [SKIES[i - 1], SKIES[i]];
      const k = T.MathUtils.smoothstep(h, from.hour, to.hour);
      const mix = (key: "strength" | "around" | "dark") => T.MathUtils.lerp(from[key], to[key], k);
      const blend = (into: T.Color, p: string, q: string) => into.set(p).lerp(c.set(q), k);
      this.dark = mix("dark");
      for (const [n, part] of [look.top, look.middle, look.low].entries()) blend(part.value, from.colors[n], to.colors[n]);
      for (const [n, part] of [look.lit, look.shade].entries()) blend(part.value, from.clouds[n], to.clouds[n]);
      (room.fog as T.FogExp2).color.copy(look.low.value);
      room.background = look.low.value;

      // Up in the south-east, never high, so that it reaches far into the rooms by the windows to the street, and down in the north-west, where the lounge can see it
      const day = h > DAWN && h < DUSK;
      const angle = (((h - 12) * 16 + 14) * Math.PI) / 180;
      const height = Math.sin((Math.PI * (h - DAWN)) / (DUSK - DAWN)) * 0.6;
      sun.visible = day;
      sun.position.setFromSphericalCoords(FAR - 12, Math.PI / 2 - Math.max(0.02, height), -angle);
      moon.visible = !day;
      moon.position.setFromSphericalCoords(FAR - 12, Math.PI / 2 - 0.2, Math.PI - 0.3);
      for (const thing of [sun, moon]) thing.lookAt(0, 0, 0);
      if (day) toLight.setFromSphericalCoords(1, Math.PI / 2 - Math.max(0.24, height), -angle);
      else toLight.set(0.5, 0.9, -0.55).normalize();
      turned.setFromRotationMatrix(m.lookAt(toLight, at.set(0, 0, 0), T.Object3D.DEFAULT_UP));
      back.copy(turned).invert();
      // Fades out before it jumps from the sun to the moon
      const change = Math.min(1, Math.abs(h - DAWN) * 3, Math.abs(h - DUSK) * 3);
      light.intensity = mix("strength") * change;
      blend(light.color, from.sun, to.sun);

      look.toSun.value.copy(day ? sun.position : moon.position).normalize();
      look.glare.value.copy(light.color).multiplyScalar(day ? 0.6 : 0.12);
      // Light that comes back up from the grass
      look.ground.value.copy(light.color).multiplyScalar((light.intensity * Math.max(0.15, toLight.y)) / Math.PI).add(look.middle.value).multiply(c.set("#7d8a58"));
      const old = around;
      around = stage.bake(alone);
      old?.dispose();
      this.glow.copy(look.middle.value).lerp(look.low.value, 0.6).lerp(light.color, 0.35).lerp(c.set("#ffffff"), 0.3);

      wide.position.copy(wide.target.position).addScaledVector(toLight, 190);
      moved = true;

      starPaint.opacity = T.MathUtils.smoothstep(this.dark, 0.7, 1);
      stars.visible = starPaint.opacity > 0;
      paints.panes.color.set("#54707f").lerp(b.set("#ffcf7f"), T.MathUtils.smoothstep(this.dark, 0.3, 0.8));
      paints.lamps.color.set("#b3a994").lerp(b.set("#ffdf9e"), T.MathUtils.smoothstep(this.dark, 0.2, 0.7));
      return { map: around.texture, strength: mix("around") };
    },
    /** Call once the camera has moved. */
    tick(seconds: number, you: Spot2) {
      // Phones and slow computers draw it every other frame, and a fast screen doesn't need it more than 80 times a second
      if (stage.weak ? (odd = !odd) : seconds - drawn > 0.012) {
        light.shadow.needsUpdate = true;
        drawn = seconds;
      }
      if (moved) castWide();
      moved = false;
      room.userData.onlySeen(camera);
      all.position.copy(camera.position).setY(0);
      birds.visible = this.dark < 0.4;
      if (!calm) {
        look.turn.value = seconds * 0.0004;
        birds.rotation.y = seconds * 0.12;
        birds.scale.y = 0.4 + Math.sin(seconds * 6) * 0.9;
      }
      // The shadow follows you a little ahead, in whole texels so that its edges stay put
      at.set(you.x - Math.sin(stage.yaw) * 3.5, 0, you.z - Math.cos(stage.yaw) * 3.5).applyQuaternion(back);
      const texel = REACH / 2048;
      at.setX(Math.round(at.x / texel) * texel).setY(Math.round(at.y / texel) * texel);
      light.target.position.copy(at.applyQuaternion(turned));
      light.position.copy(light.target.position).addScaledVector(toLight, 45);
    },
    dispose() {
      around?.dispose();
      disposeTree(alone);
    },
  };
}
