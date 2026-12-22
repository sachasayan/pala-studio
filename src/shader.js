import { MeshStandardNodeMaterial } from "three/webgpu";
import {
  length,
  positionView,
  abs,
  attribute,
  clamp,
  dot,
  float,
  fract,
  fwidth,
  max,
  min,
  mix,
  normalMap,
  normalize,
  normalViewGeometry,
  normalWorldGeometry,
  positionWorld,
  select,
  sin,
  smoothstep,
  texture,
  uv,
  varying,
  vec2,
  vec3,
  vertexColor,
} from "three/tsl";
const TEX = {};
export function noise(t) {
  TEX.noise = t;
}
function toolNormal(height, face = normalViewGeometry, limit = 3.2) {
  const dx = positionView.dFdx(),
    dy = positionView.dFdy();
  const x = dy.cross(face),
    y = face.cross(dx);
  const det = dot(dx, x);
  const gradient = x
    .mul(height.dFdx())
    .add(y.mul(height.dFdy()))
    .mul(det.sign());
  return normalize(
    face.sub(
      gradient.div(max(abs(det), length(gradient).mul(limit).add(1e-9))),
    ),
  );
}
export function createMachinery(shared, { weathered = true } = {}) {
  const mat = new MeshStandardNodeMaterial({ envMapIntensity: 0.96 });
  mat.name = "tsl-industrial-equipment";
  const part = varying(attribute("aExtra", "vec4"));
  const local = positionWorld;
  const height = local.y;
  const paint = part.w.lessThan(0.5);
  const scoop = part.w.greaterThan(5.5);
  const iron = abs(part.w.sub(1)).lessThan(0.5).or(scoop);
  const rubber = abs(part.w.sub(3)).lessThan(0.5);
  const chrome = abs(part.w.sub(4)).lessThan(0.5);
  const edge = abs(part.w.sub(5)).lessThan(0.5);
  const quay = part.y.lessThan(10);
  const up = smoothstep(0.1, 0.86, normalWorldGeometry.y);
  const toe = smoothstep(0.08, 1.06, height).oneMinus();
  const spray = smoothstep(0.48, 2.37, height).oneMinus();
  const horizontal = dot(positionWorld.add(part.xyz).xz, vec2(0.85, -0.73));
  const flowUV = select(
    scoop,
    uv().mul(0.213),
    vec2(horizontal, height).mul(vec2(0.92, 0.14)),
  );
  const flow = texture(TEX.noise, flowUV);
  // Warp the scoop's contact paths with the existing coarse flow field.
  // Select coordinates before sampling so the whole batch still uses three reads.
  const curl = uv().add(flow.gb.mul(0.16));
  // A steeper projection keeps chips from smearing diagonally across
  // the loader's near-vertical rear grille and counterweight.
  const loader = uv().x.lessThan(0.99).or(scoop);
  const slope = select(loader, vec2(0.96, -0.72), vec2(0.58, -1.17));
  const chipUV = select(
    scoop,
    curl,
    positionWorld.add(part.xyz).xz.add(height.mul(slope)),
  );
  const gritUV = select(
    scoop,
    curl.yx.mul(vec2(1.13, 0.73)),
    local.xz.add(height.mul(vec2(-0.69, 0.84))),
  );
  const chip = texture(TEX.noise, chipUV.mul(2.37));
  const grit = texture(TEX.noise, gritUV.mul(6.17));
  const streaks = smoothstep(
    0.48,
    0.75,
    flow.g.mul(0.64).add(flow.a.mul(0.36)),
  );
  const drag = grit.g.mul(0.58).add(chip.b.mul(0.42));
  const rub = smoothstep(0.06, 0.59, height.add(chip.r.mul(0.21))).oneMinus();
  // Freshly rubbed faces retain little dust. Fade polished metal back
  // into the more heavily oxidised roots of the same fittings.
  const polish = smoothstep(0.08, 0.55, uv().x).oneMinus();
  const scratch = weathered
    ? edge.select(rub.mul(0.38).add(drag.mul(0.38)).add(0.22).mul(polish), 0)
    : float(0);
  const abrasion = spray
    .mul(0.069)
    .add(up.mul(0.035))
    .add(select(quay, 0.033, 0));
  const pitting = chip.r.mul(0.43).add(chip.a.mul(0.26)).add(grit.g.mul(0.31));
  // The clean preview compiles without the weathering terms. The game
  // uses fixed exposure weights on the scoop and vertex masks elsewhere.
  const retention = weathered ? select(scoop, 0.74, uv().x) : float(0);
  // Moving stone scours the lower curl and leaves rust higher up.
  const shellWear = smoothstep(0.15, 1.23, height).mul(0.46).add(0.14);
  const wear = weathered ? select(scoop, shellWear, uv().y) : float(0);
  // Damp patches cluster under the frame. Other machines carry neutral
  // (1,1) masks and keep their original pitting and colour.
  const lower = select(loader, spray, 0);
  const patches = flow.g.sub(0.5).mul(lower);
  const bloom = patches.mul(0.54).add(lower.mul(0.064));
  const broken = smoothstep(0.581, 0.72, pitting.add(abrasion).add(bloom)).mul(
    wear,
  );
  const corroded = clamp(
    flow.r.mul(0.52).add(chip.g.mul(0.48)).add(bloom.mul(1.48)),
    0,
    1,
  );
  const oxide = mix(
    vec3(0.079, 0.028, 0.012),
    vec3(0.38, 0.127, 0.028),
    corroded,
  ).mul(vec3(0.79, 0.31, 0.08).mul(lower).add(1));
  const steel = mix(vec3(0.18, 0.17, 0.165), vec3(0.42, 0.419, 0.41), grit.r);
  const exposed = mix(steel, oxide, smoothstep(0.31, 0.62, corroded));
  const base = vertexColor().rgb;
  const painted = base.mul(select(paint, vec3(0.816, 0.804, 0.86), vec3(1)));
  const chalk = mix(
    painted,
    vec3(0.65, 0.577, 0.429),
    select(paint, up.mul(0.23).add(flow.g.mul(0.145)).mul(retention), 0),
  );
  const aged = mix(chalk, exposed, select(rubber.or(chrome), 0, broken));
  const settled = smoothstep(
    0.35,
    0.72,
    chip.g.mul(0.29).add(flow.r.mul(0.47)).add(grit.a.mul(0.24)),
  );
  // Talc-white powder collects on steps, engine covers and tread blocks.
  // Keep the running faces of the rams polished and the port cranes salty.
  const loading = up
    .mul(0.47)
    .add(spray.mul(0.235))
    .add(toe.mul(0.39))
    .add(select(rubber, 0.11, 0.065))
    .mul(settled.mul(0.62).add(0.43));
  const salt = up
    .mul(0.198)
    .add(spray.mul(0.158))
    .add(toe.mul(0.39))
    .mul(settled.mul(0.81).add(0.23));
  const dust = select(quay, salt.mul(0.32), min(loading.mul(1.21), 0.87))
    .mul(select(chrome, 0.045, 1))
    .mul(retention);
  const drip = streaks
    .mul(up.oneMinus())
    .mul(select(chrome, 0.073, 0.33))
    .mul(wear);
  const fines = select(
    quay,
    vec3(0.424, 0.365, 0.288),
    vec3(0.524, 0.488, 0.432).mul(grit.g.mul(0.36).add(0.82)),
  );
  const patina = select(quay, fines, fines.mul(mix(0.62, 1, up)));
  const pigment = mix(aged.mul(drip.oneMinus()), patina, dust);
  const protectedSurface = retention.lessThan(0.001);
  const wet = select(protectedSurface, 0, shared.uWet);
  mat.colorNode = mix(pigment, steel.mul(1.48), scratch).mul(
    wet.mul(0.24).oneMinus(),
  );
  const coated = mix(0.055, 0.56, broken);
  const metal = select(
    rubber,
    0,
    select(
      paint,
      coated,
      select(
        iron,
        0.44,
        select(chrome, select(protectedSurface, 0.79, 0.91), 0.69),
      ),
    ),
  );
  mat.metalnessNode = mix(metal, 0.89, scratch).mul(dust.oneMinus());
  // Spread the broad highlight across sun-facing enamel without bleaching it.
  const enamel = retention.oneMinus().mul(up).mul(0.33).add(0.416);
  const gloss = select(
    chrome,
    select(protectedSurface, 0.14, 0.18),
    select(paint, enamel, select(rubber, 0.87, select(iron, 0.61, 0.36))),
  );
  mat.roughnessNode = clamp(
    mix(gloss, 0.26, scratch)
      .add(grit.a.sub(0.5).mul(0.17))
      .add(dust.mul(0.36))
      .add(broken.mul(0.113))
      .sub(wet.mul(0.154)),
    0.14,
    0.96,
  );
  const relief = broken
    .mul(0.00105)
    .negate()
    .add(grit.b.mul(0.00093))
    .add(scratch.mul(0.0012));
  mat.normalNode = toolNormal(relief.mul(select(chrome, 0.093, 1)));
  const lm = texture(shared.map, varying(attribute("bakeUV", "vec2")));
  const b = lm.rgb.mul(lm.rgb).mul(2.5);
  const ao = clamp(b.g.mul(shared.gain).mul(1.65).add(0.18), 0.12, 1);
  mat.aoNode = ao;
  mat.baked = lm;
  mat.emissiveNode = mat.colorNode.mul(b.mul(shared.power));
  return mat;
}
