// The renderer and the camera. What is in the scene comes from building.ts and world.ts.
import * as T from "three";
import { NEAR } from "./camera";
import { angleTo, disposeTree, type Point, type Vec3 } from "./kit";
import { bakeContact, createFinish } from "./light";
import { createJudge } from "./slow";
import { drawTogether } from "./still";
import { disposeSurfaces } from "./surface";

/**
 * What the camera shows: a point, and how many metres round it must stay visible.
 * With a `pitch` it is a set view, and dragging does nothing. `ease` is how fast to get there.
 * With an `eye` the camera is right there and looks at the point, leaning over by `roll`, through a wider lens: for flying.
 */
export type View = { x: number; y: number; z: number; width: number; height: number; pitch?: number; yaw?: number; ease?: number; eye?: Vec3; roll?: number };

export type Stage = ReturnType<typeof createStage>;

// Film: highlights fade out softly and lose their colour (AgX), with some of the contrast and colour put back
T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(
  "vec3 CustomToneMapping( vec3 color ) { return color; }",
  `vec3 CustomToneMapping( vec3 color ) {
    color = pow( AgXToneMapping( color ), vec3( 1.32 ) ) * 1.15;
    return max( vec3( 0.0 ), mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, 1.3 ) );
  }`,
);

const LOW = 0.02; // the flattest and steepest you can look, in radians
const HIGH = 1.1;

const KEEP = "recess-os:slow";
const DAYS = 3; // then it is tried again: perhaps something else kept the computer busy
/** Whether this computer was too slow for everything lately. */
function wasSlow() {
  try {
    return Date.now() - Number(localStorage.getItem(KEEP)) < DAYS * 864e5;
  } catch {
    return false; // no storage
  }
}

export function createStage(host: HTMLElement) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.hasAttribute("data-calm"); // see settings.tsx
  const phone = matchMedia("(pointer: coarse)").matches;
  const slowOne = !phone && wasSlow();
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;touch-action:none";
  // A phone smooths edges almost for free, on a computer `finish` does it. A laptop with two graphics chips should take the good one
  const renderer = new T.WebGLRenderer({ canvas, antialias: phone, powerPreference: "high-performance" });
  host.prepend(canvas);
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // however slow it is: fewer pixels look like blocks
  // What is near is drawn first, so less is painted that something else then covers. What only lies on top, like lamplight on the ground, comes after all of it
  // Phones, and slow computers with their `early` picture, know what is in front without that: there it saves more to change paint less often
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || Number(b.material.depthWrite) - Number(a.material.depthWrite) || (phone || finish?.simple ? a.material.id - b.material.id : 0) || a.z - b.z || a.id - b.id);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = T.CustomToneMapping;
  drawTogether(renderer);
  /** What is the same all over a triangle (`flat`, in person.ts) comes from its first corner. From the last one, as is usual, Windows needs an extra step for each triangle: people took three times as long. */
  const firstCorner = () => {
    const corner = renderer.getContext().getExtension("WEBGL_provoking_vertex");
    corner?.provokingVertexWEBGL(corner.FIRST_VERTEX_CONVENTION_WEBGL);
  };
  firstCorner();

  const room = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);

  const camera = new T.PerspectiveCamera(42, 1, NEAR, 400);
  /** A phone or something like it: fewer blades of grass, no effects. */
  const light = phone || Math.min(innerWidth, innerHeight) < 600 || slowOne;
  const finish = phone ? undefined : createFinish(renderer, camera, light);
  // A slow computer finds out first what is in front, or it would paint walls and cupboards that nobody sees. Phones have their own way for that
  const early = new T.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  function draw() {
    if (finish?.simple) {
      const rest: T.Object3D[] = []; // what you can see through, or moves in its shader
      room.traverseVisible((node) => {
        const { material } = node as Partial<T.Mesh>;
        if (!(material && node.layers.isEnabled(0))) return;
        if (material instanceof T.Material && material.userData.surfaced && !material.userData.bent && !material.alphaTest && !material.transparent && material.side === T.FrontSide) return;
        node.layers.disable(0);
        rest.push(node);
      });
      const { background } = room;
      Object.assign(room, { background: null, overrideMaterial: early });
      renderer.shadowMap.autoUpdate = false;
      renderer.render(room, camera);
      renderer.shadowMap.autoUpdate = true;
      Object.assign(room, { background, overrideMaterial: null });
      for (const node of rest) node.layers.enable(0);
      room.matrixWorldAutoUpdate = renderer.autoClearDepth = false; // nothing has moved since
    }
    renderer.render(room, camera);
    room.matrixWorldAutoUpdate = renderer.autoClearDepth = true;
  }
  // What has enough to do goes without the dark in corners, but never without sharpness
  const judge = finish && !finish.simple ? createJudge(finish.simplify, () => {
    try {
      localStorage.setItem(KEEP, String(Date.now()));
    } catch {} // then it finds out again next time
  }) : undefined;
  let width = 0;
  let height = 0;
  function fit() {
    if (host.clientWidth === width && host.clientHeight === height) return;
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    lens();
  }
  let flying = false;
  function lens() {
    camera.fov = (camera.aspect < 0.8 ? 56 : 42) + (flying ? 18 : 0); // a tall phone sees more up and down, instead of standing far back
    camera.updateProjectionMatrix();
  }

  // Dragging looks round you, the wheel moves closer
  let yaw = 0;
  let pitch = 0.24;
  let zoom = 1;
  let drag: { id: number; x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
  let looked = -9e9; // when you last looked round yourself
  canvas.oncontextmenu = (e) => e.preventDefault();
  canvas.onpointerdown = (e) => {
    if (e.button || drag) return; // one finger looks round, other ones don't count
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw, pitch, moved: false };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const [dx, dy] = [e.clientX - drag.x, e.clientY - drag.y];
    drag.moved ||= Math.hypot(dx, dy) > 6;
    if (!drag.moved || wanted.pitch !== undefined) return;
    looked = performance.now();
    const fast = Number(document.documentElement.dataset.look ?? 1); // settings.tsx
    yaw = drag.yaw - dx * 0.007 * fast;
    pitch = T.MathUtils.clamp(drag.pitch + dy * 0.005 * fast, LOW, HIGH);
  };
  canvas.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return;
    if (!drag.moved) stage.onTap(e.clientX, e.clientY);
    drag = null;
  };
  canvas.onlostpointercapture = (e) => {
    if (drag?.id === e.pointerId) drag = null;
  };
  canvas.onwheel = (e) => {
    zoom = T.MathUtils.clamp(zoom * Math.exp(e.deltaY * 0.001), 0.55, 2.2);
  };

  let wanted: View = { x: 0, y: 1, z: 0, width: 4, height: 5 };
  let settle = 0; // 1 at a set view, then back to 0: how gently the camera turns
  let seen: { x: number; y: number; z: number; away: number; pitch: number; yaw: number } | undefined;
  const cover = { top: 0, side: 0, bottom: 0 }; // pixels that cards hide, eased
  function aim(delta: number) {
    if (flying !== Boolean(wanted.eye)) {
      flying = !flying;
      lens();
    }
    if (wanted.eye) {
      camera.position.set(...wanted.eye);
      camera.lookAt(wanted.x, wanted.y, wanted.z);
      camera.rotateZ(wanted.roll ?? 0);
      camera.clearViewOffset();
      camera.updateMatrixWorld();
      seen = undefined;
      return;
    }
    const half = Math.tan((camera.fov * Math.PI) / 360);
    const quick = calm || !seen ? 1 : 1 - Math.exp(-delta * 7);
    for (const side of ["top", "side", "bottom"] as const) cover[side] += (stage.cover[side] - cover[side]) * quick;
    camera.setViewOffset(width || 1, height || 1, cover.side / 2, (cover.bottom - cover.top) / 2, width || 1, height || 1);
    const [across, down] = [width / Math.max(1, width - Math.abs(cover.side)), height / Math.max(1, height - cover.bottom - cover.top)];
    const fixed = wanted.pitch !== undefined;
    const next = {
      ...wanted,
      away: Math.max((wanted.width * across) / (2 * half * camera.aspect), (wanted.height * down) / (2 * half)) * (fixed ? 1 : zoom),
      pitch: wanted.pitch ?? pitch,
      yaw: fixed ? (wanted.yaw ?? 0) : yaw,
    };
    const k = !seen || calm ? 1 : 1 - Math.exp(-delta * (wanted.ease ?? 9));
    settle = fixed ? 1 : Math.max(0, settle - delta * 1.6);
    const turn = !seen || calm ? 1 : 1 - Math.exp(-delta * T.MathUtils.lerp(24, wanted.ease ?? 9, settle)); // looking round follows your hand
    const from = seen ?? next;
    const mix = (key: "x" | "y" | "z" | "away" | "pitch", by = k) => from[key] + (next[key] - from[key]) * by;
    seen = { x: mix("x"), y: mix("y"), z: mix("z"), away: mix("away"), pitch: mix("pitch", turn), yaw: angleTo(from.yaw, next.yaw, turn) };
    const flat = Math.cos(seen.pitch) * seen.away;
    camera.position.set(seen.x + Math.sin(seen.yaw) * flat, seen.y + Math.sin(seen.pitch) * seen.away, seen.z + Math.cos(seen.yaw) * flat);
    stage.onCamera(delta);
    // Keep the requested orbit direction even when a wall pushes the camera
    // closer than the look-ahead offset. Set views still aim at their subject.
    if (fixed) camera.lookAt(seen.x, seen.y, seen.z);
    else camera.rotation.set(-seen.pitch, seen.yaw, 0, "YXZ");
    camera.updateMatrixWorld();
  }

  const labels = new Set<() => void>();
  const frees: (() => void)[] = [];
  const fixes: (() => void)[] = [];
  const baked = new Map<T.WebGLRenderTarget, T.Scene>();
  const bake = (scene: T.Scene) => pmrem.fromScene(scene, 0.03, 0.1, 100);
  // A phone that shows another app, or a computer with too much to do, starts its graphics anew. three.js sends it everything again, but not what the chip had drawn itself
  canvas.addEventListener("webglcontextrestored", () => {
    firstCorner();
    for (const [target, scene] of baked) {
      const again = bake(scene);
      // Whoever has the old one keeps it: only what it stands for on the chip is new
      for (const [to, from] of [[target, again], [target.texture, again.texture]]) Object.assign(renderer.properties.get(to) as object, renderer.properties.get(from));
    }
    if (unsettle) stage.settle();
    for (const fix of fixes) fix();
  });
  let unsettle: (() => void) | undefined;
  let fresh = true; // there are shaders to make before the next picture
  let held = false; // while they are being made
  let begin = () => {};
  const ready = new Promise<void>((done) => (begin = done));
  const v = new T.Vector3();
  const sight = new T.Ray();
  const stage = {
    /** The scene. */
    room,
    camera,
    renderer,
    /** True when the person asked their device for less motion. */
    calm,
    light,
    /** The same, or it has turned out to be slow. */
    get weak() {
      return light || Boolean(finish?.simple);
    },
    /** Turns a small scene into light for `environment` and `envMap`. Dispose of what you get. */
    bake(scene: T.Scene) {
      const target = bake(scene);
      baked.set(target, scene);
      target.addEventListener("dispose", () => void baked.delete(target));
      return target;
    },
    /** Calls `fix` after the graphics of the device have started anew, for what isn't drawn all the time. */
    onRestore: (fix: () => void) => void fixes.push(fix),
    /** Calls `free` when this stage goes. */
    onDispose: (free: () => void) => void frees.push(free),
    /** When there is something to see. */
    ready,
    /** Say so when you add lights or many things: everything holds still while their shaders are made side by side. One by one they would freeze the page for seconds. */
    prepare: () => void (fresh = true),
    /** Finds out where things stand close to the ground, once all are in place. */
    settle() {
      unsettle?.();
      unsettle = bakeContact(renderer, room, light ? 26 : 48);
    },
    /** How many pixels cards hide at the top, right and bottom: the picture is centred in the rest. */
    cover: { top: 0, side: 0, bottom: 0 },
    /** Something lies over all of it: nothing needs drawing then. */
    hidden: false,
    /** Of the picture, in CSS pixels. */
    get size() {
      return { width, height };
    },
    /** Whether the picture is taller than wide, like on a phone. */
    get tall() {
      return camera.aspect < 0.8;
    },
    /** Which way the camera faces: 0 looks towards -z. */
    get yaw() {
      return yaw;
    },
    set yaw(next: number) {
      yaw = next;
    },
    /** Turns along with you while you walk, unless you just looked round yourself. */
    follow(by: number) {
      if (!drag?.moved && performance.now() - looked > 1500) yaw -= by;
    },
    /** Sets what the camera moves to. */
    look(view: View) {
      wanted = view;
    },
    /** Called every frame before the camera moves. */
    onFrame: (() => {}) as (seconds: number, delta: number) => void,
    /** Constrain the desired position before projection, picking and rendering. */
    onCamera: (() => {}) as (delta: number) => void,
    /** Called every frame once the camera has moved, just before drawing. */
    onView: (() => {}) as () => void,
    /** A tap or click on the scene, in client pixels. */
    onTap: (() => {}) as (x: number, y: number) => void,
    /** Calls back every frame once the camera has moved: the time to place labels. Returns how to stop. */
    onLabels(callback: () => void) {
      labels.add(callback);
      return () => void labels.delete(callback);
    },
    /** Where a point in the scene lands on the host element, in CSS pixels, and whether it is in view. */
    project([x, y, z]: Vec3): Point & { shown: boolean } {
      v.set(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * width, y: ((1 - v.y) / 2) * height, shown: v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 };
    },
    /** From the camera through a client pixel. The next call reuses the same object. */
    ray(clientX: number, clientY: number) {
      const { left, top } = canvas.getBoundingClientRect();
      sight.origin.copy(camera.position);
      sight.direction.set(((clientX - left) / width) * 2 - 1, 1 - ((clientY - top) / height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
      return sight;
    },
    dispose() {
      renderer.setAnimationLoop(null);
      disposeTree(room);
      for (const free of frees) free();
      disposeSurfaces();
      unsettle?.();
      finish?.dispose();
      pmrem.dispose();
      early.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
  const start = performance.now();
  let last = 0;
  renderer.setAnimationLoop(() => {
    const seconds = (performance.now() - start) / 1000;
    const real = seconds - last;
    const delta = Math.min(0.05, real) || 0.001; // a slow frame can't jump through furniture
    judge?.(seconds > 8 && real < 0.5 && !held && !stage.hidden && !document.hidden ? real * 1000 : undefined);
    last = seconds;
    if (held) return;
    fit();
    stage.onFrame(seconds, delta);
    aim(delta);
    stage.onView();
    for (const place of labels) place();
    if (stage.hidden && !fresh) return;
    if (fresh) {
      fresh = false;
      held = true;
      renderer.setRenderTarget(finish?.picture ?? null); // they depend on what is drawn into
      void renderer.compileAsync(room, camera).then(() => {
        held = false;
        begin();
      });
      renderer.setRenderTarget(null);
    } else if (finish) finish.render(draw);
    else draw();
  });
  return stage;
}
