// The deterministic screenshot scenes behind ?shot=flight|cockpit|title|complete|crash&seed=1.
// Each one loads a real sortie, then places the aeroplane, the camera, the rival and the gates at
// exact world coordinates, so the same seed always frames the same shot: the cover with the sun, a
// lit gate, the rival and the runway in one frame; the cockpit on short final with the ILS alive;
// the title screen on the runway; a touchdown card and a crash card.

import * as THREE from 'three';
import { CAMERA, RUNWAY } from './config.js';
import { terrainHeight } from './terrain.js';
import { CAMP } from './missions.js';
import { forwardVector, rightVector, upVector } from './physics.js';

const tmpForward = new THREE.Vector3();
const tmpUp = new THREE.Vector3();
const tmpRight = new THREE.Vector3();

function placeFlight(game, spec) {
  const flight = game.flight;
  flight.position.set(spec.x, spec.y, spec.z);
  flight.heading = (spec.heading * Math.PI) / 180;
  flight.pitch = spec.pitch ?? 0;
  flight.bank = spec.bank ?? 0;
  flight.speed = spec.speed ?? 70;
  flight.throttle = spec.throttle ?? 0.7;
  flight.fuel = spec.fuel ?? 62;
  flight.hull = spec.hull ?? 94;
  flight.flap = spec.flap ?? 0;
  flight.vs = spec.vs ?? 0;
  flight.g = spec.g ?? 1.4;
  flight.onGround = Boolean(spec.onGround);
  flight.crashed = Boolean(spec.crashed);
  flight.altitude = spec.y;
  flight.agl = spec.y - terrainHeight(spec.x, spec.z);
  game.lastCtrl = { pitch: spec.ctrlPitch ?? 0.05, roll: spec.ctrlRoll ?? 0, yaw: 0, throttleDelta: 0 };
}

/** Move a gate and stand it square across the new heading (used to frame the cover). */
function placeGate(game, index, position, normal) {
  const ring = game.mission.rings[index];
  if (!ring) return;
  ring.position.set(position.x, position.y, position.z);
  ring.normal.copy(normal).normalize();
  const mesh = ring.group;
  if (mesh) {
    mesh.position.copy(ring.position);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ring.normal);
  }
}

function poseRival(game, spec) {
  const state = game.rivalState;
  state.active = true;
  state.frozen = true;
  state.pose = {
    position: new THREE.Vector3(spec.x, spec.y, spec.z),
    heading: (spec.heading * Math.PI) / 180,
    bank: spec.bank ?? 0.16,
    pitch: spec.pitch ?? 0.03,
  };
}

function cameraPose(game, position, target, fov = CAMERA.fovChase, frame = null) {
  game.cameraPose = {
    position: position.isVector3 ? position.clone() : new THREE.Vector3(position.x, position.y, position.z),
    target: target.isVector3 ? target.clone() : new THREE.Vector3(target.x, target.y, target.z),
    fov,
    frame: frame ? { point: frame.point.clone(), x: frame.x, y: frame.y } : null,
  };
}

/** A camera behind, above and to one side of the aeroplane, framing it low in the shot. */
function chasePose(game, { back = 16.5, up = 5.0, side = 7.0, fov = 60, frame = { x: -0.2, y: -0.28 }, aim = 30, aimUp = 1.5 } = {}) {
  const flight = game.flight;
  forwardVector(flight, tmpForward);
  upVector(flight, tmpUp);
  rightVector(flight, tmpRight);
  const position = flight.position
    .clone()
    .addScaledVector(tmpForward, -back)
    .addScaledVector(tmpUp, up)
    .addScaledVector(tmpRight, side);
  const target = flight.position.clone().addScaledVector(tmpForward, aim).addScaledVector(tmpUp, aimUp);
  cameraPose(game, position, target, fov, { point: flight.position.clone(), x: frame.x, y: frame.y });
}

function clearMessage(game) {
  game.message = '';
  game.messageAge = 99;
  game.messageAlpha = 0;
  game.hintAlpha = 0;
}

/** Frame the cover from behind and to the right, so the bank, the wing and the panel all read. */
function coverShot(game) {
  game.loadSortie(0, { keepMode: true });
  game.mode = 'fly';
  game.cameraMode = 'chase';
  game.cameraOffset = { back: 17, up: 5.0, side: 7.2 };
  game.progress = { passed: 2, score: 4850, chain: 3, bullseye: 2, dropDone: false, dropScore: 0, dropDistance: null };
  game.timeLeft = 268;
  game.elapsed = 132;

  const plane = { x: -14, y: RUNWAY.elevation + 35, z: -740, heading: 183, bank: -0.3, pitch: 0.03, speed: 62, throttle: 0.55, fuel: 58, hull: 93, g: 1.8 };
  placeFlight(game, plane);
  // The next gate hangs over the threshold: the runway and its approach lights run through it.
  for (let i = 0; i < 2; i += 1) if (game.mission.rings[i]) game.mission.rings[i].passed = true;
  placeGate(game, 2, new THREE.Vector3(0, RUNWAY.elevation + 50, -520), new THREE.Vector3(0, 0, 1));
  // A second, cooler gate waits far down the centreline, so the course reads as a run of gates.
  placeGate(game, 3, new THREE.Vector3(0, RUNWAY.elevation + 122, 60), new THREE.Vector3(0, 0, 1));
  poseRival(game, { x: 20, y: RUNWAY.elevation + 45, z: -596, heading: 181, bank: 0.24, pitch: 0.04 });
  chasePose(game, { back: 17.5, up: 6.0, side: 6.8, fov: 58, frame: { x: -0.27, y: -0.23 }, aim: 30, aimUp: -2.5 });
  clearMessage(game);
  game.toast('BULLSEYE  +1,215');
  game.messageAge = 0.4;
  return true;
}

function cockpitShot(game) {
  game.loadSortie(2, { keepMode: true });
  game.mode = 'fly';
  game.cameraMode = 'cockpit';
  game.cameraOffset = null;
  game.cameraPose = null;
  game.progress = { passed: 3, score: 3120, chain: 2, bullseye: 1, dropDone: false, dropScore: 0, dropDistance: null };
  game.timeLeft = 71;
  game.elapsed = 289;
  const plane = {
    x: 1,
    y: RUNWAY.elevation + 26,
    z: -860,
    heading: 187,
    pitch: -0.03,
    bank: 0.02,
    speed: 46,
    throttle: 0.4,
    flap: 1,
    fuel: 43,
    hull: 96,
    vs: -2.3,
  };
  placeFlight(game, plane);
  placeGate(game, 3, new THREE.Vector3(0, RUNWAY.elevation + 46, -660), new THREE.Vector3(0, 0, 1));
  clearMessage(game);
  game.toast('ILS 18  ·  GLIDEPATH');
  game.messageAge = 0.5;
  return true;
}

function titleShot(game) {
  game.loadSortie(0, { keepMode: true });
  game.mode = 'title';
  game.cameraMode = 'chase';
  game.progress = { passed: 0, score: 0, chain: 1, bullseye: 0, dropDone: false, dropScore: 0, dropDistance: null };
  const plane = { x: 0, y: RUNWAY.elevation + 1.2, z: -120, heading: 200, speed: 0, throttle: 0.12, onGround: true, fuel: 100, hull: 100, g: 1 };
  placeFlight(game, plane);
  game.rivalState.active = false;
  cameraPose(
    game,
    new THREE.Vector3(34, RUNWAY.elevation + 8.4, -178),
    new THREE.Vector3(0, RUNWAY.elevation + 3.6, -30),
    40,
    { point: game.flight.position.clone(), x: 0.42, y: 0.04 },
  );
  clearMessage(game);
  game.time = 3.2;
  return true;
}

function completeShot(game) {
  game.loadSortie(0, { keepMode: true });
  game.mode = 'complete';
  game.cameraMode = 'chase';
  const plane = { x: 1.5, y: RUNWAY.elevation + 1.2, z: 128, heading: 178, speed: 0, throttle: 0.05, onGround: true, fuel: 37, hull: 92, g: 1, flap: 1 };
  placeFlight(game, plane);
  game.progress = { passed: 7, score: 5120, chain: 4, bullseye: 3, dropDone: false, dropScore: 0, dropDistance: null };
  game.elapsed = 252;
  game.result = {
    code: '01',
    name: 'PASS RUN',
    score: 6372,
    grade: 'A',
    fpm: -142,
    rings: 7,
    ringsTotal: 7,
    bullseye: 3,
    fuel: 37,
    hull: 92,
    time: '4:12',
    summary: 'A greaser onto the numbers: the mail is in and the skis never complained.',
    dropLine: 'Kessel Pass strip · Runway 18',
  };
  for (const ring of game.mission.rings) ring.passed = true;
  game.rivalState.active = false;
  cameraPose(
    game,
    new THREE.Vector3(-10.5, RUNWAY.elevation + 2.8, 96),
    new THREE.Vector3(0, RUNWAY.elevation + 2.4, 150),
    55,
    { point: game.flight.position.clone(), x: -0.6, y: -0.02 },
  );
  clearMessage(game);
  return true;
}

function crashShot(game) {
  game.loadSortie(0, { keepMode: true });
  const site = { x: 1120, z: -2120 };
  const ground = terrainHeight(site.x, site.z);
  const plane = { x: site.x, y: ground + 1.2, z: site.z, heading: 42, bank: 0.85, pitch: -0.35, speed: 0, throttle: 0, fuel: 18, hull: 0, g: 1, crashed: true };
  placeFlight(game, plane);
  for (let i = 0; i < 3; i += 1) {
    if (game.mission.rings[i]) game.mission.rings[i].passed = true;
  }
  game.progress = { passed: 3, score: 3105, chain: 2, bullseye: 1, dropDone: false, dropScore: 0, dropDistance: null };
  game.elapsed = 168;
  game.mode = 'crash';
  game.crashAt = new THREE.Vector3(site.x, ground + 2, site.z);
  game.result = {
    code: '01',
    name: 'PASS RUN',
    reason: 'The ridge came up faster than the altimeter did.',
    fpm: 686,
    rings: 3,
    ringsTotal: 7,
    hull: 0,
  };
  game.effects.crash(game.crashAt);
  game.rig.addShake(1);
  cameraPose(
    game,
    new THREE.Vector3(site.x + 54, ground + 28, site.z + 60),
    new THREE.Vector3(site.x, ground + 7, site.z),
    50,
    { point: game.crashAt.clone(), x: -0.5, y: -0.42 },
  );
  clearMessage(game);
  return true;
}

/** Build the named scene. Returns false when the name is not one of ours. */
export function applyShot(name, game) {
  switch (name) {
    case 'flight':
    case 'cover':
      return coverShot(game);
    case 'cockpit':
      return cockpitShot(game);
    case 'title':
      return titleShot(game);
    case 'complete':
    case 'touchdown':
      return completeShot(game);
    case 'crash':
      return crashShot(game);
    case 'camp':
      game.loadSortie(1, { keepMode: true });
      game.mode = 'fly';
      placeFlight(game, { x: CAMP.x + 240, y: terrainHeight(CAMP.x + 240, CAMP.z + 420) + 190, z: CAMP.z + 420, heading: 250, speed: 62, throttle: 0.6 });
      clearMessage(game);
      return true;
    default:
      return false;
  }
}
