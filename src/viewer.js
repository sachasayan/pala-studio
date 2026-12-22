import * as T from "three/webgpu";
import {
  attribute,
  varying,
  fwidth,
  smoothstep,
  min,
  mix,
  vec3,
  vec2,
  uniform,
  positionWorld,
  texture,
} from "three/tsl";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { noise, createMachinery } from "./shader.js";
import data from "./packed.json";
const $ = (id) => document.getElementById(id),
  V = T.Vector3;
const renderer = new T.WebGPURenderer({
  canvas: document.querySelector("canvas"),
  antialias: true,
});
await renderer.init();
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(31, 1, 0.035, 240);
scene.background = new T.Color(0x151719);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.105;
controls.maxPolarAngle = Math.PI * 0.495;
controls.minDistance = 1.25;
controls.maxDistance = 100;
controls.autoRotateSpeed = 0.68;
controls.zoomToCursor = true;
const buf = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const t = new T.DataTexture(buf(data.noise), 256, 256, T.RGBAFormat);
t.wrapS = t.wrapT = T.RepeatWrapping;
t.magFilter = T.LinearFilter;
t.minFilter = T.LinearMipmapLinearFilter;
t.generateMipmaps = true;
t.needsUpdate = true;
noise(t);
const center = new V(1.04, 1.6, 0).applyAxisAngle(new V(0, 1, 0), -0.39);
async function unpack({ hdr, body, floor, shadow }) {
  const raw = new Uint8Array(
    await new Response(
      new Blob([buf(hdr)])
        .stream()
        .pipeThrough(new DecompressionStream("deflate")),
    ).arrayBuffer(),
  );
  const a = new Uint16Array(raw.length);
  for (let i = 0; i < raw.length; i += 4) {
    const k = Math.pow(2, raw[i + 3] - 16) / 255;
    for (let j = 0; j < 3; j++)
      a[i + j] = T.DataUtils.toHalfFloat(raw[i + j] * k);
    a[i + 3] = 15360;
  }
  const map = new T.DataTexture(a, 1024, 512, T.RGBAFormat, T.HalfFloatType);
  map.mapping = T.EquirectangularReflectionMapping;
  map.colorSpace = T.LinearSRGBColorSpace;
  map.minFilter = map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  const load = async (str) => {
    const m = await new T.TextureLoader().loadAsync(
      "data:image/png;base64," + str,
    );
    m.flipY = false;
    m.generateMipmaps = false;
    m.minFilter = T.LinearFilter;
    return m;
  };
  return {
    map,
    body: await load(body),
    floor: await load(floor),
    shadow: await load(shadow),
  };
}
const lights = await Promise.all(data.lights.map(unpack));
const shared = {
  uWet: uniform(0),
  gain: uniform(1),
  power: uniform(1),
  map: lights[0].body,
};

let wires = [],
  solids = [];
for (const [i, p] of data.parts.entries()) {
  let geo = new T.BufferGeometry();
  for (const [k, [sz, d]] of Object.entries(p.attributes))
    geo.setAttribute(
      k,
      new T.BufferAttribute(new Float32Array(buf(d).buffer), sz),
    );
  geo.setIndex(new T.BufferAttribute(new Uint16Array(buf(p.index).buffer), 1));
  if (!i) {
    geo = geo.toNonIndexed();
    geo.setAttribute(
      "bakeUV",
      new T.BufferAttribute(new Float32Array(buf(data.uv).buffer), 2),
    );
  }
  const material =
    i === 0
      ? createMachinery(shared)
      : i === 1
        ? new T.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.26,
            metalness: 0.35,
          })
        : new T.MeshPhysicalMaterial({
            color: 0x436475,
            roughness: 0.115,
            transparent: true,
            opacity: 0.126,
            depthWrite: false,
            side: T.DoubleSide,
            clearcoat: 0.7,
          });
  const mesh = new T.Mesh(geo, material);
  mesh.castShadow = i !== 2;
  mesh.receiveShadow = true;
  scene.add(mesh);
  solids.push(mesh);
  const g = i ? geo.toNonIndexed() : geo.clone(),
    bar = new Float32Array(g.attributes.position.count * 3);
  for (let j = 0; j < bar.length / 3; j++) bar[3 * j + (j % 3)] = 1;
  g.setAttribute("bary", new T.BufferAttribute(bar, 3));
  const bc = varying(attribute("bary", "vec3")),
    fw = fwidth(bc),
    d = smoothstep(fw.mul(0.24), fw.mul(1.16), bc),
    lines = min(d.x, min(d.y, d.z));
  const color =
    i === 0
      ? varying(attribute("aExtra", "vec4"))
          .w.lessThan(0.5)
          .select(vec3(1, 0.55, 0.115), vec3(0.5, 0.76, 0.91))
      : vec3(0.5, 0.76, 0.91);
  const wm = new T.MeshBasicNodeMaterial();
  wm.colorNode = mix(color, vec3(0.006, 0.012, 0.018), lines);
  wm.toneMapped = false;
  const wire = new T.Mesh(g, wm);
  wire.visible = false;
  scene.add(wire);
  wires.push(wire);
}
const xz = positionWorld.xz,
  dist = xz.length();
const sun = new T.DirectionalLight(0xffedd4, 3.05);
sun.position.set(3, 10, 9);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, {
  left: -6,
  right: 6,
  bottom: -6,
  top: 6,
  near: 0.1,
  far: 35,
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = 0.008;
sun.shadow.bias = -0.00009;
sun.shadow.radius = 5;
const rim = new T.DirectionalLight(0xd2e5ff, 2.35);
rim.position.set(-5, 6, -8);
const fill = new T.DirectionalLight(0xfffaf1, 0.9);
fill.position.set(7, 3, -2);
scene.add(sun, rim, fill);
let dirty = true,
  angle = 37;
const mat = new T.MeshBasicNodeMaterial({
  transparent: true,
  depthWrite: false,
});
const base = uniform(new T.Color(0.125, 0.135, 0.15)),
  outside = uniform(0),
  baked = texture(lights[0].floor, xz.div(18).add(0.5));
const rad = smoothstep(4, 19, dist),
  soft = smoothstep(6.3, 8.6, dist);
const irr = baked.rgb.mul(baked.rgb).mul(2.5);
const softKey = texture(lights[0].shadow, xz.div(18).add(0.5));
const energy = uniform(new T.Color(1, 0.94, 0.82));
const shadeFactor = mix(softKey.r.mul(softKey.r), 1, soft);
const groundLit = energy
  .mul(shadeFactor)
  .add(mix(irr, vec3(0.4), soft).mul(shared.power));
mat.colorNode = base
  .mul(groundLit)
  .mul(mix(1, rad.mul(0.98).oneMinus(), outside.oneMinus()));
mat.opacityNode = mix(
  smoothstep(8, 20, dist),
  smoothstep(7.35, 15, dist),
  outside,
).oneMinus();
const floor = new T.Mesh(new T.PlaneGeometry(350, 350), mat);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.01;
scene.add(floor);
floor.receiveShadow = true;
floor.renderOrder = -5;
const rigs = [
  [
    [3, 10, 9],
    0xffedd4,
    3.05,
    [0.069, 0.074, 0.086],
    0.115,
    1.04,
    2.4,
    0.91,
    14,
  ],
  [[-7, 8, 4], 0xfff8e9, 3.45, [0.39, 0.36, 0.33], 0.27, 0.86, 2.5, 0.88, 3],
];
let place = 0;
function apply() {
  const [pos, col, power, ground, ibl, weight, gain, ev, radius] = rigs[place],
    studio = place === 0;
  shared.power.value = weight;
  shared.gain.value = gain;
  solids[0].material.baked.value = lights[place].body;
  baked.value = lights[place].floor;
  softKey.value = lights[place].shadow;
  energy.value.setRGB(
    ...[
      [0.74, 0.69, 0.61],
      [0.47, 0.45, 0.41],
    ][place],
  );
  base.value.setRGB(...ground);
  outside.value = studio ? 0 : 1;
  scene.environment = lights[place].map;
  scene.environmentIntensity = ibl;
  scene.background = studio ? new T.Color(0x151719) : lights[place].map;
  scene.backgroundBlurriness = 0.021;
  scene.backgroundIntensity = [1, 0.71][place];
  renderer.toneMappingExposure = ev;
  sun.position.set(...pos);
  sun.color.setHex(col);
  sun.intensity = power;
  rim.intensity = studio ? 1.93 : 0;
  fill.intensity = studio ? 0.28 : 0;
  sun.shadow.radius = radius;

  document
    .querySelectorAll("[data-i]")
    .forEach((b) =>
      b.setAttribute("aria-pressed", Number(b.dataset.i) === place),
    );
  dirty = true;
}
document.querySelectorAll("[data-i]").forEach(
  (b) =>
    (b.onclick = () => {
      place = Number(b.dataset.i);
      apply();
    }),
);
apply();

function spin(v) {
  controls.autoRotate = v;
  $("spin").setAttribute("aria-pressed", v);
  dirty = true;
}
function preset(a) {
  angle = a;
  spin(false);
  controls.enableDamping = false;
  controls.update();
  controls.reset();
  controls.enableDamping = true;
  controls.target.copy(center);
  const d =
    Math.max(17.8, 22.5 / camera.aspect) * (innerWidth < 740 ? 1.12 : 1);
  camera.position
    .copy(center)
    .add(
      new V().setFromSphericalCoords(
        d,
        Math.PI * 0.403,
        (a * Math.PI) / 180 - 0.39,
      ),
    );
  controls.update();
  dirty = true;
}
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  preset(angle);
}
function mode(v) {
  solids.forEach((m) => (m.visible = !v));
  wires.forEach((m) => (m.visible = v));
  $("lit").setAttribute("aria-pressed", !v);
  $("wire").setAttribute("aria-pressed", v);
  dirty = true;
}
$("lit").onclick = () => mode(false);
$("wire").onclick = () => mode(true);
$("spin").onclick = () => spin(!controls.autoRotate);
$("rear").onclick = () => preset(-48);
$("reset").onclick = () => preset(37);
const hide = () => document.body.classList.toggle("hidden");
$("hide").onclick = $("show").onclick = hide;
window.onkeydown = (e) => {
  if (e.key.toLowerCase() === "h") hide();
  if (e.key.toLowerCase() === "w") mode(!wires[0].visible);
  if (e.key === "Escape") document.body.classList.remove("hidden");
};
controls.addEventListener("change", () => (dirty = true));
controls.addEventListener("start", () => spin(false));
window.onresize = resize;
resize();
let last = 0;
function animate(t) {
  controls.update(Math.min(0.05, (t - last) / 1000));
  last = t;
  if (dirty) {
    renderer.render(scene, camera);
    dirty = false;
    $("loading").textContent = "";
  }
  requestAnimationFrame(animate);
}
animate(0);
