// The five sorties and everything they put in the air: the route of glowing gates, the rescue camp
// with its drop target, the crimson rival that races the ridge, the flight-director beads and the
// gate-passing test. The routes are tables, so a gate can be moved without touching the physics.

import * as THREE from 'three';
import { COLORS, RUNWAY, SORTIES } from './config.js';
import { mulberry32 } from './rng.js';
import { glowTexture } from './airstrip.js';
import { terrainHeight } from './terrain.js';

/** Lay out one sortie: a runway start, the gates and the approach gate. Pure, no meshes. */
export function describeSortie(index) {
  const def = SORTIES[index] ?? SORTIES[0];
  const route = ROUTES[def.id] ?? ROUTES['pass-run'];
  const points = route.map((point) => new THREE.Vector3(point.x, terrainHeight(point.x, point.z) + point.up, point.z));

  const gates = points.map((position, i) => {
    const next = points[i + 1] ?? new THREE.Vector3(APPROACH.x, position.y, APPROACH.z);
    return { position, normal: normalBetween(position, next), radius: GATE_RADIUS };
  });

  // The sprint and the night run end their routes close to the strip: no approach gate, just land.
  const wantsApproach = def.id !== 'ridge-sprint' && def.id !== 'night-beacon';

  // The approach gate always points down the 18 centreline, at the strip.
  const approachPosition = new THREE.Vector3(
    APPROACH.x,
    Math.max(terrainHeight(APPROACH.x, APPROACH.z) + APPROACH.up, RUNWAY.elevation + 130),
    APPROACH.z,
  );
  if (wantsApproach) {
    gates.push({
      position: approachPosition,
      normal: new THREE.Vector3(0, 0, 1),
      radius: GATE_RADIUS * 1.1,
      approach: true,
    });
  }

  const airborne = def.id === 'crosswind-strip' || def.id === 'ridge-sprint';
  const start =
    def.id === 'ridge-sprint'
      ? { x: 620, y: gates[0].position.y - 40, z: -300, heading: 8, airborne: true }
      : def.id === 'crosswind-strip'
        ? { x: -140, y: gates[0].position.y - 20, z: -4700, heading: 178, airborne: true }
        : { x: 0, y: RUNWAY.elevation + 1, z: RUNWAY.center.z + RUNWAY.length * 0.4, heading: 0 };

  return {
    def,
    index,
    rings: gates,
    start,
    airborne,
    wind: windVector(def.wind),
    camp: { x: CAMP.x, z: CAMP.z, y: terrainHeight(CAMP.x, CAMP.z) },
  };
}

/** Wind as a velocity vector: `from` is the meteorological bearing the wind blows from. */
export function windVector(wind) {
  const from = (wind.from * Math.PI) / 180;
  // Bearing 0 = north (−Z); wind FROM 210° blows toward 30°.
  const dx = -Math.sin(from) * wind.speed;
  const dz = Math.cos(from) * wind.speed;
  return new THREE.Vector3(dx, 0, dz);
}

/** A gate crossed between two positions? Returns the radius it passed at, or null. */
export function gateCross(ring, previous, next) {
  const d0 = (previous.x - ring.position.x) * ring.normal.x + (previous.z - ring.position.z) * ring.normal.z;
  const d1 = (next.x - ring.position.x) * ring.normal.x + (next.z - ring.position.z) * ring.normal.z;
  if (d0 > 0 || d1 < -1e-6) return null;
  const t = d0 === d1 ? 0 : d0 / (d0 - d1);
  const x = previous.x + (next.x - previous.x) * t;
  const y = previous.y + (next.y - previous.y) * t;
  const z = previous.z + (next.z - previous.z) * t;
  const radial = Math.hypot(x - ring.position.x, y - ring.position.y, z - ring.position.z);
  if (radial > ring.radius * 1.12) return null;
  return { radial, bullseye: radial < ring.radius * BULLSEYE, at: { x, y, z } };
}

function makeGateMesh(ring) {
  const group = new THREE.Group();
  group.name = 'Gate';
  const glow = glowTexture(128);

  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(ring.radius, 2.2, 8, 48),
    new THREE.MeshBasicMaterial({ color: COLORS.ringAmber, transparent: true, opacity: 0.95 }),
  );
  group.add(torus);

  const inner = new THREE.Mesh(
    new THREE.TorusGeometry(ring.radius * 0.985, 0.55, 6, 48),
    new THREE.MeshBasicMaterial({ color: COLORS.ringCore, transparent: true, opacity: 0.9 }),
  );
  group.add(inner);

  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: COLORS.ringAmber,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  halo.scale.set(ring.radius * 4.2, ring.radius * 4.2, 1);
  group.add(halo);

  // The bullseye: a small ring and a crosshair at the centre of the gate.
  const bullseye = new THREE.Mesh(
    new THREE.TorusGeometry(ring.radius * BULLSEYE, 0.7, 6, 24),
    new THREE.MeshBasicMaterial({ color: COLORS.ringCore, transparent: true, opacity: 0.85 }),
  );
  group.add(bullseye);
  for (const axis of [0, Math.PI / 2]) {
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(ring.radius * BULLSEYE * 2.1, 0.36, 0.36),
      new THREE.MeshBasicMaterial({ color: COLORS.ringCore, transparent: true, opacity: 0.5 }),
    );
    bar.rotation.z = axis;
    group.add(bar);
  }

  group.position.copy(ring.position);
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ring.normal.clone().normalize());
  group.userData.torus = torus;
  group.userData.inner = inner;
  group.userData.halo = halo;
  group.userData.bullseye = bullseye;
  return group;
}

/** The rescue camp on the shelf above the glacier lake: tents, a signal fire, a marked drop pad, smoke. */
function buildCamp(scene) {
  const group = new THREE.Group();
  group.name = 'GlacierCamp';
  const ground = terrainHeight(CAMP.x, CAMP.z);
  group.position.set(CAMP.x, ground, CAMP.z);
  const rand = mulberry32(6161);

  const tentMaterial = new THREE.MeshLambertMaterial({ color: '#e8d9b6' });
  const tentDark = new THREE.MeshLambertMaterial({ color: '#d8632f' });
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2 + 0.4;
    const radius = 18 + i * 3;
    const tent = new THREE.Mesh(new THREE.ConeGeometry(6.5, 9, 5), i % 2 ? tentMaterial : tentDark);
    tent.position.set(Math.cos(angle) * radius, 4.5, Math.sin(angle) * radius);
    tent.rotation.y = rand() * Math.PI;
    group.add(tent);
  }

  // The drop pad: a marked square with a fat H, bright enough to aim at from the air.
  const padCanvas = document.createElement('canvas');
  padCanvas.width = 256;
  padCanvas.height = 256;
  const ctx = padCanvas.getContext('2d');
  ctx.fillStyle = 'rgba(232, 226, 200, 0.92)';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(200, 60, 40, 0.95)';
  ctx.fillRect(0, 0, 256, 22);
  ctx.fillRect(0, 234, 256, 22);
  ctx.fillRect(0, 0, 22, 256);
  ctx.fillRect(234, 0, 22, 256);
  ctx.fillStyle = '#20242a';
  ctx.font = 'bold 190px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', 128, 136);
  const padTexture = new THREE.CanvasTexture(padCanvas);
  padTexture.colorSpace = THREE.SRGBColorSpace;
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 34),
    new THREE.MeshBasicMaterial({ map: padTexture, transparent: true, opacity: 0.95 }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = 0.5;
  group.add(pad);

  // The signal fire: an additive blob that flickers, with a thin smoke column above it.
  const fire = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(128),
      color: '#ffb15c',
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  fire.position.set(26, 4, -22);
  fire.scale.set(26, 26, 1);
  group.add(fire);
  const fireCore = new THREE.Mesh(
    new THREE.ConeGeometry(3.6, 9, 7),
    new THREE.MeshBasicMaterial({ color: '#ffdf9a', transparent: true, opacity: 0.75 }),
  );
  fireCore.position.set(26, 4.5, -22);
  group.add(fireCore);

  const smokeMaterial = new THREE.SpriteMaterial({
    map: glowTexture(128),
    color: '#9aa3ab',
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  const smoke = [];
  for (let i = 0; i < 7; i += 1) {
    const puff = new THREE.Sprite(smokeMaterial.clone());
    puff.position.set(26 + (rand() - 0.5) * 6, 10 + i * 13, -22 + (rand() - 0.5) * 6);
    puff.scale.set(14 + i * 7, 14 + i * 7, 1);
    group.add(puff);
    smoke.push(puff);
  }

  // A stack of mail crates waiting for the courier.
  const crate = new THREE.MeshLambertMaterial({ color: '#8a5f3c' });
  for (let i = 0; i < 5; i += 1) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 1.8), crate);
    box.position.set(-9 + (i % 3) * 2.6, 0.9 + Math.floor(i / 3) * 1.6, 12);
    box.rotation.y = rand() * 0.4;
    group.add(box);
  }

  scene.add(group);
  return { group, fire, fireCore, smoke, ground };
}

/** Build the mission layer: gates, camp, rival aircraft and the flight-director bead path. */
export function createMissionWorld(scene) {
  const ringGroup = new THREE.Group();
  ringGroup.name = 'Gates';
  scene.add(ringGroup);
  const camp = buildCamp(scene);

  let mission = null;
  let gateMeshes = [];

  function clearGates() {
    for (const mesh of gateMeshes) {
      ringGroup.remove(mesh);
      mesh.traverse((child) => {
        if (child.geometry) child.geometry.dispose();
        if (child.material) child.material.dispose();
      });
    }
    gateMeshes = [];
  }

  function load(index) {
    clearGates();
    mission = describeSortie(index);
    for (const ring of mission.rings) {
      ring.passed = false;
      ring.flash = 0;
      ring.mesh = makeGateMesh(ring);
      ring.group = ring.mesh;
      ringGroup.add(ring.mesh);
      gateMeshes.push(ring.mesh);
    }
    camp.group.visible = mission.def.drop;
    return mission;
  }

  /** Animate the gates: the next one breathes, passed ones cool to green and shrink away. */
  function update(dt, time) {
    if (!mission) return;
    const activeIndex = mission.rings.findIndex((ring) => !ring.passed);
    mission.rings.forEach((ring, i) => {
      const mesh = ring.mesh;
      if (!mesh) return;
      const active = i === activeIndex;
      const pulse = 0.5 + 0.5 * Math.sin(time * 2.4 + i * 0.7);
      const halo = mesh.userData.halo;
      const torus = mesh.userData.torus;
      const inner = mesh.userData.inner;
      if (ring.passed) {
        ring.flash = Math.min(1, ring.flash + dt * 1.6);
        torus.material.color.set('#7dffb0');
        inner.material.color.set('#d8ffe8');
        halo.material.color.set('#7dffb0');
        halo.material.opacity = Math.max(0, 0.55 - ring.flash * 0.55);
        torus.material.opacity = Math.max(0.05, 0.9 - ring.flash * 0.85);
        inner.material.opacity = torus.material.opacity;
        mesh.scale.setScalar(1 + ring.flash * 0.16);
      } else {
        torus.material.color.set(COLORS.ringAmber);
        inner.material.color.set(COLORS.ringCore);
        halo.material.color.set(COLORS.ringAmber);
        torus.material.opacity = active ? 0.98 : 0.42;
        inner.material.opacity = active ? 0.95 : 0.4;
        halo.material.opacity = active ? 0.22 + pulse * 0.22 : 0.1;
        mesh.scale.setScalar(1);
        mesh.userData.bullseye.material.opacity = active ? 0.75 + pulse * 0.25 : 0.3;
      }
      mesh.rotation.z = 0;
      halo.scale.setScalar(ring.radius * (active ? 3.0 + pulse * 0.4 : 2.8));
    });
  }

  return {
    load,
    update,
    camp,
    get mission() {
      return mission;
    },
    ringGroup,
    campPosition: new THREE.Vector3(CAMP.x, camp.ground, CAMP.z),
  };
}

/** A glowing bead path from the aircraft to the next gate: the flight director, in 3-D. */
export function createGuideBeads(scene) {
  const count = 16;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      map: glowTexture(64),
      size: 8,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true,
    }),
  );
  points.name = 'FlightDirector';
  points.frustumCulled = false;
  scene.add(points);
  const warm = new THREE.Color('#ffd08a');
  return {
    points,
    update(visible, from, to, time) {
      points.visible = visible;
      if (!visible || !to) return;
      for (let i = 0; i < count; i += 1) {
        const t = (i + 0.5) / count;
        // Beads hug a gentle arc, and a pulse runs down them toward the gate.
        const x = from.x + (to.x - from.x) * t;
        const y = from.y + (to.y - from.y) * t + Math.sin(t * Math.PI) * 12;
        const z = from.z + (to.z - from.z) * t;
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        const pulse = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(time * 5 - i * 0.6), 2);
        colors[i * 3] = warm.r * pulse;
        colors[i * 3 + 1] = warm.g * pulse;
        colors[i * 3 + 2] = warm.b * pulse;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
    },
  };
}


// ---- Gate geometry, the route tables and the rescue camp ----
const GATE_RADIUS = 46;
const BULLSEYE = 0.34; // inside this fraction of the radius the gate counts as a bullseye

// Route tables. x/z are metres on the mountain, y is the gate's height above the ground under it;
// the last leg of every sortie is a landing somewhere on the 18/36 strip.
const ROUTES = {
  'pass-run': [
    { x: 0, z: -1780, up: 240 },
    { x: 1180, z: -2560, up: 320 },
    { x: 2420, z: -1520, up: 360 },
    { x: 1560, z: -260, up: 300 },
    { x: -760, z: -740, up: 340 },
    { x: -520, z: -2680, up: 300 },
  ],
  'glacier-drop': [
    { x: 0, z: -1250, up: 220 },
    { x: -1180, z: -1980, up: 300 },
    { x: -2260, z: -1560, up: 330 },
    { x: -2680, z: -420, up: 300 },
  ],
  'crosswind-strip': [
    { x: 0, z: -4300, up: 320 },
    { x: 90, z: -3000, up: 260 },
    { x: 60, z: -2250, up: 170 },
  ],
  'ridge-sprint': [
    { x: 620, z: -1240, up: 230 },
    { x: 1520, z: -2100, up: 330 },
    { x: 2520, z: -1440, up: 400 },
    { x: 2900, z: -80, up: 380 },
    { x: 2380, z: 1240, up: 340 },
    { x: 1180, z: 2060, up: 300 },
    { x: -220, z: 2180, up: 260 },
    { x: -900, z: 960, up: 220 },
  ],
  'night-beacon': [
    { x: 0, z: -1620, up: 200 },
    { x: -1080, z: -2320, up: 300 },
    { x: -2140, z: -1180, up: 320 },
    { x: -1520, z: 620, up: 280 },
    { x: -180, z: 1420, up: 220 },
  ],
};

// The last gate before the numbers: a stabilised approach to runway 18 from the north.
const APPROACH = { x: 0, z: -1720, up: 120 };
export const CAMP = { x: -2200, z: 600 }; // a flat shelf on the south overlook, the glacier lake below it

/** The direction from gate i to gate i+1, used to stand each gate across the route. */
function normalBetween(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz) || 1;
  return new THREE.Vector3(dx / length, 0, dz / length);
}
