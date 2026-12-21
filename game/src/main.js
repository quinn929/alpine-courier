// The game itself: it builds the mountain, the strip, the aeroplane and the cockpit, runs the five
// sorties, and joins the flight model, the camera, the canvas HUD and the screenshot scenes. One
// requestAnimationFrame loop steps the physics at a fixed rate, then draws twice: the 3-D world, and
// the glass panel over it.

import * as THREE from 'three';
import { AIRCRAFT, CAMERA, RUNWAY, SEED, SORTIES } from './config.js';
import { clamp, deg } from './rng.js';
import { buildTerrain, groundAt, terrainHeight, updraftAt } from './terrain.js';
import { buildSky } from './sky.js';
import { createWildlife } from './wildlife.js';
import { buildAirstrip } from './airstrip.js';
import { createAircraft } from './aircraft.js';
import { createCockpit } from './cockpit.js';
import { createMissionWorld, createGuideBeads, gateCross, windVector, CAMP } from './missions.js';
import { createFlight, forwardVector, stepFlight } from './physics.js';
import { createCameraRig } from './camera.js';
import { createHud } from './hud.js';
import { createInput } from './input.js';
import { createEffects } from './effects.js';
import { createAudio } from './audio.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') ?? SEED) || SEED;
const FIXED_STEP = 1 / 90;

const viewCanvas = document.getElementById('view');
const hudCanvas = document.getElementById('hud');
const statusEl = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ canvas: viewCanvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.setClearColor('#0a1420');

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(CAMERA.fovChase, window.innerWidth / window.innerHeight, 0.12, 26000);
scene.add(camera);

const sky = buildSky(scene, renderer);
const terrain = buildTerrain(scene);
const airstrip = buildAirstrip(scene);
const courier = createAircraft({});
scene.add(courier.group);
const rival = createAircraft({ paint: { top: '#c8452f', belly: '#1b2530', accent: '#f0c25a' }, decals: false });
rival.group.name = 'RivalCourier';
scene.add(rival.group);
const cockpit = createCockpit(camera);
const missionWorld = createMissionWorld(scene);
const guide = createGuideBeads(scene);
const effects = createEffects(scene);
const wildlife = createWildlife(scene);
const rig = createCameraRig(camera);
const hud = createHud(hudCanvas);
const input = createInput(viewCanvas);
const audio = createAudio();

const game = {
  mode: 'title',
  sortieIndex: 0,
  mission: null,
  flight: createFlight({ x: 0, y: RUNWAY.elevation + 1, z: RUNWAY.center.z + 380, heading: 0, airborne: false }),
  progress: { passed: 0, score: 0, chain: 1, bullseye: 0, dropDone: false, dropScore: 0, dropDistance: null },
  timeLeft: SORTIES[0].seconds,
  elapsed: 0,
  time: 0,
  message: '',
  messageAge: 99,
  messageAlpha: 0,
  cameraMode: 'chase',
  hintAlpha: 6,
  result: null,
  rivalState: { active: false, curve: null, length: 0, s: 0, speed: 62, frozen: false, pose: null },
  cameraPose: null,
  lastCtrl: { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0 },
  shotMode: Boolean(shotName),
  announcement: '',
};

// ---- rival: a fast red courier flying the same gates, a little ahead ----

function buildRivalPath(mission) {
  const points = mission.rings.map((ring) => ring.position.clone());
  points.push(new THREE.Vector3(0, RUNWAY.elevation + 40, RUNWAY.center.z - 1900));
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.12);
  return { curve, length: curve.getLength() };
}

function poseRivalFromCurve(dt) {
  const state = game.rivalState;
  if (!state.active || state.frozen || !state.curve) return;
  state.s = Math.min(state.length, state.s + state.speed * dt);
  const u = clamp(state.s / state.length, 0, 0.999);
  const point = state.curve.getPointAt(u);
  const tangent = state.curve.getTangentAt(u).normalize();
  rival.group.position.copy(point);
  const heading = Math.atan2(tangent.x, -tangent.z);
  const pitch = Math.asin(clamp(tangent.y, -1, 1));
  const bank = -0.22 + Math.sin(game.time * 0.7) * 0.18;
  rival.group.rotation.set(pitch, -heading, -bank, 'YXZ');
  rival.setControls({ roll: 0, pitch: 0.1, yaw: 0, flaps: 0 });
  rival.update(dt, { throttle: 0.8, speed: 70, lightsOn: true, time: game.time });
}

function poseRivalFrozen() {
  const state = game.rivalState;
  if (!state.active) {
    rival.group.visible = false;
    return;
  }
  rival.group.visible = true;
  if (state.pose) {
    rival.group.position.copy(state.pose.position);
    rival.group.rotation.set(state.pose.pitch ?? 0, -(state.pose.heading ?? 0), -(state.pose.bank ?? 0), 'YXZ');
  }
  rival.update(1 / 60, { throttle: 0.85, speed: 74, lightsOn: true, time: game.time });
}

// ---- sortie plumbing ----

function loadSortie(index, { keepMode = false } = {}) {
  game.sortieIndex = clamp(index, 0, SORTIES.length - 1);
  const mission = missionWorld.load(game.sortieIndex);
  game.mission = mission;
  game.flight = createFlight(mission.start);
  game.progress = { passed: 0, score: 0, chain: 1, bullseye: 0, dropDone: false, dropScore: 0, dropDistance: null };
  game.timeLeft = mission.def.seconds;
  game.elapsed = 0;
  game.result = null;
  game.cameraPose = null;
  game.cameraMode = 'chase';
  rig.setMode('chase');
  cockpit.setVisible(false);
  effects.drop.reset();
  sky.setNight(mission.def.night ? 0.84 : 0);
  airstrip.setNight(mission.def.night ? 1 : 0.22);
  const rivalPath = buildRivalPath(mission);
  game.rivalState = {
    active: mission.def.rival,
    curve: rivalPath.curve,
    length: rivalPath.length,
    s: mission.def.rival ? 260 : 0,
    speed: 63,
    frozen: false,
    pose: null,
  };
  rival.group.visible = mission.def.rival;
  game.lastCtrl = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0 };
  if (!keepMode) game.mode = 'title';
  return mission;
}

function announce(text) {
  game.announcement = text;
  if (statusEl) statusEl.textContent = text;
}

function toast(text) {
  game.message = text;
  game.messageAge = 0;
  game.messageAlpha = 1;
  announce(text);
}

function beginSortie() {
  game.mode = 'fly';
  game.hintAlpha = 5;
  audio.start();
  announce(`${game.mission.def.name}. ${game.mission.def.brief}`);
}

function completeSortie(landing) {
  const flight = game.flight;
  const fpm = landing?.fpm ?? flight.touchdownFpm;
  const dropScore = game.progress.dropScore;
  const smooth = clamp((250 - Math.abs(fpm)) / 250, 0, 1);
  const landingPoints = Math.round(760 + smooth * 620 + flight.fuel * 7 + flight.hull * 5);
  const total = game.progress.score + landingPoints + dropScore;
  const grade = total >= 6400 ? 'S' : total >= 4700 ? 'A' : total >= 3200 ? 'B' : 'C';
  const minutes = Math.floor(game.elapsed / 60);
  const seconds = Math.floor(game.elapsed % 60);
  game.result = {
    code: game.mission.def.code,
    name: game.mission.def.name,
    score: total,
    grade,
    fpm,
    rings: game.progress.passed,
    ringsTotal: game.mission.rings.length,
    bullseye: game.progress.bullseye,
    fuel: flight.fuel,
    hull: flight.hull,
    time: `${minutes}:${String(seconds).padStart(2, '0')}`,
    summary:
      fpm < 120
        ? 'A greaser onto the numbers: the mail is in and the skis never complained.'
        : fpm < 220
          ? 'Firm but tidy: the skis kissed the asphalt and the load is safe.'
          : 'Down, and down hard: the airframe will need a look before the next run.',
    dropLine: game.mission.def.drop
      ? game.progress.dropDistance === null
        ? 'No drop made — the camp is still waiting.'
        : `Drop ${Math.round(game.progress.dropDistance)} m from the pad · +${dropScore}`
      : 'Kessel Pass strip · Runway 18',
  };
  game.mode = 'complete';
  audio.touchdown(fpm);
  rig.addShake(0.2);
  announce(`Safe touchdown. ${grade} grade, ${total} points.`);
}

function failSortie(reason, impact, at, title = 'AIRFRAME LOST') {
  const flight = game.flight;
  game.result = {
    code: game.mission.def.code,
    name: game.mission.def.name,
    title,
    reason,
    fpm: Math.abs(impact) * 196.85,
    rings: game.progress.passed,
    ringsTotal: game.mission.rings.length,
    hull: flight.hull,
  };
  game.mode = 'crash';
  rig.state.crashTime = 0;
  game.crashAt = at ? at.clone() : flight.position.clone();
  effects.crash(game.crashAt);
  rig.addShake(1.3);
  audio.crash();
  announce(reason);
}

// ---- input ----

function handleActions() {
  if (input.consume('mute')) {
    const muted = audio.toggleMute();
    toast(muted ? 'SOUND OFF' : 'SOUND ON');
  }
  for (let i = 0; i < 5; i += 1) {
    if (input.consume(`sortie${i + 1}`)) {
      loadSortie(i, { keepMode: true });
      beginSortie();
      return;
    }
  }
  if (game.mode === 'title') {
    if (input.consume('start')) beginSortie();
    if (input.consume('next')) {
      loadSortie((game.sortieIndex + 1) % SORTIES.length, { keepMode: true });
      beginSortie();
    }
    return;
  }
  if (input.consume('pause')) {
    if (game.mode === 'fly') game.mode = 'paused';
    else if (game.mode === 'paused') game.mode = 'fly';
    else if (game.mode === 'complete' || game.mode === 'crash') {
      loadSortie(game.sortieIndex, { keepMode: true });
      game.mode = 'title';
    }
  }
  if (input.consume('restart')) {
    loadSortie(game.sortieIndex, { keepMode: true });
    beginSortie();
    return;
  }
  if (game.mode === 'complete' && input.consume('next')) {
    loadSortie((game.sortieIndex + 1) % SORTIES.length, { keepMode: true });
    beginSortie();
    return;
  }
  if (game.mode !== 'fly') {
    input.clearPresses();
    return;
  }
  if (input.consume('camera')) {
    game.cameraMode = game.cameraMode === 'chase' ? 'cockpit' : 'chase';
    rig.setMode(game.cameraMode);
    cockpit.setVisible(game.cameraMode === 'cockpit');
    toast(game.cameraMode === 'cockpit' ? 'COCKPIT VIEW' : 'CHASE VIEW');
  }
  if (input.consume('flaps')) {
    game.flight.flap = game.flight.flap > 0.5 ? 0 : 1;
    toast(game.flight.flap > 0.5 ? 'FLAPS FULL' : 'FLAPS UP');
  }
  if (input.consume('drop')) tryDrop();
}

function tryDrop() {
  const mission = game.mission;
  if (!mission.def.drop || game.progress.dropDone) return;
  const forward = forwardVector(game.flight);
  effects.drop.release(game.flight.position.clone().add(new THREE.Vector3(0, -2, 0)), forward, game.flight.speed);
  game.progress.dropDone = true;
  audio.drop();
  toast('MAIL AWAY');
}

function readControls(dt) {
  const raw = input.read();
  let pitch = raw.pitch;
  let roll = raw.roll;
  const pointer = input.pointer;
  if (pointer.down) {
    const nx = (pointer.x / window.innerWidth) * 2 - 1;
    const ny = (pointer.y / window.innerHeight) * 2 - 1;
    if (Math.abs(nx) > 0.05) roll = clamp(nx * 1.7, -1, 1);
    if (Math.abs(ny) > 0.05) pitch = clamp(-ny * 1.5, -1, 1);
  }
  return {
    pitch,
    roll,
    yaw: raw.yaw,
    throttleDelta: raw.throttle * 0.9 * dt - raw.wheel * 0.06,
    brake: raw.brake,
    flapDelta: 0,
  };
}

// ---- simulation ----

function stepSimulation(dt, override = null) {
  const flight = game.flight;
  const controls = override ?? readControls(dt);
  game.lastCtrl = controls;
  const before = flight.position.clone();
  const wind = missionWorld.mission ? missionWorld.mission.wind : new THREE.Vector3();
  const world = {
    wind: { x: wind.x, z: wind.z },
    updraft: updraftAt(flight.position.x, flight.position.z, flight.position.y),
    time: game.elapsed,
  };
  const events = stepFlight(flight, controls, world, dt);
  game.elapsed += dt;
  game.timeLeft = Math.max(0, game.timeLeft - dt);

  for (const event of events) {
    if (event.type === 'crash') {
      failSortie(event.reason, event.impact, event.at ? new THREE.Vector3(event.at.x, event.at.y, event.at.z) : null);
      return;
    }
    if (event.type === 'touchdown') {
      if (event.onRunway && game.progress.passed >= game.mission.rings.length) {
        completeSortie(event);
        return;
      }
      if (event.onRunway) {
        toast(`TOUCHDOWN ${Math.round(event.fpm)} FPM — GATES ${game.progress.passed}/${game.mission.rings.length}`);
      } else {
        toast('OFF-STRIP LANDING — THE STRIP IS THE ONLY SCORING SURFACE');
      }
      rig.addShake(0.35);
      effects.burst(flight.position, { count: 16, speed: 10, color: '#e8e2cf', size: 3, ttl: 0.8 });
    }
    if (event.type === 'takeoff') toast('AIRBORNE — CLIMB AND TURN TO THE FIRST GATE');
    if (event.type === 'leaving-area') {
      flight.position.x = clamp(flight.position.x, -4700, 4700);
      flight.position.z = clamp(flight.position.z, -4700, 4700);
      flight.heading = Math.atan2(-flight.position.x, flight.position.z);
      toast('LEAVING THE PASS — TURNING BACK TO KESSEL');
    }
  }

  // The rival flies its own race in step with the clock, not only when a frame is drawn.
  if (game.rivalState.active && !game.rivalState.frozen) poseRivalFromCurve(dt);

  // A gate crossed this step?
  const nextRing = game.mission.rings[game.progress.passed];
  if (nextRing) {
    const hit = gateCross(nextRing, before, flight.position);
    if (hit) {
      nextRing.passed = true;
      nextRing.flash = 0;
      const bull = hit.bullseye;
      const centre = hit.radial < nextRing.radius * 0.7;
      if (bull) {
        game.progress.chain = Math.min(5, game.progress.chain + 1);
        game.progress.bullseye += 1;
      } else if (!centre) {
        game.progress.chain = 1;
      }
      const gain = Math.round((bull ? 900 : 450) * (1 + (game.progress.chain - 1) * 0.35));
      game.progress.score += gain;
      game.progress.passed += 1;
      flight.fuel = Math.min(AIRCRAFT.fuelCapacity, flight.fuel + 3.5);
      effects.burst(new THREE.Vector3(hit.at.x, hit.at.y, hit.at.z), {
        count: bull ? 44 : 26,
        speed: bull ? 38 : 26,
        color: bull ? '#ffd08a' : '#a8ecff',
        size: bull ? 7 : 5,
        ttl: bull ? 1.5 : 1.0,
      });
      audio.gate(bull);
      rig.addShake(bull ? 0.3 : 0.14);
      toast(bull ? `BULLSEYE  +${gain}` : `GATE ${game.progress.passed}  +${gain}`);
      if (game.progress.passed >= game.mission.rings.length) {
        toast('ALL GATES FLOWN — CLEARED TO LAND');
      }
    }
  }

  // The mail sack, on its way down to the camp.
  const dropResult = effects.drop.update(dt, { x: wind.x, z: wind.z });
  if (dropResult) {
    const distance = Math.hypot(dropResult.at.x - CAMP.x, dropResult.at.z - CAMP.z);
    game.progress.dropDistance = distance;
    game.progress.dropScore = distance < 24 ? 1800 : distance < 55 ? 1000 : distance < 110 ? 500 : 120;
    effects.burst(effects.drop.group.position.clone().add(new THREE.Vector3(0, 2, 0)), {
      count: 26,
      speed: 16,
      color: '#ffd08a',
      size: 5,
      ttl: 1.2,
    });
    toast(
      game.progress.dropScore >= 1800
        ? 'BULLSEYE DROP — THE CAMP HAS ITS MAIL'
        : `DROP ${Math.round(distance)} M FROM THE PAD`,
    );
    audio.gate(game.progress.dropScore >= 1800);
  }

  if (game.mode === 'fly' && game.timeLeft <= 0) {
    failSortie('The clock ran out before the wheels were down.', 0, null, 'SORTIE OVER');
  }
}

/** Run the sortie forward without drawing: the play-test harness uses this to cover minutes of flight. */
function simulate(seconds, controls = {}) {
  const steps = Math.max(1, Math.round(seconds / FIXED_STEP));
  const merged = {
    pitch: 0,
    roll: 0,
    yaw: 0,
    throttleDelta: 0,
    brake: false,
    flapDelta: 0,
    ...controls,
  };
  for (let i = 0; i < steps; i += 1) {
    if (game.mode !== 'fly') break;
    stepSimulation(FIXED_STEP, merged);
  }
  return {
    mode: game.mode,
    passed: game.progress.passed,
    score: game.progress.score,
    speed: game.flight.speed,
    altitude: game.flight.position.y,
    onGround: game.flight.onGround,
    fuel: game.flight.fuel,
    hull: game.flight.hull,
    vs: game.flight.vs,
  };
}

// ---- visuals ----

const tmpForward = new THREE.Vector3();
const tmpUp = new THREE.Vector3();

function updateVisuals(dt) {
  const flight = game.flight;

  // The aeroplane: position, attitude, prop, surfaces, lights.
  courier.group.position.copy(flight.position);
  courier.group.rotation.set(flight.pitch, -flight.heading, -flight.bank, 'YXZ');
  courier.setControls({
    roll: game.lastCtrl.roll ?? 0,
    pitch: game.lastCtrl.pitch ?? 0,
    yaw: game.lastCtrl.yaw ?? 0,
    flaps: flight.flap,
  });
  courier.update(dt, {
    throttle: flight.throttle,
    speed: flight.speed,
    lightsOn: true,
    time: game.time,
  });

  if (game.rivalState.frozen) poseRivalFrozen();
  else if (game.rivalState.active) poseRivalFromCurve(0);
  else rival.group.visible = false;

  missionWorld.update(dt, game.time);
  const nextRing = game.mission?.rings[game.progress.passed] ?? null;
  guide.update(game.mode === 'fly' && Boolean(nextRing), flight.position, nextRing?.position ?? null, game.time);

  sky.update(game.time);
  wildlife.update(game.time);
  const wind = game.mission ? game.mission.wind : new THREE.Vector3();
  airstrip.update(game.time, Math.atan2(wind.x, -wind.z) + Math.PI);

  const inCockpit = game.cameraMode === 'cockpit' && game.mode !== 'title';
  // From the pilot's seat the cockpit shell is the airframe: hide the outside model so nothing
  // (cabin, windscreen or the high wing above the eye) sits between the camera and the world.
  courier.group.visible = !inCockpit;
  cockpit.setVisible(inCockpit);
  if (inCockpit) {
    // The panel is a 1400 × 520 canvas upload: ten times a second is plenty, and it keeps the
    // software renderer in the verification harness usable.
    game.cockpitClock = (game.cockpitClock ?? 0) + dt;
    if (game.cockpitClock > 0.15 || !game.cockpitDrawn) {
      cockpit.update(dt, buildCockpitView());
      game.cockpitClock = 0;
      game.cockpitDrawn = true;
    }
  } else {
    game.cockpitDrawn = false;
  }

  effects.update(dt, game.time, camera, flight, { x: wind.x, z: wind.z });
  effects.updateTrails(flight, game.mode === 'fly' && game.cameraMode === 'chase');

  // The camera.
  if (game.cameraPose) {
    camera.position.copy(game.cameraPose.position);
    camera.up.set(0, 1, 0);
    camera.lookAt(game.cameraPose.target);
    camera.fov = game.cameraPose.fov ?? CAMERA.fovChase;
    camera.updateProjectionMatrix();
    if (game.cameraPose.frame) {
      frameOn(game.cameraPose.frame.point, game.cameraPose.frame.x, game.cameraPose.frame.y);
    }
  } else if (game.mode === 'title') {
    rig.update(dt, flight, { mode: 'title', orbitAngle: game.titleOrbit ?? -0.72, orbitRadius: 30, orbitHeight: 5.2 });
  } else if (game.mode === 'crash') {
    rig.updateCrash(dt, game.crashAt ?? flight.position);
  } else {
    rig.update(dt, flight, {
      mode: game.cameraMode,
      time: game.time,
      back: game.cameraOffset?.back,
      up: game.cameraOffset?.up,
      side: game.cameraOffset?.side,
    });
  }
  rig.applyShake(dt, game.time);
}

function buildCockpitView() {
  const flight = game.flight;
  const mission = game.mission;
  const next = mission.rings[game.progress.passed] ?? null;
  const target = next ? next.position : new THREE.Vector3(0, RUNWAY.elevation, RUNWAY.center.z);
  const dx = target.x - flight.position.x;
  const dz = target.z - flight.position.z;
  const course = Math.atan2(dx, -dz);
  const nav = computeNav();
  return {
    flight,
    nav: {
      course,
      loc: nav.loc,
      gs: nav.gs,
      ilsActive: nav.active,
      oat: 9 - flight.position.y / 260,
      windSpeed: mission.def.wind.speed * 1.94384,
      windFrom: mission.def.wind.from,
    },
    mission,
  };
}

/** Localiser and glide-path deviation for runway 18, from wherever the aircraft is. */
function computeNav() {
  const flight = game.flight;
  const dz = flight.position.z - RUNWAY.center.z;
  const threshold = -RUNWAY.length / 2;
  const distance = threshold - dz;
  const headingOk = Math.cos(flight.heading - Math.PI) > 0.35;
  const active = distance > 30 && distance < 7000 && Math.abs(flight.position.x) < 1400 && headingOk;
  const expected = RUNWAY.elevation + Math.max(0, distance) * Math.tan(0.0524);
  return {
    active,
    loc: clamp(flight.position.x / 260, -1.4, 1.4),
    gs: clamp((flight.position.y - expected) / 90, -1.4, 1.4),
    distance,
  };
}

function projectPoint(worldPosition) {
  const ndc = worldPosition.clone().project(camera);
  const forward = camera.getWorldDirection(tmpForward);
  const toTarget = worldPosition.clone().sub(camera.position);
  const behind = toTarget.dot(forward) <= 0;
  const x = (ndc.x * 0.5 + 0.5) * 1280;
  const y = (-ndc.y * 0.5 + 0.5) * 720;
  return { x, y, behind, inside: !behind && Math.abs(ndc.x) < 0.97 && Math.abs(ndc.y) < 0.97 };
}

/**
 * Nudge the camera's aim until `point` lands on the given normalised screen position: the shots use
 * this to put the aeroplane exactly where the composition wants it, without hand-guessing angles.
 */
function frameOn(point, ndcX, ndcY) {
  const probe = new THREE.Vector3();
  for (let iteration = 0; iteration < 4; iteration += 1) {
    camera.updateMatrixWorld();
    probe.copy(point).project(camera);
    const errX = probe.x - ndcX;
    const errY = probe.y - ndcY;
    if (Math.abs(errX) < 0.002 && Math.abs(errY) < 0.002) return;
    const base = camera.quaternion.clone();
    const before = { x: probe.x, y: probe.y };
    camera.rotateY(0.01);
    camera.updateMatrixWorld();
    const yawed = point.clone().project(camera);
    camera.quaternion.copy(base);
    camera.rotateX(0.01);
    camera.updateMatrixWorld();
    const pitched = point.clone().project(camera);
    camera.quaternion.copy(base);
    const dYaw = (yawed.x - before.x) / 0.01;
    const dPitch = (pitched.y - before.y) / 0.01;
    // Step = (where we want it − where it is) / (how fast it moves per radian).
    const yawStep = Math.abs(dYaw) > 1e-6 ? clamp(-errX / dYaw, -0.3, 0.3) : 0;
    const pitchStep = Math.abs(dPitch) > 1e-6 ? clamp(-errY / dPitch, -0.3, 0.3) : 0;
    camera.rotateY(yawStep);
    camera.rotateX(pitchStep);
  }
}

/** A compact report of where the scene's landmarks land on screen: used while framing shots. */
function probeScene() {
  camera.updateMatrixWorld();
  const toScreen = (v) => {
    const p = projectPoint(v);
    return { x: Math.round(p.x), y: Math.round(p.y), inside: p.inside, behind: p.behind };
  };
  const plane = game.flight.position;
  const ring = game.mission?.rings[game.progress.passed] ?? null;
  const sunPoint = camera.position.clone().add(sky.sunDirection.clone().multiplyScalar(9000));
  const rivalVisible = game.rivalState.active;
  return {
    mode: game.mode,
    camera: camera.position.toArray().map((n) => Math.round(n)),
    fov: Math.round(camera.fov),
    plane: toScreen(plane),
    ring: ring ? toScreen(ring.position) : null,
    ringRadiusPx: ring
      ? (() => {
          const centre = projectPoint(ring.position);
          const edge = projectPoint(ring.position.clone().add(new THREE.Vector3(0, ring.radius, 0)));
          return Math.round(Math.hypot(edge.x - centre.x, edge.y - centre.y));
        })()
      : null,
    ringDistance: ring ? Math.round(ring.position.distanceTo(plane)) : null,
    runwayNear: toScreen(new THREE.Vector3(0, RUNWAY.elevation, -RUNWAY.length / 2)),
    runwayFar: toScreen(new THREE.Vector3(0, RUNWAY.elevation, RUNWAY.length / 2)),
    tower: toScreen(new THREE.Vector3(92, RUNWAY.elevation + 20, 236)),
    sun: toScreen(sunPoint),
    sunOccluded: (() => {
      const dir = sky.sunDirection;
      for (let d = 200; d < 9000; d += 120) {
        const x = camera.position.x + dir.x * d;
        const z = camera.position.z + dir.z * d;
        const rayY = camera.position.y + dir.y * d;
        if (terrainHeight(x, z) > rayY) return true;
      }
      return false;
    })(),
    rival: rivalVisible ? toScreen(rival.group.position) : null,
    hud: { score: game.progress.score, gates: game.mission?.rings.length ?? 0, passed: game.progress.passed },
  };
}

function buildWaypoint() {
  const flight = game.flight;
  const mission = game.mission;
  const progress = game.progress;
  const rings = mission.rings;
  const hasApproach = Boolean(rings[rings.length - 1]?.approach);
  const routeDone = progress.passed >= rings.length - (hasApproach ? 1 : 0);
  // On the drop sortie the camp is the target until the mail is away: the approach gate can wait.
  const dropPending = mission.def.drop && !progress.dropDone && routeDone;
  let next = rings[progress.passed] ?? null;
  let target;
  let label = 'GATE';
  if (dropPending) {
    target = new THREE.Vector3(CAMP.x, terrainHeight(CAMP.x, CAMP.z) + 14, CAMP.z);
    next = null;
    label = 'CAMP';
  } else if (next) {
    target = next.position.clone();
  } else {
    target = new THREE.Vector3(0, RUNWAY.elevation + 3, RUNWAY.center.z);
    label = 'RUNWAY';
  }
  const distance = target.distanceTo(flight.position);
  const point = projectPoint(target);
  const dropReady = dropPending && distance < 340;
  if (point.inside) {
    let bullseye = false;
    if (next) {
      const toGate = target.clone().sub(flight.position);
      const along = toGate.dot(next.normal);
      const lateral = toGate.lengthSq() - along * along;
      bullseye = along > 0 && Math.sqrt(Math.max(0, lateral)) < next.radius * 0.42;
    }
    return {
      visible: true,
      x: point.x,
      y: point.y,
      distance,
      index: progress.passed,
      total: rings.length,
      bullseye,
      label,
      dropReady,
    };
  }
  const cx = 640;
  const cy = 300;
  const dx = point.x - cx;
  const dy = point.y - cy;
  const angle = Math.atan2(dy, dx);
  const radius = 280;
  return {
    visible: false,
    label,
    dropReady,
    edge: {
      x: cx + Math.cos(angle) * radius * 1.55,
      y: cy + Math.sin(angle) * radius * 0.95,
      angle,
      distance,
    },
  };
}

function buildFlightPath() {
  const flight = game.flight;
  forwardVector(flight, tmpForward);
  const ahead = flight.position.clone().addScaledVector(tmpForward, 240);
  const point = projectPoint(ahead);
  return { visible: point.inside, x: point.x, y: point.y };
}

// ---- HUD ----

let hudClock = 0;
function drawHud(dt) {
  hudClock += dt;
  game.messageAge += dt;
  game.messageAlpha = game.messageAge < 1.7 ? 1 : Math.max(0, 1 - (game.messageAge - 1.7) / 0.8);
  if (game.mode === 'fly') game.hintAlpha = Math.max(0, game.hintAlpha - dt * 0.5);
  const mission = game.mission;
  const wind = mission ? mission.wind : new THREE.Vector3();
  const windFrom = mission ? mission.def.wind.from : 0;
  const waypoint = game.mode === 'fly' || game.mode === 'paused' ? buildWaypoint() : null;
  // Where the sun lands on screen, for the warm bloom the 2-D glass adds over the view.
  camera.updateMatrixWorld();
  const sunPoint = projectPoint(camera.position.clone().addScaledVector(sky.sunDirection, 9000));
  const sunScreen = { x: sunPoint.x, y: sunPoint.y, inside: sunPoint.inside };
  // The route map view model: gates still to fly, the strip, the camp and the rival, north up.
  const mapRings = mission
    ? mission.rings.map((ring, i) => ({
        x: ring.position.x,
        z: ring.position.z,
        passed: ring.passed,
        next: i === game.progress.passed,
      }))
    : [];
  const routeMapView = {
    plane: { x: game.flight.position.x, z: game.flight.position.z, heading: game.flight.heading },
    rings: mapRings,
    runway: { x: RUNWAY.center.x, z: RUNWAY.center.z, half: RUNWAY.length / 2 },
    camp: mission?.def.drop
      ? { x: missionWorld.campPosition.x, z: missionWorld.campPosition.z, active: !game.progress.dropDone }
      : null,
    rival: game.rivalState.active ? { x: rival.group.position.x, z: rival.group.position.z } : null,
  };
  game.progress.dropReady = Boolean(waypoint?.dropReady);
  // On the ridge sprint, how the race stands: the rival is ahead when it is nearer the next gate.
  let rivalInfo = null;
  if (mission?.def.rival && game.rivalState.active) {
    const nextRing = mission.rings[game.progress.passed];
    const target = nextRing ? nextRing.position : new THREE.Vector3(0, RUNWAY.elevation, RUNWAY.center.z);
    const rivalAhead = rival.group.position.distanceTo(target) < game.flight.position.distanceTo(target);
    rivalInfo = { ahead: rivalAhead, distance: rival.group.position.distanceTo(game.flight.position) };
  }
  hud.draw({
    mode: game.mode,
    time: hudClock,
    mission,
    progress: game.progress,
    flight: game.flight,
    timeLeft: game.timeLeft,
    cameraMode: game.cameraMode,
    selectedSortie: game.sortieIndex,
    wind: { from: windFrom, speed: mission ? mission.def.wind.speed : 0 },
    extra: {
      agl: Math.max(0, game.flight.position.y - groundAt(game.flight.position.x, game.flight.position.z)),
      wind: { from: windFrom, speed: mission ? mission.def.wind.speed : 0, x: wind.x, z: wind.z },
      g: game.flight.g,
      rival: rivalInfo,
    },
    waypoint,
    sunScreen,
    map: routeMapView,
    flightPath: game.mode === 'fly' ? buildFlightPath() : null,
    message: game.message,
    messageAlpha: game.messageAlpha,
    hintAlpha: game.hintAlpha,
    result: game.result,
  });
}

function render() {
  renderer.render(scene, camera);
  drawHud(0);
}

// ---- the loop ----

let last = 0;
let accumulator = 0;
function frame(now) {
  // A ?shot= scene is drawn on demand through advance(): no free-running loop to fight the shot.
  if (shotName) return;
  requestAnimationFrame(frame);
  game.frames = (game.frames ?? 0) + 1;
  const dt = last === 0 ? 1 / 60 : Math.min(0.06, Math.max(0.0005, (now - last) / 1000));
  last = now;

  if (shotName) {
    return;
  }

  game.time += dt;
  handleActions();
  if (game.mode === 'fly') {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= FIXED_STEP && steps < 6 && game.mode === 'fly') {
      stepSimulation(FIXED_STEP);
      accumulator -= FIXED_STEP;
      steps += 1;
    }
    if (steps === 6) accumulator = 0;
  } else {
    accumulator = 0;
  }
  updateVisuals(dt);
  renderer.render(scene, camera);
  drawHud(dt);
  input.endFrame();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  hud.resize(width, height);
}
window.addEventListener('resize', resize);

function start() {
  resize();
  loadSortie(0, { keepMode: true });
  game.mode = 'title';
  if (shotName) {
    const applied = applyShot(shotName, game);
    if (!applied) loadSortie(0, { keepMode: true });
  }
  announce('ALPINE COURIER: High Pass Run. Press Enter to fly.');
  requestAnimationFrame(frame);
}

/** Draw the current state without waiting for the browser's frame clock; used by the shot harness. */
function advance(seconds = 1 / 60, steps = 1) {
  for (let i = 0; i < steps; i += 1) {
    game.time += seconds;
    updateVisuals(seconds);
  }
  renderer.render(scene, camera);
  drawHud(0);
  return { mode: game.mode, time: game.time };
}

/** Run the pending key actions and draw one frame: the test harness needs frames it can count on. */
function pump() {
  handleActions();
  input.endFrame();
  return advance(1 / 60, 1);
}

window.__alpine = { game, scene, camera, renderer, loadSortie, beginSortie, toast, effects, rig, input, hud, updateVisuals, render, applyShot, probe: probeScene, frameOn, sky, cockpit, airstrip, terrain, missionWorld, simulate, advance, pump };
// The screenshot scenes drive the game through the same helpers the loop uses.
Object.assign(game, { loadSortie, beginSortie, completeSortie, toast, effects, rig, cockpit, missionWorld, hud, frameOn, probe: probeScene, simulate, buildWaypoint, tryDrop });
start();
