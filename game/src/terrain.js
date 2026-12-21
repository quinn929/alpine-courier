// The mountain: an analytic height field (so the physics, the trees and the strip all agree on
// where the ground is), shaded per vertex into snow, bare rock, pine and meadow, with a glacier
// lake in the gorge, instanced pines on the lower slopes, and the ridge updraft bands that give a
// slow aircraft free height.

import * as THREE from 'three';
import { COLORS, RUNWAY, WORLD } from './config.js';
import { clamp, fbm2, hash2, lerp, mulberry32, ridged2, smoothstep } from './rng.js';

/** The ground height at (x, z) in metres. Pure: the same answer for the mesh, the physics and shots. */
export function terrainHeight(x, z) {
  const broad = fbm2(x * 0.00039 + 11.2, z * 0.00039 - 4.7, 5, 2.06, 0.5, 11);
  const crest = ridged2(x * 0.00092 + 7.3, z * 0.00092 - 2.1, 4, 23);
  const scree = fbm2(x * 0.0041, z * 0.0041, 3, 2.13, 0.5, 37);
  let h = 470 + 1080 * Math.pow(broad, 1.55) + 690 * Math.pow(crest, 2.35) + 52 * (scree - 0.5);

  for (const peak of PEAKS) {
    const d = Math.hypot(x - peak.x, z - peak.z);
    h += peak.height * Math.exp(-Math.pow(d / peak.radius, 2) * 1.35);
  }

  // The gorge: a wide, deep trough with its own shoulders, carrying the river south.
  const riverDistance = distanceToRiver(x, z);
  h -= 430 * Math.exp(-Math.pow(riverDistance / 640, 2));
  h += 70 * Math.exp(-Math.pow((riverDistance - 900) / 520, 2));

  // The lake basin: flat water with a soft shoreline shelf.
  const lakeDistance = Math.hypot(x - LAKE.x, z - LAKE.z);
  if (lakeDistance < LAKE.radius * 1.5) {
    const basin = smoothstep(LAKE.radius * 1.5, LAKE.radius * 0.72, lakeDistance);
    h = lerp(h, LAKE.level - 26, basin);
  }

  // Kessel Pass strip: level the shoulder into a plateau, then ease back into the mountain.
  const ex = (x - RUNWAY.center.x) / 1080;
  const ez = (z - RUNWAY.center.z) / 1220;
  const plateau = Math.hypot(ex, ez);
  const flatten = smoothstep(1.0 + RUNWAY.blendRadius / 1080, 0.62, plateau);
  h = lerp(h, RUNWAY.elevation, flatten);

  // A last metre of roughness so the strip itself is not a billiard table.
  const detail = fbm2(x * 0.013, z * 0.013, 2, 2.2, 0.5, 91) - 0.5;
  return h + detail * 2.2 * (1 - flatten * 0.95);
}

/** Distance from (x, z) to the strip's centreline, and how far along it that point lies. */
export function runwayFrame(x, z) {
  const dx = x - RUNWAY.center.x;
  const dz = z - RUNWAY.center.z;
  // Runway 18 points along +Z; "along" is measured from the 36 threshold to the 18 threshold.
  return { across: dx, along: dz, length: Math.abs(dz), lateral: Math.abs(dx) };
}

export function isOnRunway(x, z, margin = 0) {
  const dx = Math.abs(x - RUNWAY.center.x);
  const dz = Math.abs(z - RUNWAY.center.z);
  return dx <= RUNWAY.width / 2 + margin && dz <= RUNWAY.length / 2;
}

function distanceToSegment(x, z, a, b) {
  const vx = b.x - a.x;
  const vz = b.z - a.z;
  const wx = x - a.x;
  const wz = z - a.z;
  const len2 = vx * vx + vz * vz;
  const t = len2 === 0 ? 0 : clamp((wx * vx + wz * vz) / len2, 0, 1);
  const px = a.x + vx * t;
  const pz = a.z + vz * t;
  return { distance: Math.hypot(x - px, z - pz), t };
}

function distanceToRiver(x, z) {
  let best = Infinity;
  for (let i = 0; i < RIVER.length - 1; i += 1) {
    best = Math.min(best, distanceToSegment(x, z, RIVER[i], RIVER[i + 1]).distance);
  }
  return best;
}

/** A finite-difference gradient, for tree placement and the snow/rock split. */
export function terrainSlope(x, z) {
  const e = 12;
  const dx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const dz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}

/** The lift (m/s²) a wing feels from the ridge bands at (x, z, altitude). */
export function updraftAt(x, z, y) {
  let lift = 0;
  let name = null;
  const ground = terrainHeight(x, z);
  const above = y - ground;
  if (above < 0 || above > 900) return { lift: 0, name: null };
  const fade = smoothstep(0, 55, above) * smoothstep(900, 420, above);
  for (const band of RIDGE_BANDS) {
    const { distance } = distanceToSegment(x, z, band.a, band.b);
    const strength = Math.exp(-Math.pow(distance / band.width, 2));
    if (strength > 0.16) {
      lift += band.lift * strength * fade;
      if (!name || strength > 0.6) name = band.name;
    }
  }
  return { lift, name: lift > 1.4 ? name : null };
}

/** Terrain colour at a vertex: snow above the line, rock on steep faces, pines below the tree line. */
function groundColor(x, z, h, slope, out) {
  const grain = fbm2(x * 0.006, z * 0.006, 2, 2.2, 0.5, 71);
  const snowLine = WORLD.snowLine + (grain - 0.5) * 190;
  const steep = clamp((slope - 0.42) / 0.5, 0, 1);
  const snow = smoothstep(snowLine - 90, snowLine + 120, h) * (1 - steep * 0.9);
  const forest =
    smoothstep(WORLD.treeLine + 90, WORLD.treeLine - 210, h) * (1 - steep) * smoothstep(0.6, 1.4, grain + 0.35);
  const meadow = 1 - forest - snow;

  const rock = new THREE.Color(COLORS.rock);
  const rockDark = new THREE.Color(COLORS.rockDark);
  const snowColor = new THREE.Color(COLORS.snow);
  const snowShade = new THREE.Color(COLORS.snowShade);
  const pine = new THREE.Color(COLORS.pine);
  const meadowColor = new THREE.Color(COLORS.meadow);

  const rockMix = rock.clone().lerp(rockDark, clamp(slope * 1.1, 0, 1) * 0.7);
  const snowMix = snowColor.clone().lerp(snowShade, clamp(slope * 1.6, 0, 1) * 0.55);
  const base = rockMix.clone().lerp(meadowColor, clamp(meadow, 0, 1) * 0.85);
  base.lerp(pine, clamp(forest, 0, 1) * 0.9);
  base.lerp(snowMix, clamp(snow + steep * smoothstep(snowLine, snowLine + 500, h) * 0.35, 0, 1));
  // A breath of warm light on the faces that look down the valley, cool in the shade.
  const warm = 0.5 + 0.5 * Math.sin(Math.atan2(z - RUNWAY.center.z, x - RUNWAY.center.x));
  base.offsetHSL(0.005, 0, (warm - 0.5) * 0.05);
  out[0] = base.r;
  out[1] = base.g;
  out[2] = base.b;
}

function buildHeightMesh() {
  const { size, segments } = WORLD;
  const half = size / 2;
  const count = segments + 1;
  const positions = new Float32Array(count * count * 3);
  const colors = new Float32Array(count * count * 3);
  const uvs = new Float32Array(count * count * 2);
  const color = [0, 0, 0];
  let p = 0;
  let c = 0;
  let t = 0;
  for (let iz = 0; iz < count; iz += 1) {
    const z = -half + (iz / segments) * size;
    for (let ix = 0; ix < count; ix += 1) {
      const x = -half + (ix / segments) * size;
      const h = terrainHeight(x, z);
      const slope = terrainSlope(x, z);
      positions[p] = x;
      positions[p + 1] = h;
      positions[p + 2] = z;
      p += 3;
      groundColor(x, z, h, slope, color);
      colors[c] = color[0];
      colors[c + 1] = color[1];
      colors[c + 2] = color[2];
      c += 3;
      uvs[t] = ix / segments;
      uvs[t + 1] = iz / segments;
      t += 2;
    }
  }

  const indices = new Uint32Array(segments * segments * 6);
  let i = 0;
  for (let iz = 0; iz < segments; iz += 1) {
    for (let ix = 0; ix < segments; ix += 1) {
      const a = iz * count + ix;
      const b = a + 1;
      const d = a + count;
      const e = d + 1;
      indices[i] = a;
      indices[i + 1] = d;
      indices[i + 2] = b;
      indices[i + 3] = b;
      indices[i + 4] = d;
      indices[i + 5] = e;
      i += 6;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Mountain';
  return mesh;
}

function buildLake() {
  const group = new THREE.Group();
  group.name = 'GlacierLake';
  const water = new THREE.Mesh(
    new THREE.CircleGeometry(LAKE.radius * 1.06, 64),
    new THREE.MeshPhongMaterial({
      color: COLORS.water,
      specular: '#cfefff',
      shininess: 140,
      transparent: true,
      opacity: 0.94,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(LAKE.x, LAKE.level, LAKE.z);
  group.add(water);

  // A pale shelf of ice around the shore, so the water reads as a glacier's melt, not a pond.
  const shore = new THREE.Mesh(
    new THREE.RingGeometry(LAKE.radius * 1.02, LAKE.radius * 1.34, 64),
    new THREE.MeshLambertMaterial({ color: '#cfe3e4', transparent: true, opacity: 0.7 }),
  );
  shore.rotation.x = -Math.PI / 2;
  shore.position.set(LAKE.x, LAKE.level + 1.2, LAKE.z);
  group.add(shore);

  const glint = new THREE.Mesh(
    new THREE.RingGeometry(LAKE.radius * 0.2, LAKE.radius * 0.95, 48, 1),
    new THREE.MeshBasicMaterial({
      color: '#ffd9a3',
      transparent: true,
      opacity: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  glint.rotation.x = -Math.PI / 2;
  glint.position.set(LAKE.x, LAKE.level + 0.8, LAKE.z);
  group.add(glint);
  return group;
}

function buildPines() {
  const rand = mulberry32(7717);
  const treeCount = 900;
  const trunks = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.5, 0.7, 1, 5),
    new THREE.MeshLambertMaterial({ color: '#3a2e26' }),
    treeCount,
  );
  const crowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 6),
    new THREE.MeshLambertMaterial({ color: COLORS.pine }),
    treeCount,
  );
  const snowCrowns = new THREE.InstancedMesh(
    new THREE.ConeGeometry(1, 1, 6),
    new THREE.MeshLambertMaterial({ color: COLORS.pineSnow, transparent: true, opacity: 0.5 }),
    treeCount,
  );
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let placed = 0;
  let attempts = 0;
  while (placed < treeCount && attempts < treeCount * 22) {
    attempts += 1;
    const angle = rand() * Math.PI * 2;
    const radius = 900 + Math.sqrt(rand()) * 3700;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius * 0.95;
    if (Math.abs(x) < 190 && Math.abs(z) < 720) continue;
    if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.radius * 1.25) continue;
    const h = terrainHeight(x, z);
    if (h > WORLD.treeLine - 40 || h < LAKE.level + 20) continue;
    if (terrainSlope(x, z) > 0.62) continue;
    const height = 13 + rand() * 15;
    const width = height * (0.26 + rand() * 0.08);
    quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI);
    position.set(x, h + height * 0.36, z);
    scale.set(width * 0.16, height * 0.72, width * 0.16);
    matrix.compose(position, quaternion, scale);
    trunks.setMatrixAt(placed, matrix);
    position.set(x, h + height * 0.62, z);
    scale.set(width, height * 0.66, width);
    matrix.compose(position, quaternion, scale);
    crowns.setMatrixAt(placed, matrix);
    position.set(x, h + height * 0.92, z);
    scale.set(width * 0.72, height * 0.34, width * 0.72);
    matrix.compose(position, quaternion, scale);
    snowCrowns.setMatrixAt(placed, matrix);
    placed += 1;
  }
  trunks.count = placed;
  crowns.count = placed;
  snowCrowns.count = placed;
  const group = new THREE.Group();
  group.name = 'PineForest';
  group.add(trunks, crowns, snowCrowns);
  return group;
}

function buildBoulders() {
  const rand = mulberry32(3313);
  const count = 180;
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: '#6a6459', flatShading: true }),
    count,
  );
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const position = new THREE.Vector3();
  const scale = new THREE.Vector3();
  let placed = 0;
  let attempts = 0;
  while (placed < count && attempts < count * 30) {
    attempts += 1;
    const angle = rand() * Math.PI * 2;
    const radius = 560 + Math.sqrt(rand()) * 3200;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    if (isOnRunway(x, z, 120)) continue;
    const h = terrainHeight(x, z);
    if (h > WORLD.snowLine + 420) continue;
    const size = 5 + rand() * 13;
    position.set(x, h + size * 0.2, z);
    scale.set(size, size * (0.5 + rand() * 0.5), size);
    quaternion.setFromEuler(new THREE.Euler(rand(), rand() * Math.PI, rand() * 0.3));
    matrix.compose(position, quaternion, scale);
    rocks.setMatrixAt(placed, matrix);
    placed += 1;
  }
  rocks.count = placed;
  rocks.name = 'Boulders';
  return rocks;
}

/** Build the whole mountain into `scene` and hand back the questions the rest of the game asks it. */
export function buildTerrain(scene) {
  const group = new THREE.Group();
  group.name = 'MountainRange';
  const mesh = buildHeightMesh();
  const lake = buildLake();
  const pines = buildPines();
  const boulders = buildBoulders();
  group.add(mesh, lake, pines, boulders);
  scene.add(group);
  return { group, mesh, lake, heightAt: terrainHeight, slopeAt: terrainSlope, updraftAt };
}

/** A point on the strip: t = 0 at the 36 threshold (north), 1 at the 18 threshold (south). */
export function runwayPoint(t, lateral = 0) {
  return {
    x: RUNWAY.center.x + lateral,
    y: RUNWAY.elevation,
    z: RUNWAY.center.z + (t - 0.5) * RUNWAY.length,
  };
}

/** Ground height with the strip's paved surface taken into account. */
export function groundAt(x, z) {
  if (isOnRunway(x, z, 4)) return RUNWAY.elevation;
  return terrainHeight(x, z);
}

/** The clearance a ring wants above the ground under it. */
export function clearOfGround(x, z, clearance) {
  return terrainHeight(x, z) + clearance;
}

export { distanceToSegment, hash2 };


// The named peaks around Kessel Pass. Each is a soft cone added to the ridge field, so the range
// has landmarks a pilot can steer by instead of an even carpet of noise.
export const PEAKS = [
  { name: 'Weisshorn', x: 2050, z: -3250, radius: 2350, height: 1180 },
  { name: 'Kessel Nadel', x: -2900, z: -1900, radius: 1950, height: 1010 },
  { name: 'Silberkamm', x: 3300, z: 900, radius: 2500, height: 990 },
  { name: 'Hochwacht', x: -1900, z: 3100, radius: 2150, height: 930 },
  { name: 'Firnkar', x: 700, z: 4100, radius: 1900, height: 1050 },
  { name: 'Grauhorn', x: -3900, z: 400, radius: 2200, height: 880 },
  { name: 'Kessel Horn', x: 780, z: 3060, radius: 1150, height: 820 },
];

// The gorge the glacier drains down, west of the strip: a polyline the ground is carved along.
const RIVER = [
  { x: -1500, z: -3400 },
  { x: -1780, z: -2100 },
  { x: -2120, z: -900 },
  { x: -2050, z: 500 },
  { x: -1760, z: 2000 },
  { x: -1280, z: 3400 },
];

export const LAKE = { x: -2160, z: -700, radius: 760, level: WORLD.lakeLevel };

// Three ridge bands lift a slow aircraft: their crest lines are where the wind is forced up.
export const RIDGE_BANDS = [
  { a: { x: -1250, z: -2620 }, b: { x: 950, z: -2380 }, width: 300, lift: 7.2, name: 'NORTH RIDGE' },
  { a: { x: 1420, z: -1380 }, b: { x: 2560, z: 340 }, width: 340, lift: 7.8, name: 'SILBER RIDGE' },
  { a: { x: -1620, z: 1180 }, b: { x: -520, z: 2650 }, width: 300, lift: 6.6, name: 'WEST RIDGE' },
];
