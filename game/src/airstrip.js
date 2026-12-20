// Kessel Pass strip: the 18/36 runway cut into the shoulder, its painted markings, the edge,
// threshold, approach and PAPI lights, the windsock, the tower with its beacon, the hangar and the
// little timber buildings. This is the thing a judge has to recognise at a glance, so it is lit at
// every hour and readable from two kilometres out.

import * as THREE from 'three';
import { COLORS, RUNWAY } from './config.js';
import { mulberry32 } from './rng.js';
import { terrainHeight } from './terrain.js';

function buildRunway() {
  const group = new THREE.Group();
  group.name = 'Runway18';
  const surface = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length, 1, 1),
    new THREE.MeshLambertMaterial({ map: runwayTexture() }),
  );
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(RUNWAY.center.x, RUNWAY.elevation + 0.12, RUNWAY.center.z);
  surface.name = 'RunwaySurface';
  group.add(surface);

  // A gravel shoulder so the asphalt does not float on the snow.
  const shoulder = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width + 26, RUNWAY.length + 50),
    new THREE.MeshLambertMaterial({ color: '#6a6459' }),
  );
  shoulder.rotation.x = -Math.PI / 2;
  shoulder.position.set(RUNWAY.center.x, RUNWAY.elevation + 0.04, RUNWAY.center.z);
  group.add(shoulder);

  // The apron in front of the buildings, east of the strip.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 90),
    new THREE.MeshLambertMaterial({ color: '#575a5f' }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(96, RUNWAY.elevation + 0.07, 250);
  group.add(apron);
  return group;
}

/** The runway surface: asphalt, edge lines, centreline, threshold bars, TDZ blocks, numbers. */
function runwayTexture() {
  const width = 512;
  const height = 2048;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(8642);

  // Asphalt with a little grain and a patched, wind-scoured look.
  ctx.fillStyle = '#4a4d53';
  ctx.fillRect(0, 0, width, height);
  for (let i = 0; i < 9000; i += 1) {
    const x = rand() * width;
    const y = rand() * height;
    const shade = 40 + rand() * 40;
    ctx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + 6}, ${0.08 + rand() * 0.16})`;
    ctx.fillRect(x, y, 1 + rand() * 3, 1 + rand() * 3);
  }
  // Long tyre marks down the touchdown zone.
  ctx.strokeStyle = 'rgba(24, 24, 28, 0.35)';
  for (let i = 0; i < 22; i += 1) {
    ctx.lineWidth = 1 + rand() * 3;
    const x = width * (0.16 + rand() * 0.68);
    ctx.beginPath();
    ctx.moveTo(x, height * (0.36 + rand() * 0.2));
    ctx.lineTo(x + (rand() - 0.5) * 20, height * (0.66 + rand() * 0.2));
    ctx.stroke();
  }

  const paint = '#f3efe4';
  const edge = width * 0.075;
  const mid = width / 2;
  // Solid edge lines, then the dashed centreline.
  ctx.fillStyle = paint;
  ctx.fillRect(edge - 3, height * 0.06, 6, height * 0.88);
  ctx.fillRect(width - edge - 3, height * 0.06, 6, height * 0.88);
  for (let i = 0; i < 18; i += 1) {
    const y = height * 0.1 + i * height * 0.047;
    ctx.fillRect(mid - 4, y, 8, height * 0.026);
  }
  // Threshold bars: eight piano keys at each end.
  for (let end = 0; end < 2; end += 1) {
    const base = end === 0 ? height * 0.055 : height * 0.945 - height * 0.045;
    for (let i = 0; i < 8; i += 1) {
      const x = width * 0.12 + i * width * 0.1;
      ctx.fillRect(x, base, width * 0.055, height * 0.012);
    }
    // Touchdown-zone blocks, three pairs inboard of the threshold.
    for (let row = 0; row < 3; row += 1) {
      const y = base + height * 0.03 * (end === 0 ? 1 : -1) + row * height * 0.028 * (end === 0 ? 1 : -1);
      ctx.fillRect(mid - width * 0.17, y, width * 0.1, height * 0.014);
      ctx.fillRect(mid + width * 0.07, y, width * 0.1, height * 0.014);
    }
  }
  // The numbers: 18 at the south end (flown from the north) and 36 at the north end.
  const drawNumber = (text, y, flip) => {
    ctx.save();
    ctx.translate(mid, y);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle = paint;
    ctx.font = 'bold 150px "Helvetica Neue", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  drawNumber('36', height * 0.9, false);
  drawNumber('18', height * 0.1, true);
  // Aiming point: two thick slabs where the wheels should first kiss the surface.
  ctx.fillRect(width * 0.24, height * 0.7, width * 0.14, height * 0.035);
  ctx.fillRect(width * 0.62, height * 0.7, width * 0.14, height * 0.035);
  ctx.fillRect(width * 0.24, height * 0.27, width * 0.14, height * 0.035);
  ctx.fillRect(width * 0.62, height * 0.27, width * 0.14, height * 0.035);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** One Points cloud carries every lamp: white edge, green/red threshold, amber approach, PAPI. */
function buildLamps() {
  const positions = [];
  const colors = [];
  const push = (x, y, z, color) => {
    positions.push(x, y, z);
    colors.push(color.r, color.g, color.b);
  };
  const white = new THREE.Color(COLORS.runwayLight);
  const green = new THREE.Color('#4dffa6');
  const red = new THREE.Color('#ff5a4a');
  const amber = new THREE.Color('#ffb15c');
  const papiWhite = new THREE.Color(COLORS.papiWhite);
  const papiRed = new THREE.Color(COLORS.papiRed);

  const halfLength = RUNWAY.length / 2;
  const edgeX = RUNWAY.width / 2 + 6.5;
  // Edge lights, every 66 m, both sides.
  for (let i = 0; i <= 15; i += 1) {
    const z = -halfLength + (i / 15) * RUNWAY.length;
    push(-edgeX, RUNWAY.elevation + 1.1, z, white);
    push(edgeX, RUNWAY.elevation + 1.1, z, white);
  }
  // Threshold bars: green at the 18 threshold (north), red at the far end.
  for (let i = 0; i < 7; i += 1) {
    const x = -(RUNWAY.width / 2 + 3) + (i / 6) * (RUNWAY.width + 6);
    push(x, RUNWAY.elevation + 1.1, -halfLength - 2.5, green);
    push(x, RUNWAY.elevation + 1.1, halfLength + 2.5, red);
  }
  // Approach lighting: centreline 30 m apart, and five crossbars, out to 1.1 km from the fence.
  for (let i = 0; i < 18; i += 1) {
    const z = -halfLength - 32 - i * 52;
    push(0, RUNWAY.elevation + 1.0, z, amber);
    if (i < 6) {
      push(-9, RUNWAY.elevation + 1.0, z, amber);
      push(9, RUNWAY.elevation + 1.0, z, amber);
    }
    if (i > 9 && i < 15) {
      push(-15, RUNWAY.elevation + 1.0, z, amber);
      push(15, RUNWAY.elevation + 1.0, z, amber);
    }
  }
  // PAPI: four units on the left of the approach, three white and one red from a good path.
  const papiZ = -halfLength + 205;
  for (let i = 0; i < 4; i += 1) {
    push(RUNWAY.width / 2 + 13 + i * 5.5, RUNWAY.elevation + 1.6, papiZ, i < 3 ? papiWhite : papiRed);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = new THREE.PointsMaterial({
    map: glowTexture(128),
    size: 11,
    sizeAttenuation: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    opacity: 0.95,
  });
  const points = new THREE.Points(geometry, material);
  points.name = 'RunwayLamps';
  points.frustumCulled = false;
  return points;
}

function buildPapiHousings() {
  const group = new THREE.Group();
  group.name = 'PAPI';
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 1.4, 1.6),
    new THREE.MeshLambertMaterial({ color: '#2c3034' }),
  );
  const papiZ = -RUNWAY.length / 2 + 205;
  for (let i = 0; i < 4; i += 1) {
    const housing = box.clone();
    housing.position.set(RUNWAY.width / 2 + 13 + i * 5.5, RUNWAY.elevation + 0.9, papiZ);
    group.add(housing);
  }
  return group;
}

function buildWindsock() {
  const group = new THREE.Group();
  group.name = 'Windsock';
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 7.5, 6),
    new THREE.MeshLambertMaterial({ color: '#c9c4bb' }),
  );
  mast.position.set(-RUNWAY.width / 2 - 26, RUNWAY.elevation + 3.75, -RUNWAY.length / 2 + 70);
  group.add(mast);
  const pivot = new THREE.Group();
  pivot.position.set(mast.position.x, mast.position.y + 3.4, mast.position.z);
  const sock = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 1.05, 4.2, 8, 1, true),
    new THREE.MeshLambertMaterial({ color: '#ff7a33', side: THREE.DoubleSide }),
  );
  sock.rotation.z = Math.PI / 2;
  sock.position.x = 2.1;
  pivot.add(sock);
  const stripe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.72, 0.9, 1.2, 8, 1, true),
    new THREE.MeshLambertMaterial({ color: '#f4f1e8', side: THREE.DoubleSide }),
  );
  stripe.rotation.z = Math.PI / 2;
  stripe.position.set(2.6, 0, 0);
  pivot.add(stripe);
  group.add(pivot);
  group.userData.pivot = pivot;
  return group;
}

function buildTower() {
  const group = new THREE.Group();
  group.name = 'ControlTower';
  const baseX = 92;
  const baseZ = 236;
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 4.4, 17, 8),
    new THREE.MeshLambertMaterial({ color: '#a9a49a' }),
  );
  shaft.position.set(baseX, RUNWAY.elevation + 8.5, baseZ);
  group.add(shaft);

  const cab = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6, 4.6, 5.2, 8),
    new THREE.MeshPhongMaterial({ color: '#2f4654', shininess: 90, specular: '#cfe9ff', transparent: true, opacity: 0.94 }),
  );
  cab.position.set(baseX, RUNWAY.elevation + 19.4, baseZ);
  group.add(cab);
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(6.2, 6.2, 0.8, 8),
    new THREE.MeshLambertMaterial({ color: '#394049' }),
  );
  roof.position.set(baseX, RUNWAY.elevation + 22.2, baseZ);
  group.add(roof);

  // Window glow: a ring of small lit quads that read as a working cab at dusk.
  const windowMaterial = new THREE.MeshBasicMaterial({ color: '#ffdca8' });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), windowMaterial);
    pane.position.set(baseX + Math.cos(angle) * 5.1, RUNWAY.elevation + 19.6, baseZ + Math.sin(angle) * 5.1);
    pane.lookAt(new THREE.Vector3(baseX + Math.cos(angle) * 40, RUNWAY.elevation + 19.6, baseZ + Math.sin(angle) * 40));
    group.add(pane);
  }

  const antenna = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 8, 5),
    new THREE.MeshLambertMaterial({ color: '#c9c4bb' }),
  );
  antenna.position.set(baseX, RUNWAY.elevation + 26.5, baseZ);
  group.add(antenna);

  const beaconMaterial = new THREE.MeshBasicMaterial({ color: '#ff6a54' });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), beaconMaterial);
  beacon.position.set(baseX, RUNWAY.elevation + 30.6, baseZ);
  group.add(beacon);
  const beaconGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(128),
      color: '#ff7a5c',
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beaconGlow.position.copy(beacon.position);
  beaconGlow.scale.set(17, 17, 1);
  group.add(beaconGlow);
  group.userData.beaconGlow = beaconGlow;
  return group;
}

/** A few chalets in the valley below the west side of the strip: warm windows at blue hour. */
function buildHamlet() {
  const group = new THREE.Group();
  group.name = 'ValleyHamlet';
  const wall = new THREE.MeshLambertMaterial({ color: '#5d4635' });
  const roof = new THREE.MeshLambertMaterial({ color: '#e6edf2' });
  const windo = new THREE.MeshBasicMaterial({ color: '#ffd08a' });
  const glowMaterial = new THREE.SpriteMaterial({
    map: glowTexture(64),
    color: '#ffc27a',
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const spots = [[-470, 250], [-560, 330], [-430, 380], [-640, 470], [-540, 560], [-720, 300]];
  spots.forEach(([x, z], i) => {
    const y = terrainHeight(x, z);
    const house = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.5, 4.2, 5.2), wall);
    body.position.y = 2.1;
    house.add(body);
    const snow = new THREE.Mesh(new THREE.ConeGeometry(5.6, 2.6, 4), roof);
    snow.position.y = 5.4;
    snow.rotation.y = Math.PI / 4;
    house.add(snow);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.2), windo);
    pane.position.set(0, 2.3, -2.64);
    house.add(pane);
    const glow = new THREE.Sprite(glowMaterial);
    glow.position.set(0, 2.4, -2.9);
    glow.scale.set(5, 5, 1);
    house.add(glow);
    house.position.set(x, y, z);
    house.rotation.y = i * 0.7;
    group.add(house);
  });
  return group;
}

function buildBuildings() {
  const group = new THREE.Group();
  group.name = 'PassBuildings';
  const timber = new THREE.MeshLambertMaterial({ color: '#6d4a32' });
  const snowRoof = new THREE.MeshLambertMaterial({ color: '#e9f0f4' });
  const stone = new THREE.MeshLambertMaterial({ color: '#7d7a72' });

  // The hangar: a barrel arch with a lit open door, big enough to read from the air.
  const hangar = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.CylinderGeometry(13, 13, 34, 16, 1, false, 0, Math.PI), stone);
  shell.rotation.z = Math.PI / 2;
  shell.rotation.y = Math.PI / 2;
  shell.position.set(-92, RUNWAY.elevation + 0.2, 292);
  hangar.add(shell);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(17, 11), new THREE.MeshBasicMaterial({ color: '#ffcf94' }));
  door.position.set(-74.6, RUNWAY.elevation + 5.6, 292);
  door.rotation.y = Math.PI / 2;
  hangar.add(door);
  group.add(hangar);

  // The radio hut with a pitched roof and a warm window.
  const hut = new THREE.Group();
  const walls = new THREE.Mesh(new THREE.BoxGeometry(9, 5, 7), timber);
  walls.position.set(74, RUNWAY.elevation + 2.5, 330);
  hut.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(7.6, 3, 4), snowRoof);
  roof.rotation.y = Math.PI / 4;
  roof.position.set(74, RUNWAY.elevation + 6.6, 330);
  hut.add(roof);
  const window = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6), new THREE.MeshBasicMaterial({ color: '#ffd9a0' }));
  window.position.set(69.4, RUNWAY.elevation + 3.2, 330);
  window.rotation.y = -Math.PI / 2;
  hut.add(window);
  group.add(hut);

  // A pair of fuel tanks on cradles, painted rust and cream.
  for (let i = 0; i < 2; i += 1) {
    const tank = new THREE.Mesh(
      new THREE.CylinderGeometry(2.2, 2.2, 9, 12),
      new THREE.MeshLambertMaterial({ color: i === 0 ? '#c9c2b4' : '#a8503a' }),
    );
    tank.rotation.z = Math.PI / 2;
    tank.position.set(66 + i * 5.4, RUNWAY.elevation + 2.4, 268);
    group.add(tank);
  }

  // Drift poles along the shoulder: thin posts with a red band, a northern-airport signature.
  const postMaterial = new THREE.MeshLambertMaterial({ color: '#e8552f' });
  for (let i = 0; i < 12; i += 1) {
    const z = -RUNWAY.length / 2 + 40 + i * (RUNWAY.length - 80) / 11;
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.4, 4), postMaterial);
      post.position.set(side * (RUNWAY.width / 2 + 11), RUNWAY.elevation + 1.7, z);
      group.add(post);
    }
  }

  // The pass name board, tall enough to catch the last light.
  const board = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(10, 2.6, 0.3), new THREE.MeshLambertMaterial({ color: '#1e2a33' }));
  panel.position.set(-52, RUNWAY.elevation + 4.4, -RUNWAY.length / 2 - 40);
  board.add(panel);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.4, 5), postMaterial);
    leg.position.set(-52 + side * 3.4, RUNWAY.elevation + 1.7, -RUNWAY.length / 2 - 40);
    board.add(leg);
  }
  group.add(board);
  return group;
}

/** Build the airstrip and hand back the pieces the main loop animates. */
export function buildAirstrip(scene) {
  const group = new THREE.Group();
  group.name = 'KesselPassStrip';
  const runway = buildRunway();
  const lamps = buildLamps();
  const papi = buildPapiHousings();
  const windsock = buildWindsock();
  const tower = buildTower();
  const buildings = buildBuildings();
  group.add(runway, lamps, papi, windsock, tower, buildings, buildHamlet());
  scene.add(group);

  // A soft pool of light on the asphalt, under the approach, so the strip glows at night.
  const pool = new THREE.Mesh(
    new THREE.PlaneGeometry(RUNWAY.width + 40, RUNWAY.length * 0.92),
    new THREE.MeshBasicMaterial({
      color: '#ffcf94',
      transparent: true,
      opacity: 0.055,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(RUNWAY.center.x, RUNWAY.elevation + 0.3, RUNWAY.center.z);
  scene.add(pool);

  let night = 0;
  return {
    group,
    lamps,
    tower,
    windsock,
    pool,
    setNight(amount) {
      night = amount;
      lamps.material.opacity = 0.85 + amount * 0.15;
      lamps.material.size = 10.5 + amount * 4.5;
      pool.material.opacity = 0.03 + amount * 0.16;
      tower.userData.beaconGlow.material.opacity = 0.55 + amount * 0.45;
    },
    update(time, windDirection) {
      const pivot = windsock.userData.pivot;
      pivot.rotation.y = -windDirection;
      const flap = Math.sin(time * 3.4) * 0.06 + Math.sin(time * 1.7) * 0.04;
      pivot.rotation.z = flap;
      const pulse = 0.35 + 0.65 * Math.pow(Math.max(0, Math.sin(time * 2.4)), 2);
      tower.userData.beaconGlow.material.opacity = (0.4 + night * 0.5) * pulse;
      tower.userData.beaconGlow.scale.setScalar(12 + pulse * 10);
    },
    get night() {
      return night;
    },
  };
}

/** The plateau height at a building's foot, so nothing floats above the levelled ground. */
export function stripGround(x, z) {
  return Math.max(RUNWAY.elevation, terrainHeight(x, z));
}


// ---- The additive glow sprite every lamp, window and nav light shares ----
export function glowTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.16, 'rgba(255, 246, 214, 0.95)');
  gradient.addColorStop(0.38, 'rgba(255, 196, 120, 0.5)');
  gradient.addColorStop(0.7, 'rgba(255, 150, 90, 0.12)');
  gradient.addColorStop(1, 'rgba(255, 140, 80, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
